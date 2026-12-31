"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminSession } from "../_lib/admin-session";
import { Btn, ErrorNote, Facts, Figures, PageTitle, Section } from "../_components/ui";
import { reportStatus, roleName, words } from "../_lib/format";
import { AreaChart } from "./_components/AreaChart";
import { BarChart } from "./_components/BarChart";
import { HeatGrid } from "./_components/HeatGrid";
import { FilterBar, type Filters } from "./_components/FilterBar";

// ─── Types ────────────────────────────────────────────────────────────────────

type IncidentPt = {
  id: string;
  crimeCategory: string;
  status: string;
  createdAt: string;
  credibilityScore: number;
  latitude: number | null;
  longitude: number | null;
  isAnonymous: boolean;
};

type StatsPayload = {
  users: { total: number; byRole: Record<string, number>; byStatus: Record<string, number> };
  incidents: { total: number; byStatus: Record<string, number> };
  cases: { total: number; byStatus: Record<string, number> };
  verifications: { pendingCommunity: number; pendingPolice: number };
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

type Metric = {
  id: string;
  metricName: string;
  metricValue: number;
  dimension: string | null;
};

type AnalyticsPayload = { hotspots: Hotspot[]; patterns: Pattern[]; metrics: Metric[] };

type ApiOk<T> = { success: true; data: T };
type ApiErr = { success: false; message: string };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getTimeRangeCutoff(range: Filters["timeRange"]): Date | null {
  if (range === "all") return null;
  const now = new Date();
  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : 365;
  now.setDate(now.getDate() - days);
  return now;
}

function bucketByDay(items: IncidentPt[], range: Filters["timeRange"]): { label: string; value: number }[] {
  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : range === "1y" ? 365 : null;
  const now = new Date();

  if (days === null) {
    // Monthly buckets for "all time"
    const map: Record<string, number> = {};
    for (const item of items) {
      const d = new Date(item.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      map[key] = (map[key] ?? 0) + 1;
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({
      label: new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }),
      value: v,
    }));
  }

  // Daily buckets
  const buckets: Record<string, number> = {};
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    buckets[key] = 0;
  }
  for (const item of items) {
    const key = new Date(item.createdAt).toISOString().slice(0, 10);
    if (key in buckets) buckets[key]++;
  }
  const short = (key: string) =>
    new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const daily = Object.entries(buckets).sort(([a], [b]) => a.localeCompare(b));
  if (days <= 30) return daily.map(([k, v]) => ({ label: short(k), value: v }));

  // Longer periods add up whole weeks, counted back from today so the last one is complete.
  const weeks: { label: string; value: number }[] = [];
  for (let end = daily.length; end > 0; end -= 7) {
    const week = daily.slice(Math.max(0, end - 7), end);
    if (week.length < 4) break; // a day or two left over would look like a sudden drop
    weeks.unshift({ label: short(week[0][0]), value: week.reduce((n, [, v]) => n + v, 0) });
  }
  return weeks;
}

