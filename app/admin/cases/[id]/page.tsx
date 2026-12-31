"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ErrorNote, Facts, PageTitle, Section, textLink } from "../../_components/ui";
import { reportStatus, roleName, when, words } from "../../_lib/format";
import { useAdminSession } from "../../_lib/admin-session";
import { ForensicDashboard, type ForensicAnalysis } from "../../_components/ForensicDashboard";

type CaseDetail = {
  id: string;
  caseNumber: string;
  status: string;
  priority: number;
  notes: string | null;
  closedAt: string | null;
  closureReason: string | null;
  createdAt: string;
  updatedAt: string;
  report: {
    id: string;
    crimeCategory: string;
    otherCrimeType: string | null;
    title: string | null;
    description: string;
    status: string;
    visibility: string;
    isAnonymous: boolean;
    latitude: number;
    longitude: number;
    locationAddress: string | null;
    locationLabel: string | null;
    locationPrecision: string;
    incidentTime: string;
    isHappeningNow: boolean;
    communityConfirmCount: number;
    isPoliceVerified: boolean;
    createdAt: string;
    reporter: {
      id: string;
      email: string;
      name: string;
      phone: string | null;
      role: string;
    } | null;
    media: {
      id: string;
      mediaType: string;
      fileUrl: string;
      thumbnailUrl: string | null;
      fileName: string;
      mimeType: string;
      createdAt: string;
    }[];
    messages: {
      id: string;
      body: string;
      createdAt: string;
      sender: { name: string; email: string; role: string };
    }[];
    authenticityAnalysis?: ForensicAnalysis | null;
  };
  evidence: {
    id: string;
    evidenceType: string;
    fileUrl: string;
    fileName: string;
    fileSizeBytes: number;
    description: string | null;
    capturedAt: string;
    createdAt: string;
    uploadedBy: { name: string; email: string; role: string; badgeNumber: string | null };
  }[];
  fieldNotes: {
    id: string;
    content: string;
    noteType: string;
    createdAt: string;
    officer: { name: string; email: string; badgeNumber: string | null };
  }[];
  suspects: {
    id: string;
    description: string;
    alias: string | null;
    isArrested: boolean;
    arrestedAt: string | null;
    photoUrl: string | null;
    idNumber: string | null;
    previousRecords: string | null;
    createdAt: string;
  }[];
  assignments: {
    id: string;
    isLead: boolean;
    assignedAt: string;
    officer: {
      name: string;
      email: string;
      badgeNumber: string | null;
      department: string | null;
      rank: string | null;
    };
  }[];
};

type ApiOk<T> = { success: true; message: string; data: T };
type ApiErr = { success: false; message: string };

function List({ empty, children }: { empty: string; children: ReactNode[] }) {
  return children.length ? (
    <ul className="space-y-4 text-base">{children}</ul>
  ) : (
    <p className="text-base text-muted">{empty}</p>
  );
}

function OpenFile({ href, name }: { href: string; name: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={textLink}>
      {name}
    </a>
  );
}

