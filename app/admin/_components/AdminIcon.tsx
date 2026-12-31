/** CrimeBook icons, copied from scripts/icons/icons.mjs in the CrimeBook-Frontend repository. */
const ICONS = {
  home: { path: "M4.4 10.2L11 4.3A1.5 1.5 0 0 1 13 4.3L19.6 10.2A2 2 0 0 1 20.3 11.7V18.4A2.2 2.2 0 0 1 18.1 20.6H5.9A2.2 2.2 0 0 1 3.7 18.4V11.7A2 2 0 0 1 4.4 10.2Z", dots: [[12,13.6,2.5]] },
  users: { path: "M5.4 7.8A3.6 3.6 0 1 0 12.6 7.8A3.6 3.6 0 1 0 5.4 7.8ZM2.6 19.6A6.4 6.4 0 0 1 15.4 19.6ZM15.6 4.4A3.6 3.6 0 0 1 15.6 11.2M18 14.4A6.4 6.4 0 0 1 21.4 19.6", dots: [] },
  shield: { path: "M12 2.8C10.6 4.5 8.2 5.4 5.6 5.4C4.4 7.2 3.8 9.3 3.8 11.6C3.8 14.2 4.2 16 5.4 17.4C7 19.2 9.6 19.9 12 21.3C14.4 19.9 17 19.2 18.6 17.4C19.8 16 20.2 14.2 20.2 11.6C20.2 9.3 19.6 7.2 18.4 5.4C15.8 5.4 13.4 4.5 12 2.8Z", dots: [[12,12,3]] },
  map: { path: "M5.4 9.44L3 10.4V21.2L9 18.8L15 21.2L21 18.8V8L18.7 8.92M12.00 15.40C9.72 12.89 7.50 10.23 7.5 6.9A4.5 4.5 0 0 1 16.5 6.9C16.50 10.23 14.28 12.89 12.00 15.40Z", dots: [[12,6.9,1.75]] },
  file: { path: "M7 2.8H13.6L19.2 8.4V19A2.2 2.2 0 0 1 17 21.2H7A2.2 2.2 0 0 1 4.8 19V5A2.2 2.2 0 0 1 7 2.8ZM13.6 3.2V8.4H18.8M12 11.4V14.2", dots: [[12,17.5,1.2]] },
  cases: { path: "M4.8 4.8H9L11.4 7.2H19.2A2 2 0 0 1 21.2 9.2V17.4A2 2 0 0 1 19.2 19.4H4.8A2 2 0 0 1 2.8 17.4V6.8A2 2 0 0 1 4.8 4.8Z", dots: [], fill: "M12.00 9.52C11.44 10.20 10.48 10.56 9.44 10.56C8.96 11.28 8.72 12.12 8.72 13.04C8.72 14.08 8.88 14.80 9.36 15.36C10.00 16.08 11.04 16.36 12.00 16.92C12.96 16.36 14.00 16.08 14.64 15.36C15.12 14.80 15.28 14.08 15.28 13.04C15.28 12.12 15.04 11.28 14.56 10.56C13.52 10.56 12.56 10.20 12.00 9.52Z" },
  check: { path: "M12 2.8C10.6 4.5 8.2 5.4 5.6 5.4C4.4 7.2 3.8 9.3 3.8 11.6C3.8 14.2 4.2 16 5.4 17.4C7 19.2 9.6 19.9 12 21.3C14.4 19.9 17 19.2 18.6 17.4C19.8 16 20.2 14.2 20.2 11.6C20.2 9.3 19.6 7.2 18.4 5.4C15.8 5.4 13.4 4.5 12 2.8ZM8.3 12L11 14.7L15.9 9.4", dots: [] },
  chart: { path: "M5 20V13M12 20V8.5M19 20V11.5", dots: [[12,4.6,1.7]] },
  research: { path: "M12 3L20.6 7.6V9.4H3.4V7.6ZM5.8 12.4V17M10 12.4V17M14 12.4V17M18.2 12.4V17M3.4 20.2H20.6", dots: [] },
  refresh: { path: "M19.8 12A7.8 7.8 0 1 1 17.4 6.4L20 9M20.2 4V9H15.2", dots: [] },
  category: { path: "M3.4 5.4A2 2 0 0 1 5.4 3.4H11.2A2 2 0 0 1 12.6 4L20 11.4A2 2 0 0 1 20 14.2L14.2 20A2 2 0 0 1 11.4 20L4 12.6A2 2 0 0 1 3.4 11.2Z", dots: [[8.2,8.2,1.5]] },
  status: { path: "M3 12A9 9 0 1 0 21 12A9 9 0 1 0 3 12ZM7.8 12.4L10.8 15.4L16.3 9.2", dots: [] },
  close: { path: "M6 6L18 18M18 6L6 18", dots: [] },
  menu: { path: "M4 6.5H20M4 12H20M4 17.5H20", dots: [] },
} satisfies Record<string, { path: string; dots: number[][]; fill?: string }>;

export type AdminIconName = keyof typeof ICONS;

export function AdminIcon({
  name,
  className,
  strokeWidth = 1.9,
}: {
  name: AdminIconName;
  className?: string;
  strokeWidth?: number;
}) {
  const { path, dots, fill }: { path: string; dots: number[][]; fill?: string } = ICONS[name];
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
      {fill && <path d={fill} fill="currentColor" stroke="none" />}
      {dots.map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />
      ))}
    </svg>
  );
}
