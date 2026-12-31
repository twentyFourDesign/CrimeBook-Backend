"use client";

import { useCallback, useEffect, useState } from "react";
import { Btn, control, ErrorNote, Facts, Label } from "../../_components/ui";
import { when, words } from "../../_lib/format";
import { useAdminSession } from "../../_lib/admin-session";

type PoliceApplicationItem = {
  id: string;
  userId: string;
  badgeNumber: string;
  rank: string;
  department: string;
  precinct: string;
  unitCode: string | null;
  idDocumentUrl: string | null;
  verificationStatus: string;
  reviewNotes: string | null;
  submittedAt: string;
  user: { id: string; email: string; name: string; role: string };
};

type ApiOk<T> = { success: true; message: string; data: T };
type ApiErr = { success: false; message: string };

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export default function AdminPoliceVerificationsPage() {
  const { accessToken, authHeaders } = useAdminSession();
  const [statusFilter, setStatusFilter] = useState<(typeof STATUSES)[number]>("PENDING");
  const [items, setItems] = useState<PoliceApplicationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [policeNoteById, setPoliceNoteById] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/police-applications?status=${statusFilter}`, {
        headers: authHeaders(),
      });
      const payload = await parseJson<ApiOk<{ items: PoliceApplicationItem[] }> | ApiErr>(res);
      if (!res.ok || !payload.success) {
        throw new Error("message" in payload ? payload.message : "Failed to load");
      }
      setItems(payload.data.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [accessToken, authHeaders, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const patchPoliceApplication = async (id: string, action: "approve" | "reject") => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const notes = policeNoteById[id]?.trim();
      const res = await fetch(`/api/admin/police-applications/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(),
        },
        body: JSON.stringify({
          action,
          reviewNotes: notes || undefined,
        }),
      });
      const payload = await parseJson<ApiOk<unknown> | ApiErr>(res);
      if (!res.ok || !payload.success) {
        throw new Error("message" in payload ? payload.message : "Update failed");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <Label text="Show" className="sm:max-w-xs">
        <select
          className={control}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as (typeof STATUSES)[number])}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === "PENDING" ? "Waiting" : words(s)}
            </option>
          ))}
        </select>
      </Label>

      <ErrorNote>{error}</ErrorNote>

      {items.length === 0 ? (
        <p className="border-t border-rule pt-5 text-base text-muted">{loading ? "Loading…" : "Nobody here."}</p>
      ) : (
        <ul>
          {items.map((p) => (
            <li key={p.id} className="grid gap-x-10 gap-y-4 border-t border-rule py-6 lg:grid-cols-2">
              <div>
                <h2 className="font-bold tracking-tight text-2xl">{p.user.name}</h2>
                <p className="mb-3 break-all text-base text-muted">{p.user.email}</p>
                <Facts
                  items={[
                    ["Badge", p.badgeNumber],
                    ["Rank", p.rank],
                    ["Department", p.department],
                    ["Station", p.precinct],
                    ["Unit", p.unitCode],
                    ["Sent", when(p.submittedAt)],
                    ["Review note", p.reviewNotes ? <span className="whitespace-pre-wrap">{p.reviewNotes}</span> : null],
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1">
                {p.idDocumentUrl ? (
                <a
                  href={p.idDocumentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-14 items-center justify-between bg-pale px-4 text-base font-bold hover:bg-sky"
                >
                  Open the document
                  <span aria-hidden="true">→</span>
                </a>
                ) : (
                  <p className="text-base text-muted">No document was sent.</p>
                )}
                {statusFilter === "PENDING" ? (
                  <>
                    <Label text="Note (optional)" className="mt-3">
                      <textarea
                        className={control}
                        rows={2}
                        value={policeNoteById[p.id] ?? ""}
                        onChange={(e) => setPoliceNoteById((m) => ({ ...m, [p.id]: e.target.value }))}
                      />
                    </Label>
                    <div className="grid grid-cols-2 gap-1">
                      <Btn disabled={loading} onClick={() => patchPoliceApplication(p.id, "approve")}>
                        Approve
                      </Btn>
                      <Btn tone="danger" disabled={loading} onClick={() => patchPoliceApplication(p.id, "reject")}>
                        Reject
                      </Btn>
                    </div>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
