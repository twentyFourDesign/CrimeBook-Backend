"use client";

import { useCallback, useEffect, useState } from "react";
import { Btn, control, ErrorNote, Label, PageTitle, Section, textLink } from "../_components/ui";
import { day, words } from "../_lib/format";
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

  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <p className="text-base text-muted">Loading…</p>;

  const years = Array.from({ length: new Date().getFullYear() - 2009 }, (_, i) => 2010 + i);
  const count = new Map(data.coverage.map((c) => [`${c.state}|${c.year}`, c.count]));
  const states = [...NORTH_EAST, ...NIGERIAN_STATES.filter((s) => !(NORTH_EAST as readonly string[]).includes(s))];
  const total = data.coverage.reduce((n, c) => n + c.count, 0);

  return (
    <div className="space-y-9">
      <PageTitle title="Research data" note="Past incidents with sources, and the community reporting pilot. Police accounts cannot open this page." />
      <ErrorNote>{error}</ErrorNote>

      <Section
        title={`${total.toLocaleString()} past incidents`}
        note={`${data.unreviewed.toLocaleString()} have not been checked by a person yet. An empty square means nothing has been collected, not that nothing happened.`}
        action={<Btn tone="quiet" onClick={() => download("archive")}>Download as CSV</Btn>}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr>
                <th className="pr-3 pb-2 text-left">State</th>
                {years.map((y) => <th key={y} className="px-1.5 pb-2 font-semibold">{y}</th>)}
                <th className="px-2 pb-2">All</th>
              </tr>
            </thead>
            <tbody>
              {states.map((s) => {
                const cells = years.map((y) => count.get(`${s}|${y}`) ?? 0);
                return (
                  <tr key={s} className="border-t border-rule">
                    <th className="whitespace-nowrap py-1.5 pr-3 text-left font-semibold">{s}</th>
                    {cells.map((c, i) => (
                      <td key={years[i]} className={`text-center ${c ? "bg-sky font-semibold" : ""}`}>{c || ""}</td>
                    ))}
                    <td className="text-center font-semibold">{cells.reduce((a, b) => a + b, 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-base text-muted">
          Compared with:{" "}
          {data.reference.length
            ? data.reference.map((r) => `${r.dataset} ${r.version} (${r.count})`).join(", ")
            : "none loaded"}
        </p>
      </Section>

      <Section title="Check against the source" note="Open the source, then say whether our summary matches it.">
        <ul>
          {data.review.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-rule py-4 text-base">
              <div className="max-w-2xl">
                <p className="font-bold">
                  {r.place ?? "Place not stated"}, {r.state}, {day(r.startDate)}
                </p>
                <p>
                  {r.summary} Deaths: {r.deathsMin === null ? "not stated" : r.deathsMin === r.deathsMax ? r.deathsMin : `${r.deathsMin} to ${r.deathsMax}`}.
                </p>
                {r.note && <p className="text-muted">{r.note}</p>}
                {r.sources.map((s) => (
                  <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className={`mr-4 ${textLink}`}>
                    {s.publisher}
                  </a>
                ))}
              </div>
              <div className="flex gap-1">
                <Btn disabled={busy} onClick={() => send("PATCH", `/api/admin/research/archive/${r.id}`, { reviewStatus: "CONFIRMED" })}>It matches</Btn>
                <Btn tone="danger" disabled={busy} onClick={() => send("PATCH", `/api/admin/research/archive/${r.id}`, { reviewStatus: "REJECTED" })}>Reject</Btn>
              </div>
            </li>
          ))}
          {!data.review.length && <li className="text-base text-muted">Nothing is waiting.</li>}
        </ul>
      </Section>

      <Section
        title="Community reporting pilot"
        action={<Btn tone="quiet" onClick={() => download("pilot")}>Download without names</Btn>}
      >
        {data.pilots.length === 0 && <p className="text-base text-muted">No pilot has been set up.</p>}
        {data.pilots.map((p) => (
          <p key={p.slug} className="text-base">
            {p.name}, {p.state}: {p.isOpen ? "open" : "closed"}, {p._count.reports} reports
          </p>
        ))}
        <ul className="mt-4">
          {data.reports.map((r) => (
            <li key={r.id} className="border-t border-rule py-4 text-base">
              <p className="font-bold">
                {words(r.eventType)}, {r.lga}, {day(r.eventDate)}, {words(r.status).toLowerCase()}
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {STEPS.map((step) => {
                  const c = r.checks.find((x) => x.step === step);
                  return (
                    <Label key={step} text={words(step)}>
                      <select
                        className={control}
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
                    </Label>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