export default function AdminCaseDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === "string" ? params.id : params.id?.[0];
  const { accessToken, authHeaders } = useAdminSession();
  const [data, setData] = useState<CaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken || !id) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/cases/${id}`, { headers: authHeaders() });
      const payload = (await res.json()) as ApiOk<{ case: CaseDetail }> | ApiErr;
      if (!res.ok || !payload.success) {
        throw new Error("message" in payload ? payload.message : "Failed to load case");
      }
      setData(payload.data.case);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [accessToken, authHeaders, id]);

  useEffect(() => {
    load();
  }, [load]);

  const back = (
    <Link href="/admin/cases" className={textLink}>
      All cases
    </Link>
  );

  if (!id) return <p className="text-base text-muted">There is no case at this address.</p>;
  if (loading) return <p className="text-base text-muted">Loading…</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorNote>{error ?? "This case could not be opened."}</ErrorNote>
      </div>
    );
  }

  const rep = data.report;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${rep.latitude},${rep.longitude}`;

  return (
    <div className="space-y-9 pb-12">
      <div className="space-y-3">
        {back}
        <PageTitle title={`Case ${data.caseNumber}`} note={rep.title || rep.otherCrimeType || words(rep.crimeCategory)} />
      </div>

      <div className="grid gap-x-12 gap-y-9 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-9">
          <Section title="What was reported">
            <p className="mb-5 max-w-3xl whitespace-pre-wrap text-lg leading-relaxed">{rep.description}</p>
            <Facts
              items={[
                ["Crime type", rep.otherCrimeType || words(rep.crimeCategory)],
                ["When", `${when(rep.incidentTime)}${rep.isHappeningNow ? ", reported as happening now" : ""}`],
                [
                  "Where",
                  <span key="where">
                    {rep.locationLabel || rep.locationAddress || "No address given"}{" "}
                    <a href={mapsUrl} target="_blank" rel="noreferrer" className={textLink}>
                      Open in Maps
                    </a>
                  </span>,
                ],
                ["Position", `${rep.latitude.toFixed(5)}, ${rep.longitude.toFixed(5)} (${words(rep.locationPrecision).toLowerCase()})`],
                ["Report stage", reportStatus(rep.status)],
                ["Confirmed by", `${rep.communityConfirmCount} ${rep.communityConfirmCount === 1 ? "person" : "people"}`],
                ["Who can see it", words(rep.visibility)],
              ]}
            />
          </Section>

          {rep.authenticityAnalysis ? (
            <Section title="Is the report genuine?" note="An automatic check. Treat it as a hint, not proof.">
              <ForensicDashboard analysis={rep.authenticityAnalysis} />
            </Section>
          ) : null}

          <Section title="Files from the reporter">
            <List empty="No files were sent.">
              {rep.media.map((m) => (
                <li key={m.id}>
                  <OpenFile href={m.fileUrl} name={m.fileName} />
                  <p className="text-muted">
                    {words(m.mediaType)}, {when(m.createdAt)}
                  </p>
                </li>
              ))}
            </List>
          </Section>

          <Section title="Evidence from officers">
            <List empty="No evidence yet.">
              {data.evidence.map((e) => (
                <li key={e.id}>
                  <OpenFile href={e.fileUrl} name={e.fileName} />
                  {e.description ? <p>{e.description}</p> : null}
                  <p className="text-muted">
                    {words(e.evidenceType)}, {e.uploadedBy.name}
                    {e.uploadedBy.badgeNumber ? ` (${e.uploadedBy.badgeNumber})` : ""}, {when(e.capturedAt)}
                  </p>
                </li>
              ))}
            </List>
          </Section>

          <Section title="Officers' notes">
            <List empty="No notes yet.">
              {data.fieldNotes.map((n) => (
                <li key={n.id} className="border-l-4 border-brand pl-4">
                  <p className="whitespace-pre-wrap">{n.content}</p>
                  <p className="text-muted">
                    {words(n.noteType)}, {n.officer.name}
                    {n.officer.badgeNumber ? ` (${n.officer.badgeNumber})` : ""}, {when(n.createdAt)}
                  </p>
                </li>
              ))}
            </List>
          </Section>

          <Section title="Messages between reporter and officers">
            <List empty="No messages.">
              {rep.messages.map((m) => (
                <li key={m.id}>
                  <p className="font-bold">
                    {m.sender.name}, {roleName(m.sender.role).toLowerCase()}
                  </p>
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  <p className="text-muted">{when(m.createdAt)}</p>
                </li>
              ))}
            </List>
          </Section>
        </div>

        <div className="min-w-0 space-y-9">
          <Section title="Case">
            <Facts
              items={[
                ["Stage", words(data.status)],
                ["Priority", data.priority],
                ["Opened", when(data.createdAt)],
                ["Last change", when(data.updatedAt)],
                ["Closed", data.closedAt ? when(data.closedAt) : null],
                ["Why", data.closureReason],
                ["Report", `${rep.id.slice(0, 8)}…`],
              ]}
            />
            {data.notes ? <p className="mt-4 whitespace-pre-wrap text-base">{data.notes}</p> : null}
          </Section>

          <Section title="Officers">
            <List empty="Nobody is assigned.">
              {data.assignments.map((a) => (
                <li key={a.id}>
                  <p className="font-bold">
                    {a.officer.name}
                    {a.isLead ? ", lead" : ""}
                  </p>
                  <p>{[a.officer.rank, a.officer.department, a.officer.badgeNumber].filter(Boolean).join(", ")}</p>
                  <p className="break-all text-muted">{a.officer.email}</p>
                  <p className="text-muted">Since {when(a.assignedAt)}</p>
                </li>
              ))}
            </List>
          </Section>

          <Section title="Reporter">
            {rep.isAnonymous || !rep.reporter ? (
              <p className="text-base text-muted">The reporter left their name out.</p>
            ) : (
              <Facts
                items={[
                  ["Name", rep.reporter.name],
                  ["Email", rep.reporter.email],
                  ["Phone", rep.reporter.phone],
                  ["Role", roleName(rep.reporter.role)],
                ]}
              />
            )}
          </Section>

          <Section title="Suspects">
            <List empty="No suspects recorded.">
              {data.suspects.map((s) => (
                <li key={s.id}>
                  <p className="whitespace-pre-wrap">{s.description}</p>
                  {s.alias ? <p className="text-muted">Also known as {s.alias}</p> : null}
                  {s.isArrested ? <p className="font-bold">Arrested{s.arrestedAt ? `, ${when(s.arrestedAt)}` : ""}</p> : null}
                </li>
              ))}
            </List>
          </Section>
        </div>
      </div>
    </div>
  );
}
