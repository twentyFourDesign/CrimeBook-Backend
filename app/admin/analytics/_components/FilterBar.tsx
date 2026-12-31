"use client";

import { CRIME_CATEGORIES } from "@/src/lib/reports/crime-types";
import { Btn, Choice } from "../../_components/ui";
import { reportStatus, words } from "../../_lib/format";

const ALL_STATUSES = [
  "SUBMITTED", "COMMUNITY_CONFIRMED", "POLICE_VERIFIED",
  "UNDER_INVESTIGATION", "POLICE_RESOLVED", "RESOLVED", "REJECTED", "ARCHIVED",
];

export type TimeRange = "7d" | "30d" | "90d" | "1y" | "all";
export type Filters = {
  timeRange: TimeRange;
  categories: string[];
  statuses: string[];
};

const TIME_RANGES: { label: string; value: TimeRange }[] = [
  { label: "7 days", value: "7d" },
  { label: "30 days", value: "30d" },
  { label: "90 days", value: "90d" },
  { label: "1 year", value: "1y" },
  { label: "All time", value: "all" },
];

function Picker({
  title,
  options,
  chosen,
  name,
  onChange,
}: {
  title: string;
  options: readonly string[];
  chosen: string[];
  name: (value: string) => string;
  onChange: (next: string[]) => void;
}) {
  return (
    <details className="group relative" name="trend-filter">
      <summary
        className={`flex min-h-11 list-none items-center gap-3 px-4 text-base font-bold [&::-webkit-details-marker]:hidden ${
          chosen.length ? "bg-ink text-white" : "bg-pale hover:bg-sky"
        }`}
      >
        {title}
        {chosen.length ? `: ${chosen.length}` : ": all"}
        <span aria-hidden="true" className="text-sm group-open:rotate-180">▼</span>
      </summary>
      <div className="absolute left-0 top-full z-30 max-h-96 w-72 overflow-y-auto border-2 border-ink bg-white p-2">
        {options.map((o) => (
          <label key={o} className="flex min-h-11 cursor-pointer items-center gap-3 px-2 text-base hover:bg-pale">
            <input
              type="checkbox"
              className="h-5 w-5 accent-brand"
              checked={chosen.includes(o)}
              onChange={() => onChange(chosen.includes(o) ? chosen.filter((x) => x !== o) : [...chosen, o])}
            />
            {name(o)}
          </label>
        ))}
      </div>
    </details>
  );
}

export function FilterBar({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const changed = filters.categories.length > 0 || filters.statuses.length > 0 || filters.timeRange !== "all";

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <Choice
        label="Period"
        options={TIME_RANGES}
        value={filters.timeRange}
        onChange={(timeRange) => onChange({ ...filters, timeRange })}
      />
      <div className="flex flex-wrap gap-1">
        <Picker
          title="Crime types"
          options={CRIME_CATEGORIES}
          chosen={filters.categories}
          name={words}
          onChange={(categories) => onChange({ ...filters, categories })}
        />
        <Picker
          title="Stages"
          options={ALL_STATUSES}
          chosen={filters.statuses}
          name={reportStatus}
          onChange={(statuses) => onChange({ ...filters, statuses })}
        />
        {changed ? (
          <Btn tone="quiet" onClick={() => onChange({ timeRange: "all", categories: [], statuses: [] })}>
            Clear
          </Btn>
        ) : null}
      </div>
    </div>
  );
}
