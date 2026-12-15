"use client";

import { useState, type ReactNode, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";

export function useRecords<T>(path: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["management", user?.id, path],
    enabled: enabled && !!user,
    queryFn: async ({ signal }) =>
      (await api.get<T[]>("/api/v1/" + path, { signal })).data,
  });
}

export function Field({
  label,
  name,
  value,
  min = 2,
  max = 150,
  pattern,
  type = "text",
}: {
  label: string;
  name: string;
  value?: string;
  min?: number;
  max?: number;
  pattern?: string;
  type?: string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        minLength={min}
        maxLength={max}
        pattern={pattern}
        required
        autoComplete={type === "password" ? "new-password" : "off"}
      />
    </label>
  );
}

export function SaveForm({
  children,
  action,
  submit,
  refresh,
}: {
  children?: ReactNode;
  action: (data: FormData) => Promise<unknown>;
  submit: string;
  refresh: () => Promise<unknown>;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setPending(true);
    setMessage("");
    try {
      await action(new FormData(form));
      form.reset();
      await refresh();
      setMessage("Changes saved.");
    } catch (error) {
      setMessage(
        error instanceof ApiError && error.status === 409
          ? "This record already exists. Check the name or code."
          : "Could not save. Check the details and try again.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={save} className="sf-management-form">
      <fieldset disabled={pending}>
        {children}
        <button className="sf-btn-primary">
          {pending ? "Saving…" : submit}
        </button>
      </fieldset>
      <span role="status">{message}</span>
    </form>
  );
}

export function Records({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="sf-records">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((v, i) => (
                <td key={headers[i]}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="p-4 text-sm">{empty}</p>}
    </div>
  );
}

export function Summary({ items }: { items: [string, number][] }) {
  return (
    <dl className="sf-summary-banner mb-5 grid gap-4 p-6 sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm">{label}</dt>
          <dd className="text-3xl font-bold text-[#173d30]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AccountFields() {
  return (
    <>
      <Field label="Full name" name="fullName" />
      <Field
        label="Username (lowercase letters, numbers, dots, dashes or underscores)"
        name="username"
        min={3}
        max={100}
        pattern="[a-z0-9._\-]{3,100}"
      />
      <Field
        label="Temporary password (12 characters or more)"
        name="password"
        min={12}
        max={128}
        type="password"
      />
    </>
  );
}
export function StatusSelect({ active }: { active: boolean }) {
  return (
    <label>
      Status
      <select name="status" defaultValue={active ? "active" : "inactive"}>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </select>
    </label>
  );
}
export function AccountValues(data: FormData) {
  return {
    fullName: data.get("fullName"),
    username: data.get("username"),
    password: data.get("password"),
  };
}
