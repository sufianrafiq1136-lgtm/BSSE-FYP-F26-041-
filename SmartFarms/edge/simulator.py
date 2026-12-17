"""Durable synthetic sensor queue. No hardware drivers or physical measurements."""
import argparse
import json
import os
import random
import sqlite3
import time
import threading
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone


def utc_now():
    return datetime.now(timezone.utc).isoformat()


class Queue:
    def __init__(self, path):
        self.db = sqlite3.connect(path)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.executescript("""
          CREATE TABLE IF NOT EXISTS readings (
            id TEXT PRIMARY KEY, node_id TEXT NOT NULL, sequence INTEGER NOT NULL,
            measured_at TEXT NOT NULL, value REAL NOT NULL, acknowledged_at TEXT,
            UNIQUE(node_id,sequence));
          CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        """)
        self.db.commit()

    def collect(self, node, value, measured_at=None):
        if not (-1000000 <= value <= 1000000):
            raise ValueError("Value must be finite and within the telemetry envelope.")
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            sequence = self.db.execute(
                "SELECT coalesce(max(sequence),-1)+1 FROM readings WHERE node_id=?", (node,)
            ).fetchone()[0]
            reading_id = str(uuid.uuid4())
            self.db.execute("INSERT INTO readings VALUES(?,?,?,?,?,NULL)",
                            (reading_id, node, sequence, measured_at or utc_now(), value))
        return reading_id

    def pending(self):
        rows = self.db.execute(
            "SELECT id,node_id,sequence,measured_at,value FROM readings WHERE acknowledged_at IS NULL ORDER BY rowid LIMIT 500"
        ).fetchall()
        return [dict(zip(("id", "nodeId", "sequence", "measuredAt", "value"), r)) for r in rows]

    def state(self, key, default):
        row = self.db.execute("SELECT value FROM state WHERE key=?", (key,)).fetchone()
        return float(row[0]) if row else default

    def synchronize(self, send, force=False):
        if not force and time.time() < self.state("next_retry", 0):
            return 0
        batch = self.pending()
        if not batch:
            return 0
        try:
            response = send({"source": "simulator", "sentAt": utc_now(), "readings": batch})
            expected = {(r["nodeId"], r["id"]) for r in batch}
            acknowledged = {(r["nodeId"], r["id"]) for r in response["acknowledged"]}
            if not acknowledged or not acknowledged <= expected:
                raise ValueError("Unrecognized acknowledgement. Queue retained.")
            with self.db:
                for node, reading_id in acknowledged:
                    self.db.execute("UPDATE readings SET acknowledged_at=? WHERE id=? AND node_id=?",
                                    (utc_now(), reading_id, node))
                self.db.execute("INSERT OR REPLACE INTO state VALUES('backoff','1')")
                self.db.execute("INSERT OR REPLACE INTO state VALUES('next_retry','0')")
            return len(acknowledged)
        except Exception:
            delay = min(300, self.state("backoff", 1) * 2)
            with self.db:
                self.db.execute("INSERT OR REPLACE INTO state VALUES('backoff',?)", (str(delay),))
                self.db.execute("INSERT OR REPLACE INTO state VALUES('next_retry',?)",
                                (str(time.time() + delay + random.uniform(0, delay / 4)),))
            raise

    def close(self):
        self.db.close()


def transport(base):
    if not base.startswith("https://") and not base.startswith(("http://localhost:", "http://127.0.0.1:")):
        raise ValueError("Use HTTPS except for local development.")
    headers = {"Content-Type": "application/json",
               "X-Device-Id": os.environ["SF_DEVICE_ID"],
               "X-Device-Key": os.environ["SF_DEVICE_KEY"]}

    def send(payload):
        req = urllib.request.Request(base.rstrip("/") + "/api/v1/telemetry/bulk",
                                     json.dumps(payload).encode(), headers, method="POST")
        with urllib.request.urlopen(req, timeout=20) as response:
            return json.load(response)
    return send


