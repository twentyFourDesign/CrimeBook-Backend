import type { CrimeCategory } from "@prisma/client";

/**
 * Every crime type the app's report form offers, and the category it is saved as.
 * The keys must match the ids in the app's app/(citizen)/report-step1.tsx.
 */
export const CRIME_TYPES = {
  homicide: "HOMICIDE",
  assault: "ASSAULT",
  robbery: "ROBBERY",
  burglary: "BURGLARY",
  theft: "THEFT",
  vehicle: "VEHICLE_CRIME",
  arson: "ARSON",
  vandalism: "VANDALISM",
  drugs: "DRUG_ACTIVITY",
  fraud: "FRAUD",
  cyber: "CYBERCRIME",
  kidnapping: "KIDNAPPING",
  missing: "MISSING_PERSON",
  domestic: "DOMESTIC_VIOLENCE",
  harassment: "HARASSMENT",
  stalking: "STALKING",
  traffic: "TRAFFIC_CRIME",
  disturbance: "DISTURBANCE",
  suspicious: "SUSPICIOUS_ACTIVITY",
  weapon: "WEAPON_VIOLATION",
  other: "OTHER",
} as const satisfies Record<string, CrimeCategory>;

export type CrimeSlug = keyof typeof CRIME_TYPES;

export const CRIME_SLUGS = Object.keys(CRIME_TYPES) as [CrimeSlug, ...CrimeSlug[]];

export const CRIME_CATEGORIES: readonly CrimeCategory[] = Object.values(CRIME_TYPES);
