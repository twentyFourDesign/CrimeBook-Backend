import type { ButtonHTMLAttributes, ReactNode } from "react";

export const control =
  "block min-h-11 w-full border-0 border-b-2 border-rule-strong bg-pale px-3 py-2 text-base font-normal text-ink placeholder:text-muted disabled:opacity-60";
export const textLink = "font-semibold text-brand underline underline-offset-4 hover:text-ink";

const TONES = {
  fill: "bg-ink text-white hover:bg-brand",
  quiet: "bg-pale text-ink hover:bg-sky",
  danger: "bg-pale text-danger hover:bg-danger hover:text-white",
};

export function Btn({
  tone = "fill",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONES }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 px-4 text-base font-bold disabled:opacity-50 ${TONES[tone]} ${className}`}
      {...props}
    />
  );
}

export function PageTitle({ title, note, action }: { title: string; note?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-bold tracking-tight text-4xl leading-tight">{title}</h1>
        {note ? <p className="mt-1 max-w-3xl text-base text-muted">{note}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Section({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 border-t border-rule pt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold tracking-tight text-2xl leading-snug">{title}</h2>
          {note ? <p className="mt-1 max-w-3xl text-base text-muted">{note}</p> : null}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Label({ text, className = "", children }: { text: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block text-base font-semibold ${className}`}>
      <span className="mb-1 block">{text}</span>
      {children}
    </label>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="border-l-4 border-danger bg-pale px-4 py-3 text-base font-semibold text-danger">
      {children}
    </p>
  ) : null;
}

/** Headline numbers on one ruled strip. */
export function Figures({ items }: { items: { label: string; value: string | number; note?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 border-t border-rule lg:grid-cols-4">
      {items.map((f) => (
        <div key={f.label} className="flex flex-col border-b border-rule py-4">
          <dt className="order-2 text-base font-semibold">{f.label}</dt>
          <dd className="order-1 font-bold tracking-tight text-4xl leading-tight">
            {typeof f.value === "number" ? f.value.toLocaleString() : f.value}
          </dd>
          {f.note ? <dd className="order-3 text-sm text-muted">{f.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/** Label on the left, value on the right, one rule per line. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl>
      {items
        .filter(([, value]) => value !== null && value !== undefined && value !== "")
        .map(([label, value]) => (
          <div key={label} className="flex gap-4 border-b border-rule py-2.5 text-base">
            <dt className="w-2/5 max-w-52 shrink-0 text-muted">{label}</dt>
            <dd className="min-w-0 break-words font-semibold">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

export function DataTable({
  head,
  loading,
  empty,
  count,
  children,
}: {
  head: string[];
  loading: boolean;
  empty: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[820px] text-left text-base [&_td]:border-b [&_td]:border-rule [&_td]:py-3 [&_td]:pr-6 [&_td]:align-top [&_th]:border-b-2 [&_th]:border-ink [&_th]:py-2 [&_th]:pr-6 [&_th]:font-bold">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading || count === 0 ? (
            <tr>
              <td colSpan={head.length} className="text-muted">
                {loading ? "Loading…" : empty}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({
  page,
  totalPages,
  total,
  loading,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  loading: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-base text-muted">
      <span>
        Page {page} of {Math.max(1, totalPages)}, {total.toLocaleString()} in all
      </span>
      <div className="flex gap-1">
        <Btn tone="quiet" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)}>
          Previous
        </Btn>
        <Btn tone="quiet" disabled={page >= totalPages || loading} onClick={() => onPage(page + 1)}>
          Next
        </Btn>
      </div>
    </div>
  );
}

/** Square blocks for choosing one of a few views. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((o) => (
        <Btn key={o.value} tone={o.value === value ? "fill" : "quiet"} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </Btn>
      ))}
    </div>
  );
}
