const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Logo blue, light to dark. The darkest square is the busiest hour. */
const STEPS = ["#e9f2f8", "#b9d5e8", "#7fb0d3", "#3f82b5", "#095497", "#05346c"];

export type PatternRow = {
  crimeCategory: string;
  dayOfWeek: number;
  hourOfDay: number;
  avgIncidentCount: number;
};

export function HeatGrid({ patterns }: { patterns: PatternRow[] }) {
  if (patterns.length === 0) {
    return <p className="text-base text-muted">No patterns yet. Choose Update hotspots and patterns to work them out.</p>;
  }

  const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const p of patterns) {
    if (p.dayOfWeek >= 0 && p.dayOfWeek < 7 && p.hourOfDay >= 0 && p.hourOfDay < 24) {
      grid[p.dayOfWeek][p.hourOfDay] += p.avgIncidentCount;
    }
  }
  const max = Math.max(...grid.flat());
  const colour = (v: number) => (v === 0 || max === 0 ? STEPS[0] : STEPS[Math.max(1, Math.ceil((v / max) * (STEPS.length - 1)))]);

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed border-separate border-spacing-0.5 text-sm">
        <thead>
          <tr>
            <td className="w-12" />
            {Array.from({ length: 24 }, (_, h) => (
              <th key={h} scope="col" className="pb-1 text-left font-normal text-muted">
                {h % 3 === 0 ? `${String(h).padStart(2, "0")}:00` : <span className="sr-only">{h}:00</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DAYS.map((d, di) => (
            <tr key={d}>
              <th scope="row" className="text-left font-semibold">{d}</th>
              {grid[di].map((v, h) => (
                <td
                  key={h}
                  className="h-8 hover:outline-2 hover:outline-teal"
                  style={{ backgroundColor: colour(v) }}
                  title={`${d} ${String(h).padStart(2, "0")}:00, ${v.toFixed(1)} incidents on average`}
                >
                  <span className="sr-only">{v.toFixed(1)}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex items-center gap-2 text-sm text-muted" aria-hidden="true">
        Fewest
        <span className="flex">
          {STEPS.map((c) => (
            <span key={c} className="h-4 w-8" style={{ backgroundColor: c }} />
          ))}
        </span>
        Most, {max.toFixed(1)} an hour
      </div>
    </div>
  );
}
