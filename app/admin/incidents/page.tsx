"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { control, DataTable, ErrorNote, Label, Pager, PageTitle, textLink } from "../_components/ui";
import { reportStatus, when, words } from "../_lib/format";
import { useAdminSession } from "../_lib/admin-session";
import { CRIME_CATEGORIES } from "@/src/lib/reports/crime-types";

type IncidentRow = {
  id: string;
  crimeCategory: string;
  otherCrimeType: string | null;
  title: string | null;
  status: string;
  visibility: string;
  isAnonymous: boolean;
  latitude: number;
  longitude: number;
  locationAddress: string | null;
  locationLabel: string | null;
  caseId: string | null;
  createdAt: string;
  reporter: { id: string; name: string; email: string } | null;
};

type ApiOk<T> = { success: true; message: string; data: T };
type ApiErr = { success: false; message: string };

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

const STATUSES = [
  "SUBMITTED",
  "COMMUNITY_CONFIRMED",
  "POLICE_VERIFIED",
  "UNDER_INVESTIGATION",
  "RESOLVED",
  "REJECTED",
  "ARCHIVED",
] as const;

export default function AdminIncidentsPage() {
  const { accessToken, authHeaders } = useAdminSession();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>("");
  const [crimeCategory, setCrimeCategory] = useState<string>("");
  const [rows, setRows] = useState<IncidentRow[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (pageNum?: number) => {
      if (!accessToken) return;
      const p = pageNum ?? page;
      setError(null);
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("page", String(p));
        params.set("pageSize", "30");
        if (status) params.set("status", status);
        if (crimeCategory) params.set("crimeCategory", crimeCategory);

        const res = await fetch(`/api/admin/incidents?${params.toString()}`, {
          headers: authHeaders(),
        });
        const payload = await parseJson<
          ApiOk<{ items: IncidentRow[]; total: number; totalPages: number }> | ApiErr
        >(res);
        if (!res.ok || !payload.success) {
          throw new Error("message" in payload ? payload.message : "Failed to load");
        }
        setRows(payload.data.items);
        setTotalPages(payload.data.totalPages);
        setTotal(payload.data.total);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    },
    [accessToken, authHeaders, page, status, crimeCategory]
  );

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-7">
      <PageTitle title="Incidents" note="Every report sent through the app." />

      <div className="grid gap-4 sm:max-w-2xl sm:grid-cols-2">
        <Label text="Stage">
          <select
            className={control}
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {reportStatus(s)}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Crime type">
          <select
            className={control}
            value={crimeCategory}
            onChange={(e) => {
              setPage(1);
              setCrimeCategory(e.target.value);
            }}
          >
            <option value="">All</option>
            {CRIME_CATEGORIES.map((s) => (
              <option key={s} value={s}>
                {words(s)}
              </option>
            ))}
          </select>
        </Label>
      </div>

      <ErrorNote>{error}</ErrorNote>

      <DataTable head={["Report", "Stage", "Place", "Sent by", "Case"]} loading={loading} count={rows.length} empty="No incidents match.">
        {rows.map((r) => (
          <tr key={r.id}>
            <td>
              <p className="font-bold">{r.title?.trim() || r.otherCrimeType || words(r.crimeCategory)}</p>
              <p className="text-sm text-muted">{when(r.createdAt)}</p>
            </td>
            <td>{reportStatus(r.status)}</td>
            <td className="max-w-64">
              {r.locationLabel || r.locationAddress || `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`}
            </td>
            <td>{r.isAnonymous || !r.reporter ? "Name left out" : r.reporter.email}</td>
            <td>
              {r.caseId ? (
                <Link href={`/admin/cases/${r.caseId}`} className={textLink}>
                  Open case
                </Link>
              ) : (
                "None"
              )}
            </td>
          </tr>
        ))}
      </DataTable>

      <Pager page={page} totalPages={totalPages} total={total} loading={loading} onPage={setPage} />
    </div>
  );
}