export default function AnalyticsPage() {
  const { accessToken, authHeaders } = useAdminSession();
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [incidents, setIncidents] = useState<IncidentPt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [computing, setComputing] = useState(false);
  const [filters, setFilters] = useState<Filters>({
    timeRange: "30d",
    categories: [],
    statuses: [],
  });

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    setLoading(true);
    try {
      const auth = authHeaders();
      const [statsRes, analyticsRes, incRes] = await Promise.all([
        fetch("/api/admin/stats", { headers: auth }),
        fetch("/api/admin/analytics", { headers: auth }),
        fetch("/api/admin/incidents?pageSize=1000", { headers: auth }),
      ]);

      const [statsJson, analyticsJson, incJson] = await Promise.all([
        statsRes.json() as Promise<ApiOk<StatsPayload> | ApiErr>,
        analyticsRes.json() as Promise<ApiOk<AnalyticsPayload> | ApiErr>,
        incRes.json() as Promise<ApiOk<{ items: IncidentPt[] }> | ApiErr>,
      ]);

      if (!statsRes.ok || !statsJson.success) throw new Error("Failed to load stats");
      setStats((statsJson as ApiOk<StatsPayload>).data);

      if (analyticsRes.ok && analyticsJson.success)
        setAnalytics((analyticsJson as ApiOk<AnalyticsPayload>).data);

      if (incRes.ok && incJson.success)
        setIncidents((incJson as ApiOk<{ items: IncidentPt[] }>).data.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [accessToken, authHeaders]);

  useEffect(() => { load(); }, [load]);

  const computeAnalytics = async () => {
    if (!accessToken || computing) return;
    setComputing(true);
    try {
      const res = await fetch("/api/admin/analytics", { method: "POST", headers: authHeaders() });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message ?? "Failed");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setComputing(false);
    }
  };

  // ─── Filtered incidents ───────────────────────────────────────────────────
  const filtered = useMemo(() => {
    const cutoff = getTimeRangeCutoff(filters.timeRange);
    return incidents.filter((inc) => {
      if (cutoff && new Date(inc.createdAt) < cutoff) return false;
      if (filters.categories.length > 0 && !filters.categories.includes(inc.crimeCategory)) return false;
      if (filters.statuses.length > 0 && !filters.statuses.includes(inc.status)) return false;
      return true;
    });
  }, [incidents, filters]);

  // ─── Derived chart data ───────────────────────────────────────────────────
  const timeSeries = useMemo(() => bucketByDay(filtered, filters.timeRange), [filtered, filters.timeRange]);

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const inc of filtered) map[inc.crimeCategory] = (map[inc.crimeCategory] ?? 0) + 1;
    return Object.entries(map).map(([label, value]) => ({
      label,
      value
    }));
  }, [filtered]);

  const byStatus = useMemo(() => {
    const map: Record<string, number> = {};
    for (const inc of filtered) map[inc.status] = (map[inc.status] ?? 0) + 1;
    return Object.entries(map).map(([label, value]) => ({
      label,
      value
    }));
  }, [filtered]);

  const credBuckets = useMemo(() => {
    const buckets = [
      { label: "0 to 20", min: 0, max: 20, value: 0 },
      { label: "21 to 40", min: 21, max: 40, value: 0 },
      { label: "41 to 60", min: 41, max: 60, value: 0 },
      { label: "61 to 80", min: 61, max: 80, value: 0 },
      { label: "81 to 100", min: 81, max: 100, value: 0 },
    ];
    for (const inc of filtered) {
      const score = inc.credibilityScore ?? 50;
      const b = buckets.find((b) => score >= b.min && score <= b.max);
      if (b) b.value++;
    }
    return buckets.map((b) => ({ label: b.label, value: b.value }));
  }, [filtered]);

  const resolvedCount = useMemo(
    () => filtered.filter((i) => i.status === "RESOLVED" || i.status === "POLICE_RESOLVED").length,
    [filtered]
  );
  const resolutionRate = filtered.length > 0 ? Math.round((resolvedCount / filtered.length) * 100) : 0;
  const anonymousCount = useMemo(() => filtered.filter((i) => i.isAnonymous).length, [filtered]);
  const anonPct = filtered.length > 0 ? Math.round((anonymousCount / filtered.length) * 100) : 0;

  return (
    <div className="space-y-9">
      <PageTitle
        title="Trends"
        action={
          <Btn tone="quiet" onClick={computeAnalytics} disabled={computing}>
            {computing ? "Working it out…" : "Update hotspots and patterns"}
          </Btn>
        }
      />
      <ErrorNote>{error}</ErrorNote>

      {loading ? (
        <p className="text-base text-muted">Loading…</p>
      ) : (
        <>
          <FilterBar filters={filters} onChange={setFilters} />

          <Figures
            items={[
              { label: "Incidents", value: filtered.length },
              { label: "Resolved", value: `${resolutionRate}%`, note: `${resolvedCount} of ${filtered.length}` },
              { label: "Sent without a name", value: `${anonPct}%`, note: `${anonymousCount} of ${filtered.length}` },
              { label: "Hotspots scoring over 70", value: analytics?.hotspots.filter((h) => h.riskScore > 70).length ?? 0 },
            ]}
          />

          <Section
            title="Incidents over time"
            note={
              filters.timeRange === "all" ? "Each point is a month." : filters.timeRange === "7d" || filters.timeRange === "30d" ? "Each point is a day." : "Each point is a week."
            }
          >
            <AreaChart data={timeSeries} unit="Incidents" />
          </Section>

          <div className="grid gap-x-10 gap-y-9 xl:grid-cols-2">
            <Section title="Crime types">
              <BarChart items={byCategory} />
            </Section>
            <Section title="Stages">
              <BarChart items={byStatus.map((s) => ({ ...s, label: reportStatus(s.label) }))} />
            </Section>
            <Section title="How likely reports are genuine" note="The automatic score out of 100, by number of incidents.">
              <BarChart items={credBuckets} sort={false} />
            </Section>
            <Section title="Hotspots" note="Areas with the highest risk score, out of 100. Not changed by the filters.">
              {analytics?.hotspots.length ? (
                <Facts
                  items={analytics.hotspots.slice(0, 6).map((h, i) => [
                    `${i + 1}. ${words(h.crimeCategory) || "Mixed crimes"}`,
                    `${Math.round(h.riskScore)}, from ${h.incidentCount} incidents`,
                  ])}
                />
              ) : (
                <p className="text-base text-muted">No hotspots yet.</p>
              )}
            </Section>
          </div>

          <Section title="Busiest hours" note="Darker squares have more incidents. Not changed by the filters.">
            <HeatGrid patterns={analytics?.patterns ?? []} />
          </Section>

          <div className="grid gap-x-10 gap-y-9 xl:grid-cols-2">
            <Section title="Cases by stage" note="Every case.">
              <BarChart items={Object.entries(stats?.cases.byStatus ?? {}).map(([k, v]) => ({ label: words(k), value: v }))} />
            </Section>
            <Section title="Users by role" note="Every account.">
              <BarChart items={Object.entries(stats?.users.byRole ?? {}).map(([k, v]) => ({ label: roleName(k), value: v }))} />
            </Section>
          </div>

          {analytics?.metrics.length ? (
            <Figures
              items={analytics.metrics.map((m) => ({
                label: words(m.metricName),
                value: m.metricValue.toFixed(m.metricValue < 1 ? 2 : 1),
              }))}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
