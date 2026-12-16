# Environmental telemetry

This milestone adds sensor registration, authenticated ingestion, monitoring and a persistent edge simulator. Physical sensor integration remains pending. Every sensor has an immutable source of physical or simulator. Uploads must match that source. The software cannot independently prove a device is connected to a physical instrument.

## Permissions and registration

Farm Owners register nodes against an active shed and a registered controller in their farm. Owners and Managers read monitoring records, configure reporting and fault checks, record calibration pairs and review faults. Workers and platform administrators have no unrestricted environmental access. The existing farm, role, session and CSRF guards protect human operations.

A node has a globally unique identifier, immutable farm/shed/controller/type/source associations, a name, installation timestamp, reporting interval, calibration history and last communication timestamp. Register a new node when replacing an instrument or changing its identity. Pause monitoring for maintenance. Reporting schedule changes retain earlier intervals for historical completeness.

Supported types are temperature in °C, humidity in % RH, ammonia in ppm and co2 in ppm. No controller board or sensor model has been selected by this implementation.

## Device contract

All paths below begin with /api/v1. Device routes require X-Device-Id and X-Device-Key from the existing controller registration process. These are machine requests and do not require a human login session. Credentials are verified against the active controller and active farm on every request. Revoked credentials are rejected. Store credentials securely on the edge and use HTTPS outside localhost. They are absent from monitoring frontend code.

GET /telemetry/time returns serverTime as an ISO timestamp. Compare it with the midpoint between request and response times to estimate clock offset. Physical firmware should synchronize its clock and log the source, offset and uncertainty. Preserve the original measurement time when forwarding buffered readings. The simulator uses the host operating system clock. It does not change that clock.

POST /telemetry/bulk accepts the following shape. Values shown here are schema examples only.

```json
{
  "source": "simulator",
  "sentAt": "2026-12-16T08:00:00.000Z",
  "readings": [
    {
      "id": "6dc6faec-8a26-4a7b-9245-4c0962296ce4",
      "nodeId": "51bcacdc-ffdc-4218-88c8-0d5a2bde5bbc",
      "sequence": 0,
      "measuredAt": "2026-12-16T07:59:00.000Z",
      "value": 25.1
    }
  ]
}
```

POST /telemetry/readings accepts one reading with source and sentAt at the top level. Bulk requests contain 1–500 readings and commit atomically. All nodes in the request must belong to the authenticated controller. Sequence numbers are nonnegative safe integers, monotonically allocated for the lifetime of a node. Never reset a sequence after restart. Reading UUIDs and sequences are unique per node. Replaying identical data succeeds. Reusing either identifier for different data returns a conflict and rolls back the entire upload.

Successful ingestion returns serverTime and acknowledged entries containing nodeId, id and duplicate. An acknowledgement is issued only after database commit. Delete or mark only those acknowledged queue records. A lost response requires replaying the same IDs, sequences, values and measurement times with a fresh sentAt.

Timestamps require explicit UTC or timezone offsets. Out-of-order historical readings are accepted after installation. Values must be finite and within the transport envelope of −1,000,000 to 1,000,000. This envelope is separate from the configurable plausible sensor ranges. A measurement more than 24 hours ahead of sentAt is rejected. Smaller discrepancies remain recorded for inspection. The receipt-minus-sentAt difference flags request clock discrepancies without mistaking an ordinary offline backlog for clock error. It cannot independently establish whether an old measurement had a correct clock when collected.

Invalid input gives 400, missing or revoked device credentials 401, inaccessible nodes 404 and reused identifiers with changed data 409. Fix invalid requests while preserving their local records. Retry network/server failures with exponential backoff. Split oversized uploads. Body-size limits may reject large batches before ingestion.

## Monitoring API

The following paths are relative to /api/v1/farms/:farmId/environment.

| Method | Path | Purpose |
|---|---|---|
| GET | /nodes | Metadata, unit, status, latest reading, timestamps and stale flag |
| POST | /nodes | Owner registration with identifier, name, shedId, controllerId, type, source, installedAt and intervalSeconds |
| PATCH | /nodes/:id | intervalSeconds, enabled and complete policy object |
| GET | /conditions | Latest individual sensor conditions for each shed |
| GET | /readings | Paginated original readings, sequence and receipt times |
| GET | /trends | Mean, min, max and sample count per sensor and UTC bucket |
| GET | /reliability | Expected slots, occupied slots, missing count, completeness, lifetime duplicate uploads, P95 delay and clock discrepancies |
| GET | /faults | Paginated fault observations and review history |
| PATCH | /faults/:id | assessment, resolved and required notes |
| GET | /outages | Paginated communication gaps overlapping the requested range |
| GET | /calibrations | Paginated reference pairs and instrument metadata |
| POST | /nodes/:id/calibrations | requestId, measuredAt, referenceInstrument, sensorValue, referenceValue and notes |

Filters include shedId, nodeId and source. Historical endpoints additionally accept from, to, page and limit. Ranges are half-open, default to 24 hours and are limited to 32 days. Pages default to 50 records and allow up to 200. Trends accept minute, hour or day buckets and reject requests producing more than 10,000 points. A four-week period fits in one reliability request. Longer evaluations must use adjacent non-overlapping periods.

Calibration records are append-only. Include a new UUID requestId for each reference pair and reuse it only for an identical retry. The recorded error is sensor value minus reference value. No automatic correction is applied to original readings.

## Frontend

The eight routes are /environment/overview, /environment/conditions, /environment/nodes, /environment/details, /environment/trends, /environment/reliability, /environment/faults and /environment/calibrations. They reuse the cached V5 identity and existing shell. Owner and Manager dashboards show database-backed environmental summaries. Views refresh every 30 seconds and display the measurement and receipt timestamps. Empty sensors display no numerical reading.

## Persistent simulator

Python's standard library supplies SQLite, HTTP and the simulator. No package installation or hardware driver is needed. Register a simulator node linked to a controller first. Supply SF_DEVICE_ID and SF_DEVICE_KEY through the process environment without committing them. Keep a separate durable queue for the node and preserve it across restarts.

From SmartFarms/edge, replace NODE_UUID with the registered node UUID.

```powershell
python simulator.py collect --queue local.sqlite --node NODE_UUID --value 25
python simulator.py status --queue local.sqlite
python simulator.py sync --queue local.sqlite --url http://localhost:3001
python simulator.py run --queue local.sqlite --node NODE_UUID --interval 60 --value 25
```

Collect writes before returning. Run collects synthetic readings independently of its HTTP synchronization thread. SQLite WAL with FULL synchronization commits the queue and sequence ledger. Failed uploads retain records and persist exponential retry state, capped at five minutes with jitter. Restarting preserves pending records and sequence allocation. Acknowledged records leave the pending queue but remain in the local reconciliation ledger. Disk failure, exhausted storage, a stopped simulator and a powered-off host are outside this simulator's continuity guarantee. Monitor disk capacity before a long outage test.

Do not reuse a node that has a separate sequence producer. Do not manually delete a queue and restart its sequence on the same node. Register a replacement node or recover the durable ledger.

Run python -m unittest -v test_simulator.py for queue verification. Research protocols and limits are in [Sensor reliability](./SENSOR_RELIABILITY.md).