def collect_power_scenario(
    queue,
    main_node,
    gen_node,
    main_amps=18.0,
    gen_amps=14.5,
    outage_minutes=10,
    step_seconds=60,
    end_time=None,
):
    """Queue synthetic main-supply outage, generator startup/run, and restoration readings."""
    if outage_minutes < 2:
        raise ValueError("outage_minutes must be at least 2")
    if step_seconds < 1:
        raise ValueError("step_seconds must be at least 1")
    steps_before = 3
    steps_outage = max(2, int((outage_minutes * 60) // step_seconds))
    steps_after = 3
    total_steps = steps_before + steps_outage + steps_after
    anchor = end_time or datetime.now(timezone.utc)
    start = anchor - timedelta(seconds=(total_steps - 1) * step_seconds)
    created = []
    for idx in range(total_steps):
        ts = (start + timedelta(seconds=idx * step_seconds)).isoformat()
        in_outage = steps_before <= idx < steps_before + steps_outage
        m_val = 0.0 if in_outage else float(main_amps)
        g_val = float(gen_amps) if in_outage else 0.0
        created.append(queue.collect(main_node, m_val, measured_at=ts))
        created.append(queue.collect(gen_node, g_val, measured_at=ts))
    return created


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["collect", "sync", "run", "status", "power-scenario"])
    parser.add_argument("--queue", required=True)
    parser.add_argument("--node")
    parser.add_argument("--main-node")
    parser.add_argument("--gen-node")
    parser.add_argument("--main-amps", type=float, default=18.0)
    parser.add_argument("--gen-amps", type=float, default=14.5)
    parser.add_argument("--outage-minutes", type=int, default=10)
    parser.add_argument("--step-seconds", type=int, default=60)
    parser.add_argument("--value", type=float, default=25)
    parser.add_argument("--interval", type=float, default=60)
    parser.add_argument("--url", default="http://localhost:3001")
    args = parser.parse_args()
    if args.command in ("collect", "run") and not args.node:
        parser.error("--node is required")
    if args.command == "power-scenario" and (not args.main_node or not args.gen_node):
        parser.error("--main-node and --gen-node are required for power-scenario")
    if args.interval < 1:
        parser.error("--interval must be at least 1 second")
    queue = Queue(args.queue)
    try:
        if args.command == "collect":
            print(queue.collect(args.node, args.value))
        elif args.command == "power-scenario":
            ids = collect_power_scenario(
                queue,
                args.main_node,
                args.gen_node,
                main_amps=args.main_amps,
                gen_amps=args.gen_amps,
                outage_minutes=args.outage_minutes,
                step_seconds=args.step_seconds,
            )
            print(json.dumps({"queued": len(ids), "source": "simulator"}))
        elif args.command == "status":
            print(json.dumps(dict(queue.db.execute(
                "SELECT CASE WHEN acknowledged_at IS NULL THEN 'pending' ELSE 'acknowledged' END,count(*) FROM readings GROUP BY 1"
            ).fetchall())))
        elif args.command == "sync":
            print(json.dumps({"acknowledged": queue.synchronize(transport(args.url))}))
        else:
            send = transport(args.url)
            stop = threading.Event()
            def synchronize_in_background():
                worker_queue = Queue(args.queue)
                try:
                    while not stop.is_set():
                        try:
                            worker_queue.synchronize(send)
                        except Exception:
                            print("Synchronization pending. Durable queue retained.", flush=True)
                        stop.wait(0.25)
                finally:
                    worker_queue.close()
            worker = threading.Thread(target=synchronize_in_background, daemon=True)
            worker.start()
            next_collection = time.monotonic()
            try:
                while True:
                    if time.monotonic() >= next_collection:
                        queue.collect(args.node, args.value + random.uniform(-0.2, 0.2))
                        next_collection += args.interval
                    time.sleep(0.1)
            finally:
                stop.set()
                worker.join(timeout=25)
    finally:
        queue.close()


if __name__ == "__main__":
    main()
