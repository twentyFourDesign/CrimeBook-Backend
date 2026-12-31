/** "DOMESTIC_VIOLENCE" to "Domestic violence" */
export function words(value: string | null | undefined) {
  if (!value) return "";
  const s = value.replace(/_/g, " ").trim().toLowerCase();
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/\bid\b/i, "ID");
}

/** The app uses the same wording. */
const REPORT_STATUS: Record<string, string> = {
  SUBMITTED: "New",
  COMMUNITY_CONFIRMED: "Confirmed by neighbours",
  POLICE_VERIFIED: "Verified by police",
  UNDER_INVESTIGATION: "Being investigated",
  POLICE_RESOLVED: "Resolved by police",
};

export function reportStatus(status: string) {
  return REPORT_STATUS[status] ?? words(status);
}

const ROLES: Record<string, string> = {
  VERIFIED_COMMUNITY_MEMBER: "Verified citizen",
  SYSTEM_ADMIN: "Administrator",
};

export function roleName(role: string) {
  return ROLES[role] ?? words(role);
}

/** "31 Dec 2026, 14:05" */
export function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** "31 Dec 2026" */
export function day(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
