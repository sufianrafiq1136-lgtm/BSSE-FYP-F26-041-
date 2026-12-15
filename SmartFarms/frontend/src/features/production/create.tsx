"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { href, today, type Shed } from "./types";
export function CreateBatch({
  sheds,
  farm,
  owner,
  reload,
}: {
  sheds: Shed[];
  farm: string;
  owner: boolean;
  reload: () => Promise<unknown>;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter(),
    available = sheds.filter((s) => s.isActive);
  async function save(e: FormEvent<HTMLFormElement>, capacity: boolean) {
    e.preventDefault();
    if (busy) return;
    const d = new FormData(e.currentTarget);
    if (
      !window.confirm(capacity ? "Update shed capacity?" : "Create this batch?")
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      const base = "/api/v1/farms/" + farm;
      if (capacity) {
        await api.patch(base + "/sheds/" + d.get("shedId") + "/capacity", {
          capacity: Number(d.get("capacity")),
        });
        await reload();
        setMessage("Shed capacity saved.");
      } else {
        const data = Object.fromEntries(d);
        const b = await api.post(base + "/batches", {
          ...data,
          chicks: Number(data.chicks),
          initialWeight: Number(data.initialWeight),
          waterMin: data.waterMin ? Number(data.waterMin) : null,
          waterMax: data.waterMax ? Number(data.waterMax) : null,
        });
        router.push(href("details", farm, b.data.id));
      }
    } catch (err) {
      setMessage(
        err instanceof ApiError
          ? err.details?.join(" ") || err.message
          : "Could not save. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const shedField = (
    <label>
      Shed
      <select name="shedId" required>
        {available.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} · {s.capacity ?? "Unset"} capacity
          </option>
        ))}
      </select>
    </label>
  );
  if (!available.length)
    return (
      <section className="sf-panel">
        An active shed is required. Ask the farm owner to add a shed.
      </section>
    );
  return (
    <>
      <section className="sf-panel">
        <h2>Placement</h2>
        <form
          className="sf-management-form"
          onSubmit={(e) => void save(e, false)}
        >
          <fieldset disabled={busy}>
            {shedField}
            <label>
              Batch code
              <input
                required
                name="code"
                maxLength={64}
                pattern="[A-Za-z0-9_\-]+"
              />
            </label>
            <label>
              Breed or strain
              <input required name="breed" list="breeds" maxLength={100} />
              <datalist id="breeds">
                <option>Cobb500</option>
              </datalist>
            </label>
            <label>
              Placement date
              <input
                required
                type="date"
                name="placement"
                defaultValue={today()}
              />
            </label>
            <label>
              Expected completion
              <input required type="date" name="expected" />
            </label>
            <label>
              Initial chick count
              <input required type="number" min="1" name="chicks" />
            </label>
            <label>
              Initial average weight (g)
              <input
                required
                type="number"
                step="any"
                min="0.001"
                name="initialWeight"
              />
            </label>
            <label>
              Status
              <select name="status">
                <option>Planned</option>
                <option>Active</option>
              </select>
            </label>
            <label>
              Water-to-feed lower limit (L/kg, optional)
              <input type="number" min="0" step="any" name="waterMin" />
            </label>
            <label>
              Water-to-feed upper limit (L/kg, optional)
              <input type="number" min="0.001" step="any" name="waterMax" />
            </label>
            <button className="sf-btn-primary">Create batch</button>
          </fieldset>
        </form>
      </section>
      {owner && (
        <section className="sf-panel">
          <h2>Shed capacity</h2>
          <form
            className="sf-management-form"
            onSubmit={(e) => void save(e, true)}
          >
            <fieldset disabled={busy}>
              {shedField}
              <label>
                Maximum birds
                <input required type="number" min="1" name="capacity" />
              </label>
              <button className="sf-btn-primary">Save capacity</button>
            </fieldset>
          </form>
        </section>
      )}
      <p role="status">{message}</p>
    </>
  );
}
