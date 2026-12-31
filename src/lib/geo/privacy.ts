import { CrimeCategory, UserRole } from "@prisma/client";

/**
 * Location privacy for reports shown to other citizens.
 *
 * Police and admins see stored coordinates. Everyone else sees coordinates
 * snapped to a grid: about 110 m for most crimes and about 1.1 km for crimes
 * where an exact pin could expose a victim's home (domestic violence,
 * kidnapping, missing persons, stalking, harassment). For those, the free-text address is hidden too.
 */

const SENSITIVE_CATEGORIES = new Set<CrimeCategory>([
  CrimeCategory.DOMESTIC_VIOLENCE,
  CrimeCategory.KIDNAPPING,
  CrimeCategory.MISSING_PERSON,
  CrimeCategory.STALKING,
  CrimeCategory.HARASSMENT,
]);

export const PRIVILEGED_ROLES = new Set<UserRole>([
  UserRole.POLICE_OFFICER,
  UserRole.POLICE_COMMAND,
  UserRole.SYSTEM_ADMIN,
]);

/** Stored when the reporter gave no coordinates; such reports are kept off maps and analytics. */
export const NO_LOCATION_PRECISION = "none";

export function canSeeExactLocation(role: UserRole) {
  return PRIVILEGED_ROLES.has(role);
}

export function isSensitiveCategory(category: CrimeCategory) {
  return SENSITIVE_CATEGORIES.has(category);
}

function snap(value: number, decimals: number) {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Rounds to 3 decimals (~110 m). Used when the reporter chose "approximate". */
export function approximate(lat: number, lng: number) {
  return { latitude: snap(lat, 3), longitude: snap(lng, 3) };
}

/** Coordinates and address as a non-privileged viewer may see them. */
export function publicLocation(report: {
  latitude: number;
  longitude: number;
  crimeCategory: CrimeCategory;
  locationAddress?: string | null;
  locationLabel?: string | null;
}) {
  const sensitive = isSensitiveCategory(report.crimeCategory);
  const decimals = sensitive ? 2 : 3;
  return {
    latitude: snap(report.latitude, decimals),
    longitude: snap(report.longitude, decimals),
    locationAddress: sensitive ? null : report.locationAddress ?? null,
    locationLabel: sensitive ? null : report.locationLabel ?? null,
  };
}
