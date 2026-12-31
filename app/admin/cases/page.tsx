"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { control, DataTable, ErrorNote, Label, Pager, PageTitle, textLink } from "../_components/ui";
import { day, words } from "../_lib/format";
import { useAdminSession } from "../_lib/admin-session";

type CaseRow = {
  id: string;
  caseNumber: string;
  status: string;
  priority: number;
  createdAt: string;
  reportId: string;
  report: {
    crimeCategory: string;
    title: string | null;
    descriptionPreview: string;
    status: string;
    locationLabel: string | null;
    locationAddress: string | null;
  };
  assignmentCount: number;
  leadOfficer: { id: string; name: string; email: string } | null;
};

type ApiOk<T> = { success: true; message: string; data: T };
type ApiErr = { success: false; message: string };

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

const CASE_STATUSES = [
  "OPEN",
  "RESPONDING",
  "INVESTIGATING",
  "SUSPECT_DETAINED",
  "SUSPECT_ARRESTED",
  "CLOSED",
  "COLD_CASE",
] as const;

export default function AdminCasesPage() {
  const { accessToken, authHeaders } = useAdminSession();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>("");
  const [rows, setRows] = useState<CaseRow[]>([]);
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
        params.set("pageSize", "20");
        if (status) params.set("status", status);

        const res = await fetch(`/api/admin/cases?${params.toString()}`, {
          headers: authHeaders(),
        });
        const payload = await parseJson<
          ApiOk<{ items: CaseRow[]; total: number; totalPages: number }> | ApiErr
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
    [accessToken, authHeaders, page, status]
  );

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-7">
      <PageTitle title="Cases" note="Cases that officers have opened from reports." />

      <Label text="Stage" className="sm:max-w-xs">
          <select
            className={control}
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">All</option>
            {CASE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {words(s)}
              </option>
            ))}
          </select>
      </Label>

      <ErrorNote>{error}</ErrorNote>

      <DataTable head={["Case", "Stage", "Report", "Lead officer", "Officers"]} loading={loading} count={rows.length} empty="No cases match.">
        {rows.map((c) => (
          <tr key={c.id}>
            <td className="whitespace-nowrap">
              <Link href={`/admin/cases/${c.id}`} className={textLink}>
                {c.caseNumber}
              </Link>
              <p className="text-sm text-muted">{day(c.createdAt)}</p>
            </td>
            <td>{words(c.status)}</td>
            <td className="min-w-64 max-w-md">
              <p className="font-bold">{c.report.title?.trim() || words(c.report.crimeCategory)}</p>
              <p className="line-clamp-2 text-muted">{c.report.descriptionPreview}</p>
            </td>
            <td>{c.leadOfficer ? c.leadOfficer.name : "Nobody yet"}</td>
            <td>{c.assignmentCount}</td>
          </tr>
        ))}
      </DataTable>

      <Pager page={page} totalPages={totalPages} total={total} loading={loading} onPage={setPage} />
    </div>
  );
}
