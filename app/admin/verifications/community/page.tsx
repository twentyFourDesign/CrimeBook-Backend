"use client";

import { useCallback, useEffect, useState } from "react";
import { Btn, control, ErrorNote, Facts, Label } from "../../_components/ui";
import { when, words } from "../../_lib/format";
import { useAdminSession } from "../../_lib/admin-session";

type VerificationItem = {
  id: string;
  userId: string;
  verificationStatus: string;
  idDocumentType: string;
  idDocumentUrl: string;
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

export default function AdminCommunityVerificationsPage() {
  const { accessToken, authHeaders } = useAdminSession();
  const [statusFilter, setStatusFilter] = useState<(typeof STATUSES)[number]>("PENDING");
  const [items, setItems] = useState<VerificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteById, setNoteById] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/community-verifications?status=${statusFilter}`, {
        headers: authHeaders(),
      });
      const payload = await parseJson<ApiOk<{ items: VerificationItem[] }> | ApiErr>(res);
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

  const patchVerification = async (id: string, action: "approve" | "reject") => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const notes = noteById[id]?.trim();
      const res = await fetch(`/api/admin/community-verifications/${id}`, {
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
          {items.map((v) => (
            <li key={v.id} className="grid gap-x-10 gap-y-4 border-t border-rule py-6 lg:grid-cols-2">
              <div>
                <h2 className="font-bold tracking-tight text-2xl">{v.user.name}</h2>
                <p className="mb-3 break-all text-base text-muted">{v.user.email}</p>
                <Facts
                  items={[
                    ["Document", words(v.idDocumentType)],
                    ["Sent", when(v.submittedAt)],
                    ["Review note", v.reviewNotes ? <span className="whitespace-pre-wrap">{v.reviewNotes}</span> : null],
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1">
                <a
                  href={v.idDocumentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-14 items-center justify-between bg-pale px-4 text-base font-bold hover:bg-sky"
                >
                  Open the document
                  <span aria-hidden="true">→</span>
                </a>
                {statusFilter === "PENDING" ? (
                  <>
                    <Label text="Note (optional)" className="mt-3">
                      <textarea
                        className={control}
                        rows={2}
                        value={noteById[v.id] ?? ""}
                        onChange={(e) => setNoteById((m) => ({ ...m, [v.id]: e.target.value }))}
                      />
                    </Label>
                    <div className="grid grid-cols-2 gap-1">
                      <Btn disabled={loading} onClick={() => patchVerification(v.id, "approve")}>
                        Approve
                      </Btn>
                      <Btn tone="danger" disabled={loading} onClick={() => patchVerification(v.id, "reject")}>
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
