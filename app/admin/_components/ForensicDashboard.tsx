import { words } from "../_lib/format";

export interface ForensicSignal {
  label: string;
  score: number;
  detail: string;
}

export interface ForensicAnalysis {
  finalScore: number;
  grade: string;
  gradeColor: string;
  signals: Record<string, ForensicSignal>;
  allFlags: string[];
  reportHash: string;
}

export function ForensicDashboard({ analysis }: { analysis: ForensicAnalysis }) {
  return (
    <div className="space-y-6">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-bold tracking-tight text-5xl">{analysis.finalScore}</span>
        <span className="text-base">out of 100, {words(analysis.grade).toLowerCase()}</span>
      </p>

      <ul className="grid gap-x-10 sm:grid-cols-2">
        {Object.values(analysis.signals).map((sig) => (
          <li key={sig.label} className="border-t border-rule py-3 text-base">
            <div className="flex justify-between gap-4 font-bold">
              <span>{sig.label}</span>
              <span className="tabular-nums">{sig.score}</span>
            </div>
            <div className="my-2 h-1.5 bg-pale" aria-hidden="true">
              <div className="h-full bg-brand" style={{ width: `${sig.score}%` }} />
            </div>
            <p className="text-muted">{sig.detail}</p>
          </li>
        ))}
      </ul>

      {analysis.allFlags.length ? (
        <div>
          <h3 className="text-base font-bold">What the check noticed</h3>
          <ul className="mt-1 list-disc pl-5 text-base">
            {analysis.allFlags.map((flag) => (
              <li key={flag}>{words(flag)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="break-all text-sm text-muted">Report fingerprint: {analysis.reportHash}</p>
    </div>
  );
}
