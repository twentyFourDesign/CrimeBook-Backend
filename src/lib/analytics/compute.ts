import { CrimeCategory, ReportStatus } from "@prisma/client";
import { prisma } from "@/src/lib/prisma";

const PERIOD_HOURS = 168;
const GRID = 2;
const LAGOS_OFFSET_MS = 60 * 60 * 1000;

export async function runAnalyticsComputation(): Promise<{
  hotspots: number;
  patterns: number;
  reportsInWindow: number;
}> {
  const now = new Date();
  const periodStart = new Date(now.getTime() - PERIOD_HOURS * 60 * 60 * 1000);

  await prisma.crimeHotspot.deleteMany({});
  await prisma.crimePattern.deleteMany({});
  await prisma.operationalMetric.deleteMany({});

  const reports = await prisma.incidentReport.findMany({
    where: {
      deletedAt: null,
      createdAt: { gte: periodStart },
      // Skip rejected reports and reports with no real location (placeholder pin).
      status: { notIn: [ReportStatus.REJECTED] },
      locationPrecision: { not: "none" },
    },
    select: {
      latitude: true,
      longitude: true,
      crimeCategory: true,
      incidentTime: true,
    },
  });

  const hotspotBuckets = new Map<
    string,
    { lat: number; lng: number; category: CrimeCategory | null; count: number; totalWeight: number }
  >();

  const CATEGORY_WEIGHTS: Record<CrimeCategory, number> = {
    [CrimeCategory.HOMICIDE]: 30,
    [CrimeCategory.KIDNAPPING]: 25,
    [CrimeCategory.ASSAULT]: 20,
    [CrimeCategory.ROBBERY]: 20,
    [CrimeCategory.DOMESTIC_VIOLENCE]: 18,
    [CrimeCategory.ARSON]: 18,
    [CrimeCategory.WEAPON_VIOLATION]: 15,
    [CrimeCategory.DRUG_ACTIVITY]: 12,
    [CrimeCategory.BURGLARY]: 12,
    [CrimeCategory.STALKING]: 12,
    [CrimeCategory.FRAUD]: 10,
    [CrimeCategory.VEHICLE_CRIME]: 10,
    [CrimeCategory.HARASSMENT]: 10,
    [CrimeCategory.MISSING_PERSON]: 8,
    [CrimeCategory.THEFT]: 8,
    [CrimeCategory.CYBERCRIME]: 8,
    [CrimeCategory.SUSPICIOUS_ACTIVITY]: 5,
    [CrimeCategory.VANDALISM]: 5,
    [CrimeCategory.DISTURBANCE]: 4,
    [CrimeCategory.TRAFFIC_CRIME]: 3,
    [CrimeCategory.OTHER]: 2,
  };

  const patternBuckets = new Map<
    string,
    {
      category: CrimeCategory;
      day: number;
      hour: number;
      count: number;
      sumLat: number;
      sumLng: number;
    }
  >();

  for (const r of reports) {
    const lat = Math.round(r.latitude * 10 ** GRID) / 10 ** GRID;
    const lng = Math.round(r.longitude * 10 ** GRID) / 10 ** GRID;
    const hk = `${lat}_${lng}_${r.crimeCategory}`;
    const weight = CATEGORY_WEIGHTS[r.crimeCategory] || 5;

    const prev = hotspotBuckets.get(hk);
    if (prev) {
      prev.count += 1;
      prev.totalWeight += weight;
    } else {
      hotspotBuckets.set(hk, {
        lat,
        lng,
        category: r.crimeCategory,
        count: 1,
        totalWeight: weight,
      });
    }

    // Nigeria (Africa/Lagos) is UTC+1 all year, with no daylight saving.
    const t = new Date(new Date(r.incidentTime).getTime() + LAGOS_OFFSET_MS);
    const day = t.getUTCDay();
    const hour = t.getUTCHours();
    const pk = `${r.crimeCategory}_${day}_${hour}`;
    const pp = patternBuckets.get(pk);
    if (pp) {
      pp.count += 1;
      pp.sumLat += r.latitude;
      pp.sumLng += r.longitude;
    } else {
      patternBuckets.set(pk, {
        category: r.crimeCategory,
        day,
        hour,
        count: 1,
        sumLat: r.latitude,
        sumLng: r.longitude,
      });
    }
  }

  for (const [, v] of hotspotBuckets) {
    // Risk score is a function of weight and density, capped at 100
    const risk = Math.min(100, v.totalWeight + (v.count - 1) * 5);
    await prisma.crimeHotspot.create({
      data: {
        latitude: v.lat,
        longitude: v.lng,
        radiusMeters: 500,
        crimeCategory: v.category,
        incidentCount: v.count,
        riskScore: risk,
        trendDirection: "stable",
        computedAt: now,
        periodHours: PERIOD_HOURS,
      },
    });
  }

  for (const [, v] of patternBuckets) {
    await prisma.crimePattern.create({
      data: {
        crimeCategory: v.category,
        dayOfWeek: v.day,
        hourOfDay: v.hour,
        avgIncidentCount: v.count,
        latitude: v.sumLat / v.count,
        longitude: v.sumLng / v.count,
        radiusKm: 5,
        computedAt: now,
      },
    });
  }

  const submitted = await prisma.incidentReport.count({
    where: { deletedAt: null, createdAt: { gte: periodStart } },
  });

  await prisma.operationalMetric.create({
    data: {
      metricName: "reports_submitted_window",
      metricValue: submitted,
      dimension: `last_${PERIOD_HOURS}h`,
      periodStart,
      periodEnd: now,
      computedAt: now,
    },
  });

  const histories = await prisma.reportStatusHistory.findMany({
    where: { createdAt: { gte: periodStart }, toStatus: ReportStatus.UNDER_INVESTIGATION },
    select: { reportId: true, createdAt: true },
  });

  let totalHours = 0;
  let n = 0;
  for (const h of histories) {
    const first = await prisma.incidentReport.findUnique({
      where: { id: h.reportId },
      select: { createdAt: true },
    });
    if (!first) continue;
    const diffMs = h.createdAt.getTime() - first.createdAt.getTime();
    if (diffMs >= 0) {
      totalHours += diffMs / (1000 * 60 * 60);
      n += 1;
    }
  }

  if (n > 0) {
    await prisma.operationalMetric.create({
      data: {
        metricName: "avg_hours_submit_to_investigation",
        metricValue: totalHours / n,
        dimension: null,
        periodStart,
        periodEnd: now,
        computedAt: now,
      },
    });
  }

  return {
    hotspots: hotspotBuckets.size,
    patterns: patternBuckets.size,
    reportsInWindow: submitted,
  };
}
