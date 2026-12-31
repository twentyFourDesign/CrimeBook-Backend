"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Btn, ErrorNote, Facts, Figures, PageTitle, Section } from "./_components/ui";
import { reportStatus, roleName, words } from "./_lib/format";
import { useAdminSession } from "./_lib/admin-session";
import { BarChart } from "./analytics/_components/BarChart";

type StatsPayload = {
  users: {
    total: number;
    byRole: Record<string, number>;
    byStatus: Record<string, number>;
  };
  incidents: { total: number; byStatus: Record<string, number> };
  cases: { total: number; byStatus: Record<string, number> };
  verifications: { pendingCommunity: number; pendingPolice: number };
};

type Metric = {
  id: string;
  metricName: string;
  metricValue: number;
  dimension: string | null;
  periodStart: string;
  periodEnd: string;
  computedAt: string;
};

type Hotspot = {
  id: string;
  latitude: number;
  longitude: number;
  riskScore: number;
  crimeCategory: string | null;
  incidentCount: number;
};

type Pattern = {
  id: string;
  crimeCategory: string;
  dayOfWeek: number;
  hourOfDay: number;
  avgIncidentCount: number;
};

type AnalyticsPayload = {
  metrics: Metric[];
  hotspots: Hotspot[];
  patterns: Pattern[];
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function AdminOverviewPage() {
  const { accessToken, authHeaders } = useAdminSession();
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    setLoading(true);
    try {
      const auth = authHeaders();
      const [statsRes, analyticsRes] = await Promise.all([
        fetch("/api/admin/stats", { headers: auth }),
        fetch("/api/admin/analytics", { headers: auth }),
      ]);

      const statsPayload = await statsRes.json();
      const analyticsPayload = await analyticsRes.json();

      if (!statsRes.ok || !statsPayload.success) {
        throw new Error(statsPayload.message ?? "Failed to load stats");
      }
      setStats(statsPayload.data as StatsPayload);

      if (analyticsRes.ok && analyticsPayload.success) {
        setAnalytics(analyticsPayload.data as AnalyticsPayload);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [accessToken, authHeaders]);

  const computeAnalytics = async () => {
    if (!accessToken || computing) return;
    setComputing(true);
    try {
      const res = await fetch("/api/admin/analytics", {
        method: "POST",
        headers: authHeaders(),
      });
      const payload = await res.json();
      if (!res.ok || !payload.success) {
        throw new Error(payload.message ?? "Failed to compute analytics");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to compute");
    } finally {
      setComputing(false);
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  const waiting = stats ? stats.verifications.pendingCommunity + stats.verifications.pendingPolice : 0;

  return (
    <div className="space-y-9">
      <PageTitle
        title="Overview"
        action={
          <Btn tone="quiet" onClick={computeAnalytics} disabled={computing}>
            {computing ? "Working it out…" : "Update hotspots and patterns"}
          </Btn>
        }
      />

      <ErrorNote>{error}</ErrorNote>
      {loading && !stats ? <p className="text-base text-muted">Loading…</p> : null}

      {stats ? (
        <>
          <div className="grid gap-1 lg:grid-cols-3">
            <Link
              href="/admin/verifications"
              className="flex min-h-36 flex-col justify-between bg-ink p-5 text-white hover:bg-brand lg:col-span-2"
            >
              <span className="font-bold tracking-tight text-3xl leading-snug">
                {waiting === 0
                  ? "Nobody is waiting to be verified"
                  : `${waiting} ${waiting === 1 ? "person is" : "people are"} waiting to be verified`}
              </span>
              <span className="flex items-end justify-between gap-4 text-base font-semibold">
                <span>
                  {stats.verifications.pendingCommunity} citizens, {stats.verifications.pendingPolice} police officers
                </span>
                <span aria-hidden="true" className="text-2xl leading-none">→</span>
              </span>
            </Link>
            <Link
              href="/admin/map"
              className="flex min-h-36 items-end justify-between bg-brand p-5 text-lg font-bold text-white hover:bg-ink"
            >
              Open the incident map
              <span aria-hidden="true" className="text-2xl leading-none">→</span>
            </Link>
          </div>

          <Figures
            items={[
              { label: "Incidents", value: stats.incidents.total },
              { label: "Cases", value: stats.cases.total },
              { label: "Users", value: stats.users.total },
              ...(analytics?.metrics ?? []).map((m) => ({
                label: words(m.metricName),
                value: m.metricValue.toFixed(m.metricValue < 1 ? 2 : 1),
              })),
            ]}
          />

          <div className="grid gap-x-10 gap-y-9 lg:grid-cols-2">
            <Section title="Incidents by stage">
              <BarChart items={Object.entries(stats.incidents.byStatus).map(([k, v]) => ({ label: reportStatus(k), value: v }))} />
            </Section>
            <Section title="Users by role">
              <BarChart items={Object.entries(stats.users.byRole).map(([k, v]) => ({ label: roleName(k), value: v }))} />
            </Section>

            {analytics?.hotspots?.length ? (
              <Section title="Hotspots" note="Areas with the highest risk score, out of 100.">
                <Facts
                  items={analytics.hotspots.slice(0, 5).map((h, i) => [
                    `${i + 1}. ${words(h.crimeCategory) || "Mixed crimes"}`,
                    `${h.riskScore.toFixed(0)}, from ${h.incidentCount} incidents`,
                  ])}
                />
              </Section>
            ) : null}

            {analytics?.patterns?.length ? (
              <Section title="Busiest times" note="Average number of incidents in that hour.">
                <Facts
                  items={[...analytics.patterns]
                    .sort((a, b) => b.avgIncidentCount - a.avgIncidentCount)
                    .slice(0, 5)
                    .map((p) => [
                      `${DAYS[p.dayOfWeek]}, ${String(p.hourOfDay).padStart(2, "0")}:00`,
                      `${p.avgIncidentCount.toFixed(1)}, ${words(p.crimeCategory).toLowerCase()}`,
                    ])}
                />
              </Section>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
