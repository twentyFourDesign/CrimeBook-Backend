import { words } from "../../_lib/format";

export type BarItem = { label: string; value: number };

/** One measure, one colour. Every bar carries its own label and number. */
export function BarChart({ items, sort = true }: { items: BarItem[]; sort?: boolean }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  const rows = sort ? [...items].sort((a, b) => b.value - a.value) : items;

  if (items.length === 0) return <p className="text-base text-muted">Nothing to show yet.</p>;

  return (
    <ul className="space-y-1.5">
      {rows.map((item) => (
        <li key={item.label} className="grid grid-cols-[9rem_1fr_3.5rem] items-center gap-3 text-base sm:grid-cols-[12rem_1fr_3.5rem]">
          <span>{/^[A-Z_]+$/.test(item.label) ? words(item.label) : item.label}</span>
          <span className="h-5 bg-pale" aria-hidden="true">
            <span className="block h-full bg-brand" style={{ width: `${(item.value / max) * 100}%` }} />
          </span>
          <span className="text-right font-bold tabular-nums">{item.value.toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}
