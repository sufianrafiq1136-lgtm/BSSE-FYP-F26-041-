"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { today } from "../production/types";
import { categories, url, type FinanceEntry } from "./types";
export function EntryForm({
  farm,
  batch,
  kind,
  entry,
}: {
  farm: string;
  batch: string;
  kind: "expense" | "sale";
  entry?: FinanceEntry;
}) {
  const router = useRouter(),
    client = useQueryClient(),
    expense = kind === "expense",
    list = expense ? "expenses" : "sales";
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [category, setCategory] = useState(entry?.category ?? "Chicks");
  const [version] = useState(entry?.version);
  const last = useRef({ signature: "", key: "" });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget),
      text = (k: string) => String(data.get(k) ?? "").trim();
    const body = {
      day: text("day"),
      amount: text("amount"),
      notes: text("notes"),
      ...(text("unitCost") ? { unitCost: text("unitCost") } : {}),
      ...(expense
        ? {
            category,
            ...(text("quantity") ? { quantity: text("quantity") } : {}),
            ...(category === "Diesel" && text("dieselRef")
              ? { dieselRef: text("dieselRef") }
              : {}),
          }
        : { birds: Number(text("birds")), weightKg: text("weightKg") }),
      ...(entry ? { version } : {}),
    };
    if (!window.confirm("Save this " + kind + " for the selected batch?"))
      return;
    const signature = JSON.stringify(body);
    if (signature !== last.current.signature)
      last.current = { signature, key: crypto.randomUUID() };
    setBusy(true);
    setMessage("");
    try {
      const path = "/api/v1/farms/" + farm + "/costing/" + batch + "/" + list,
        payload = { ...body, requestKey: last.current.key };
      if (entry) await api.patch(path + "/" + entry.id, payload);
      else await api.post(path, payload);
      await client.invalidateQueries();
      router.push(url(list, farm, batch));
    } catch (error) {
      setMessage(
        error instanceof ApiError
          ? error.details?.join(" ") || error.message
          : "Could not save this entry. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function number(
    label: string,
    name: string,
    value: string | number | null | undefined,
    min: string,
    step: string,
    required = true,
  ) {
    return (
      <label>
        {label}
        <input
          name={name}
          type="number"
          min={min}
          step={step}
          required={required}
          defaultValue={value ?? ""}
        />
      </label>
    );
  }
  return (
    <section className="sf-panel">
      <h2>
        {entry ? "Edit" : "Add"} {kind}
      </h2>
      <form className="sf-management-form" onSubmit={submit}>
        <fieldset
          disabled={busy}
          className="grid! min-w-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&_label]:min-w-0 [&_input]:w-full"
        >
          <label>
            {expense ? "Transaction date" : "Sale date"}
            <input
              required
              type="date"
              name="day"
              max={today()}
              defaultValue={entry?.day ?? today()}
            />
          </label>
          {expense ? (
            <>
              <label>
                Expense category
                <select
                  name="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              {number(
                "Quantity (optional)",
                "quantity",
                entry?.quantity,
                "0.001",
                "0.001",
                false,
              )}
            </>
          ) : (
            <>
              {number("Birds sold", "birds", entry?.birds, "1", "1")}
              {number(
                "Measured sale weight (kg)",
                "weightKg",
                entry?.weightKg,
                "0.001",
                "0.001",
              )}
            </>
          )}
          {number(
            expense
              ? "Unit cost (PKR, optional)"
              : "Price per kg (PKR, optional)",
            "unitCost",
            entry?.unitCost,
            "0",
            "0.01",
            false,
          )}
          {number(
            expense ? "Expense amount (PKR)" : "Total sales revenue (PKR)",
            "amount",
            entry?.amount,
            expense ? "0.01" : "0",
            "0.01",
          )}
          {expense && category === "Diesel" && (
            <label>
              Diesel event reference (optional)
              <input
                name="dieselRef"
                maxLength={128}
                readOnly={!!entry?.dieselRef}
                defaultValue={entry?.dieselRef ?? ""}
              />
            </label>
          )}
          <label>
            {expense ? "Description" : "Sale notes (optional)"}
            <textarea
              className="w-full rounded-lg border border-[#bbcbbc] p-2"
              name="notes"
              maxLength={1000}
              required={expense}
              defaultValue={entry?.notes}
            />
          </label>
          <button className="sf-btn-primary justify-self-start">
            {busy ? "Saving…" : "Save " + kind}
          </button>
        </fieldset>
      </form>
      <p className="mt-3 text-sm text-[#991b1b]" role="alert">
        {message}
      </p>
    </section>
  );
}
