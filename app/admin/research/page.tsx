"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdminSession } from "../_lib/admin-session";
import { NIGERIAN_STATES, NORTH_EAST } from "@/src/lib/research/states";

type Check = { step: string; outcome: string; archiveKey: string | null };
type Data = {
  coverage: { state: string; year: number; count: number }[];
  reference: { dataset: string; version: string; count: number }[];
  unreviewed: number;
  review: {
    id: string; startDate: string; state: string; place: string | null; summary: string; note: string | null;
    deathsMin: number | null; deathsMax: number | null; sources: { url: string; publisher: string }[];
  }[];
  pilots: { slug: string; name: string; state: string; isOpen: boolean; _count: { reports: number } }[];
  reports: {
    id: string; receivedOn: string; eventDate: string; eventType: string; reporterRole: string; lga: string;
    status: string; checks: Check[];
  }[];
};

const STEPS = ["COMPLETENESS", "DUPLICATE", "PARTNER_CONFIRMATION", "MEDIA_MATCH"];
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
const card = "rounded-2xl border border-slate-200 bg-white p-5";
const button = "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export default function ResearchPage() {
  const { accessToken, authHeaders } = useAdminSession();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken) return;
    try {
      const res = await fetch("/api/admin/research", { headers: authHeaders() });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message);
      setData(body.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    }
  }, [accessToken, authHeaders]);

  useEffect(() => {
     
    void load();
  }, [load]);

  async function send(method: string, path: string, body: object) {
    setBusy(true);
    try {
      const res = await fetch(path, {
        method,
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json()).message);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function download(set: "archive" | "pilot") {
    const res = await fetch(`/api/admin/research/export?set=${set}`, { headers: authHeaders() });
    if (!res.ok) return setError("Export failed");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `crimebook-${set}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!data) return <p className="text-sm text-slate-600">{error ?? "Loading…"}</p>;

  const years = Array.from({ length: new Date().getFullYear() - 2009 }, (_, i) => 2010 + i);
  const count = new Map(data.coverage.map((c) => [`${c.state}|${c.year}`, c.count]));
  const states = [...NORTH_EAST, ...NIGERIAN_STATES.filter((s) => !(NORTH_EAST as readonly string[]).includes(s))];
  const total = data.coverage.reduce((n, c) => n + c.count, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Research data</h1>
        <p className="mt-1 text-sm text-slate-600">
          Sourced archive and community reporting pilot. Police accounts cannot open this data.
        </p>
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-900">
            Archive: {total} records, {data.unreviewed} not yet checked by a person
          </h2>
          <button className={button} onClick={() => download("archive")}>Download archive CSV</button>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Records per state and year. An empty cell means nothing has been collected, not that nothing happened.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="text-xs tabular-nums text-slate-700">
            <thead>
              <tr>
                <th className="pr-3 text-left">State</th>
                {years.map((y) => <th key={y} className="px-1.5 font-medium">{y}</th>)}
                <th className="px-2">All</th>
              </tr>
            </thead>
            <tbody>
              {states.map((s) => {
                const cells = years.map((y) => count.get(`${s}|${y}`) ?? 0);
                return (
                  <tr key={s} className="border-t border-slate-100">
                    <th className="whitespace-nowrap py-1 pr-3 text-left font-medium">{s}</th>
                    {cells.map((c, i) => (
                      <td key={years[i]} className={`text-center ${c ? "bg-blue-50 text-blue-900" : ""}`}>{c || ""}</td>
                    ))}
                    <td className="text-center font-semibold">{cells.reduce((a, b) => a + b, 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Comparison datasets:{" "}
          {data.reference.length
            ? data.reference.map((r) => `${r.dataset} ${r.version} (${r.count})`).join(", ")
            : "none loaded"}
        </p>
      </section>

      <section className={card}>
        <h2 className="font-semibold text-slate-900">Check records against their sources</h2>
        <ul className="mt-3 divide-y divide-slate-100">
          {data.review.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
              <div className="max-w-2xl">
                <p className="font-medium text-slate-900">
                  {r.startDate.slice(0, 10)} · {r.place ?? "Place not stated"}, {r.state}
                </p>
                <p className="text-slate-700">
                  {r.summary} Deaths: {r.deathsMin === null ? "not stated" : r.deathsMin === r.deathsMax ? r.deathsMin : `${r.deathsMin} to ${r.deathsMax}`}.
                </p>
                {r.note && <p className="text-slate-500">{r.note}</p>}
                {r.sources.map((s) => (
                  <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="mr-3 text-blue-700 underline">
                    {s.publisher}
                  </a>
                ))}
              </div>
              <div className="flex gap-2">
                <button className={button} disabled={busy} onClick={() => send("PATCH", `/api/admin/research/archive/${r.id}`, { reviewStatus: "CONFIRMED" })}>Matches source</button>
                <button className={button} disabled={busy} onClick={() => send("PATCH", `/api/admin/research/archive/${r.id}`, { reviewStatus: "REJECTED" })}>Reject</button>
              </div>
            </li>
          ))}
          {!data.review.length && <li className="py-3 text-sm text-slate-600">Nothing is waiting.</li>}
        </ul>
      </section>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-900">Community reporting pilot</h2>
          <button className={button} onClick={() => download("pilot")}>Download anonymised CSV</button>
        </div>
        {data.pilots.length === 0 && <p className="mt-2 text-sm text-slate-600">No pilot has been set up.</p>}
        {data.pilots.map((p) => (
          <p key={p.slug} className="mt-2 text-sm text-slate-700">
            {p.name}, {p.state}: {p.isOpen ? "open" : "closed"}, {p._count.reports} reports
          </p>
        ))}
        <ul className="mt-3 divide-y divide-slate-100">
          {data.reports.map((r) => (
            <li key={r.id} className="py-3 text-sm text-slate-700">
              <p className="font-medium text-slate-900">
                {r.eventDate.slice(0, 10)} · {label(r.eventType)} · {r.lga} · {label(r.status)}
              </p>
              <div className="mt-2 flex flex-wrap gap-4">
                {STEPS.map((step) => {
                  const c = r.checks.find((x) => x.step === step);
                  return (
                    <label key={step} className="text-xs text-slate-600">
                      {label(step)}
                      <select
                        className="ml-1 rounded border border-slate-300 px-1 py-0.5 text-slate-900"
                        disabled={busy}
                        value={c?.outcome ?? ""}
                        onChange={(e) => {
                          const outcome = e.target.value;
                          const archiveKey =
                            step === "MEDIA_MATCH" && outcome === "PASS" ? c?.archiveKey ?? null : null;
                          void send("POST", `/api/admin/research/reports/${r.id}`, { step, outcome, archiveKey });
                        }}
                      >
                        <option value="" disabled>Not done</option>
                        <option value="PASS">Pass</option>
                        <option value="FAIL">Fail</option>
                        <option value="UNCLEAR">Unclear</option>
                      </select>
                    </label>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
