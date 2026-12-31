"use client";

import { useCallback, useEffect, useState } from "react";
import { Btn, control, DataTable, ErrorNote, Label, Pager, PageTitle } from "../_components/ui";
import { roleName, words } from "../_lib/format";
import { useAdminSession } from "../_lib/admin-session";

const USER_ROLES = [
  "CITIZEN",
  "VERIFIED_COMMUNITY_MEMBER",
  "POLICE_OFFICER",
  "POLICE_COMMAND",
  "ENTERPRISE_SECURITY",
  "SYSTEM_ADMIN",
] as const;

const USER_STATUSES = ["ACTIVE", "SUSPENDED", "PENDING_VERIFICATION", "DEACTIVATED"] as const;

export type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  username: string;
  role: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  officerBadge: string | null;
  officerDepartment: string | null;
  officerPrecinct: string | null;
  officerRank: string | null;
};

type ApiOk<T> = { success: true; message: string; data: T };
type ApiErr = { success: false; message: string };

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

type Props = {
  title: string;
  description: string;
  /** If set, API query includes `roles=` (comma-separated) and role filter is hidden */
  fixedRoles?: string;
};

export function UsersAdminTable({ title, description, fixedRoles }: Props) {
  const { accessToken, authHeaders, me } = useAdminSession();
  const [page, setPage] = useState(1);
  const [role, setRole] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async (pageOverride?: number) => {
    if (!accessToken) return;
    const pageNum = pageOverride ?? page;
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageNum));
      params.set("pageSize", "20");
      if (fixedRoles) {
        params.set("roles", fixedRoles);
      } else if (role) {
        params.set("role", role);
      }
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());

      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        headers: authHeaders(),
      });
      const payload = await parseJson<
        ApiOk<{
          items: AdminUserRow[];
          total: number;
          totalPages: number;
        }> | ApiErr
      >(res);
      if (!res.ok || !payload.success) {
        throw new Error("message" in payload ? payload.message : "Failed to load users");
      }
      setRows(payload.data.items);
      setTotalPages(payload.data.totalPages);
      setTotal(payload.data.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [accessToken, authHeaders, page, role, status, q, fixedRoles]);

  useEffect(() => {
    load();
  }, [load]);

  const patchStatus = async (userId: string, next: (typeof USER_STATUSES)[number]) => {
    if (!accessToken) return;
    setActionId(userId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(),
        },
        body: JSON.stringify({ status: next }),
      });
      const payload = await parseJson<ApiOk<unknown> | ApiErr>(res);
      if (!res.ok || !payload.success) {
        throw new Error("message" in payload ? payload.message : "Update failed");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="space-y-7">
      <PageTitle title={title} note={description} />

      <div className="grid gap-4 sm:max-w-4xl sm:grid-cols-3">
        <Label text="Search">
          <input
            type="search"
            className={control}
            placeholder="Name or email"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
          />
        </Label>
        {!fixedRoles ? (
          <Label text="Role">
          <select
            className={control}
            value={role}
            onChange={(e) => {
              setPage(1);
              setRole(e.target.value);
            }}
          >
            <option value="">All</option>
            {USER_ROLES.map((s) => (
              <option key={s} value={s}>
                {roleName(s)}
              </option>
            ))}
          </select>
          </Label>
        ) : null}
        <Label text="Account">
          <select
            className={control}
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">All</option>
            {USER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {words(s)}
              </option>
            ))}
          </select>
        </Label>
      </div>

      <ErrorNote>{error}</ErrorNote>

      <DataTable head={["Name", "Role", "Account", "Badge", "Change account"]} loading={loading} count={rows.length} empty="Nobody matches.">
        {rows.map((u) => (
          <tr key={u.id}>
            <td>
              <p className="font-bold">{u.name}</p>
              <p className="text-muted">{u.email}</p>
            </td>
            <td>{roleName(u.role)}</td>
            <td className={u.status === "SUSPENDED" ? "font-bold text-danger" : ""}>{words(u.status)}</td>
            <td>
              {u.officerBadge ? (
                <>
                  {u.officerBadge}
                  {u.officerDepartment ? <p className="text-sm text-muted">{u.officerDepartment}</p> : null}
                </>
              ) : (
                "None"
              )}
            </td>
            <td>
              {u.role !== "SYSTEM_ADMIN" && u.id !== me?.id ? (
                <div className="flex gap-1">
                  {u.status !== "ACTIVE" ? (
                    <Btn disabled={actionId === u.id} onClick={() => patchStatus(u.id, "ACTIVE")}>
                      Activate
                    </Btn>
                  ) : null}
                  {u.status !== "SUSPENDED" ? (
                    <Btn tone="danger" disabled={actionId === u.id} onClick={() => patchStatus(u.id, "SUSPENDED")}>
                      Suspend
                    </Btn>
                  ) : null}
                  {u.status !== "DEACTIVATED" ? (
                    <Btn tone="quiet" disabled={actionId === u.id} onClick={() => patchStatus(u.id, "DEACTIVATED")}>
                      Deactivate
                    </Btn>
                  ) : null}
                </div>
              ) : (
                <span className="text-muted">Cannot be changed here</span>
              )}
            </td>
          </tr>
        ))}
      </DataTable>

      <Pager page={page} totalPages={totalPages} total={total} loading={loading} onPage={setPage} />
    </div>
  );
}
