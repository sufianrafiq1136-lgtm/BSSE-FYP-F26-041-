"use client";
import { useState, useEffect, type FormEvent } from "react";
import { api } from "@/lib/api";
import {
  listDrafts,
  writeDraft,
  syncDrafts,
  queueEvent,
  type Draft,
} from "./queue";
import {
  today,
  type Entry,
  type Daily,
  type Batch,
  type Detail,
} from "./types";

const fields = [
  ["mortality", "Mortality", "اموات"],
  ["culls", "Culls", "چھانٹی"],
  ["feed", "Feed (kg)", "خوراک (کلوگرام)"],
  ["water", "Water (L)", "پانی (لیٹر)"],
  ["sample", "Birds weighed", "وزن کیے گئے پرندے"],
  ["weight", "Average sample weight (g)", "اوسط وزن (گرام)"],
] as const;
export function EntryForm({
  farm,
  user,
  batch,
  record,
  refresh,
}: {
  farm: string;
  user: string;
  batch: Batch;
  record?: Daily;
  refresh: () => void;
}) {
  const [urdu, setUrdu] = useState(false),
    [online, setOnline] = useState(true),
    [drafts, setDrafts] = useState<Draft[]>([]),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{
    draft: Draft;
    current?: Daily;
  } | null>(null);
  const tr = (en: string, ur: string) => (urdu ? ur : en);
  useEffect(() => {
    let active = true;
    const update = () => {
      setOnline(navigator.onLine);
      void listDrafts(user, farm)
        .then((rows) => {
          if (active) setDrafts(rows.filter((d) => d.batch === batch.id));
        })
        .catch(() => {
          if (active) setNotice("Device storage is unavailable.");
        });
    };
    update();
    window.addEventListener(queueEvent, update);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      active = false;
      window.removeEventListener(queueEvent, update);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [user, farm, batch.id]);
  async function resolveDraft(d: Draft) {
    try {
      const detail = (
        await api.get<Detail>("/api/v1/farms/" + farm + "/batches/" + batch.id)
      ).data;
      setReview({
        draft: d,
        current: detail.records.find((r) => r.day === d.entry.day),
      });
      setNotice("");
    } catch {
      setNotice(
        tr(
          "Reconnect to review the current record.",
          "موجودہ ریکارڈ دیکھنے کے لیے دوبارہ رابطہ کریں۔",
        ),
      );
    }
  }
  const current = review?.current ?? record;
  const initial = review?.draft.entry ?? record;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      d = new FormData(form);
    const entry: Entry = {
      day: String(d.get("day")),
      mortality: Number(d.get("mortality")),
      culls: Number(d.get("culls")),
      feed: Number(d.get("feed")),
      water: Number(d.get("water")),
      sample: Number(d.get("sample")),
      weight: d.get("weight") ? Number(d.get("weight")) : null,
      notes: String(d.get("notes")),
    };
    if ((entry.sample === 0) !== (entry.weight === null)) {
      setNotice(
        tr(
          "Enter both sample count and weight, or leave weight empty and count zero.",
          "نمونے کی تعداد اور وزن دونوں درج کریں یا تعداد صفر اور وزن خالی رکھیں۔",
        ),
      );
      return;
    }
    if (
      !window.confirm(
        tr("Save this flock record?", "کیا یہ ریکارڈ محفوظ کریں؟"),
      )
    )
      return;
    setBusy(true);
    try {
      const draft: Draft = {
        key: crypto.randomUUID(),
        farm,
        user,
        batch: batch.id,
        record: current?.id,
        version: current?.version,
        entry,
        state: "pending",
        created: Date.now(),
      };
      await writeDraft(draft);
      if (review) await writeDraft(review.draft, true);
      setReview(null);
      await syncDrafts(user, farm);
      if (navigator.onLine) refresh();
      form.reset();
      setNotice("");
    } catch {
      setNotice(
        tr(
          "Could not finish saving. Check the queue before trying again.",
          "محفوظ کرنے سے پہلے قطار کی حالت دیکھیں۔",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="sf-panel"
      lang={urdu ? "ur" : "en"}
      dir={urdu ? "rtl" : "ltr"}
    >
      <div className="flex flex-wrap justify-between gap-3">
        <h2>
          {tr(
            current ? "Correct daily record" : "Add daily record",
            current ? "یومیہ ریکارڈ درست کریں" : "یومیہ ریکارڈ درج کریں",
          )}
        </h2>
        <button onClick={() => setUrdu(!urdu)}>
          {urdu ? "English" : "اردو"}
        </button>
      </div>
      <p aria-live="polite">
        {online
          ? tr("Online", "آن لائن")
          : tr(
              "Offline · entries stay on this device",
              "آف لائن · اندراج اس آلے پر محفوظ ہوگا",
            )}
      </p>
      {review?.current && (
        <details open>
          <summary>
            {tr("Compare the saved record", "محفوظ ریکارڈ سے موازنہ کریں")}
          </summary>
          <dl>
            {fields.map(([k, en, ur]) => (
              <div key={k}>
                {tr(en, ur)}: {review.current?.[k] ?? "—"}
              </div>
            ))}
          </dl>
          <p>{review.current.notes}</p>
        </details>
      )}
      <form
        key={review?.draft.key ?? record?.version ?? "new"}
        className="sf-management-form mt-3"
        onSubmit={submit}
      >
        <fieldset disabled={busy}>
          <label>
            {tr("Record date", "ریکارڈ کی تاریخ")}
            <input
              name="day"
              type="date"
              required
              min={batch.placement}
              max={batch.ended ?? today()}
              defaultValue={initial?.day ?? today()}
              readOnly={!!current}
            />
          </label>
          {fields.map(([key, en, ur]) => (
            <label key={key}>
              {tr(en, ur)}
              <input
                name={key}
                type="number"
                min={key === "weight" ? 0.001 : 0}
                step={["weight", "feed", "water"].includes(key) ? "any" : 1}
                required={key !== "weight"}
                defaultValue={initial?.[key] ?? (key === "sample" ? 0 : "")}
              />
            </label>
          ))}
          <label>
            {tr("Operational notes", "عملی نوٹس")}
            <textarea
              name="notes"
              maxLength={2000}
              defaultValue={initial?.notes}
            />
          </label>
          <button className="sf-btn-primary">
            {tr("Save record", "ریکارڈ محفوظ کریں")}
          </button>
        </fieldset>
      </form>
      <p role="status">{notice}</p>
      <h3 className="mt-5 font-bold">
        {tr("Entries on this device", "اس آلے پر اندراجات")}
      </h3>
      {!drafts.length && (
        <p>{tr("No entries queued.", "کوئی اندراج زیر التوا نہیں۔")}</p>
      )}
      {drafts
        .slice()
        .reverse()
        .map((d) => (
          <div key={d.key} className="border-b py-2">
            <strong>{d.entry.day}</strong> ·{" "}
            {d.state === "failed"
              ? tr("Failed", "ناکام")
              : d.state === "pending"
                ? tr("Pending synchronization", "مطابقت پذیری زیر التوا")
                : tr("Synchronized", "مطابقت پذیر")}{" "}
            {d.state === "failed" && (
              <>
                <p>{urdu ? "اندراج کا جائزہ لے کر درست کریں۔" : d.message}</p>
                <button onClick={() => void resolveDraft(d)}>
                  {tr("Review and correct", "جائزہ اور اصلاح")}
                </button>
              </>
            )}
            {d.state !== "pending" && (
              <button
                onClick={() => {
                  if (
                    window.confirm(
                      tr("Remove this local copy?", "کیا مقامی نقل حذف کریں؟"),
                    )
                  )
                    void writeDraft(d, true);
                }}
              >
                {tr("Remove local copy", "مقامی نقل حذف کریں")}
              </button>
            )}
          </div>
        ))}
    </section>
  );
}
