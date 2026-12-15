import { api, ApiError } from "@/lib/api";
import type { Entry } from "./types";

export interface Draft {
  key: string;
  user: string;
  farm: string;
  batch: string;
  record?: string;
  version?: number;
  entry: Entry;
  state: "pending" | "failed" | "synchronized";
  message?: string;
  created: number;
}
const changed = "smartfarms-flock-queue";
export const queueEvent = changed;
let database: Promise<IDBDatabase> | undefined;
function db() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("smartfarms-flock-entries", 1);
    open.onupgradeneeded = () => {
      const store = open.result.createObjectStore("entries", {
        keyPath: "key",
      });
      store.createIndex("scope", ["user", "farm"]);
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => {
      database = undefined;
      reject(open.error);
    };
  }));
}
export async function listDrafts(user: string, farm: string): Promise<Draft[]> {
  const store = (await db()).transaction("entries").objectStore("entries");
  return new Promise((resolve, reject) => {
    const r = store.index("scope").getAll([user, farm]);
    r.onsuccess = () =>
      resolve((r.result as Draft[]).sort((a, b) => a.created - b.created));
    r.onerror = () => reject(r.error);
  });
}
export async function writeDraft(draft: Draft, remove = false) {
  const tx = (await db()).transaction("entries", "readwrite");
  const store = tx.objectStore("entries");
  if (remove) store.delete(draft.key);
  else store.put(draft);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  window.dispatchEvent(new Event(changed));
}
export async function syncDrafts(user: string, farm: string) {
  async function run() {
    if (!navigator.onLine) return;
    for (const d of await listDrafts(user, farm)) {
      if (d.state !== "pending") continue;
      const url = "/api/v1/farms/" + farm + "/batches/" + d.batch + "/records";
      const body = {
        ...d.entry,
        requestKey: d.key,
        accountId: user,
        ...(d.record ? { version: d.version } : {}),
      };
      try {
        if (d.record) await api.patch(url + "/" + d.record, body);
        else await api.post(url, body);
      } catch (e) {
        if (
          !(e instanceof ApiError) ||
          !e.status ||
          e.status === 401 ||
          e.status >= 500
        )
          return;
        await writeDraft({ ...d, state: "failed", message: e.message });
        continue;
      }
      await writeDraft({ ...d, state: "synchronized" });
      window.dispatchEvent(
        new CustomEvent("flock-record-saved", {
          detail: { user, farm, batch: d.batch },
        }),
      );
    }
  }
  if (navigator.locks)
    await navigator.locks.request("flock-" + user + "-" + farm, run);
  else await run();
}
