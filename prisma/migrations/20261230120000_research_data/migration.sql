-- CreateEnum
CREATE TYPE "ArchiveDatePrecision" AS ENUM ('DAY', 'RANGE', 'MONTH');

-- CreateEnum
CREATE TYPE "ArchiveEventType" AS ENUM ('ARMED_ATTACK', 'BOMBING', 'ABDUCTION', 'PRISON_ATTACK', 'COMMUNAL_CLASH', 'OTHER');

-- CreateEnum
CREATE TYPE "ArchiveTargetType" AS ENUM ('CIVILIANS', 'SECURITY_FORCES', 'SCHOOL', 'PLACE_OF_WORSHIP', 'MARKET_OR_TRANSPORT', 'PRISON', 'OTHER');

-- CreateEnum
CREATE TYPE "ArchivePerpetrator" AS ENUM ('JAS', 'ISWAP', 'BOKO_HARAM_UNSPECIFIED', 'BANDITS', 'OTHER_ARMED_GROUP', 'UNATTRIBUTED');

-- CreateEnum
CREATE TYPE "ArchiveAttributionBasis" AS ENUM ('CLAIMED', 'OFFICIAL', 'NGO', 'WITNESS', 'SUSPECTED', 'DISPUTED', 'NONE');

-- CreateEnum
CREATE TYPE "ArchiveLocationPrecision" AS ENUM ('PLACE', 'LGA', 'STATE');

-- CreateEnum
CREATE TYPE "ArchiveReviewStatus" AS ENUM ('UNREVIEWED', 'CONFIRMED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ArchiveSourceType" AS ENUM ('NEWS_REPORT', 'OFFICIAL_STATEMENT', 'NGO_REPORT');

-- CreateEnum
CREATE TYPE "PilotReportStatus" AS ENUM ('RECEIVED', 'VERIFIED', 'NOT_VERIFIED');

-- CreateEnum
CREATE TYPE "PilotReporterRole" AS ENUM ('SAW_IT', 'WAS_TOLD');

-- CreateEnum
CREATE TYPE "PilotCheckStep" AS ENUM ('COMPLETENESS', 'DUPLICATE', 'PARTNER_CONFIRMATION', 'MEDIA_MATCH');

-- CreateEnum
CREATE TYPE "PilotCheckOutcome" AS ENUM ('PASS', 'FAIL', 'UNCLEAR');

-- CreateTable
CREATE TABLE "archive_batches" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "key" TEXT NOT NULL,
    "compiled_on" DATE NOT NULL,
    "compiled_by" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "excludes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "archive_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "archive_incidents" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "key" TEXT NOT NULL,
    "batch_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "date_precision" "ArchiveDatePrecision" NOT NULL,
    "date_inferred" BOOLEAN NOT NULL,
    "state" TEXT NOT NULL,
    "lga" TEXT,
    "place" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "location_precision" "ArchiveLocationPrecision" NOT NULL,
    "event_type" "ArchiveEventType" NOT NULL,
    "target_type" "ArchiveTargetType" NOT NULL,
    "perpetrator" "ArchivePerpetrator" NOT NULL,
    "attribution_basis" "ArchiveAttributionBasis" NOT NULL,
    "deaths_min" INTEGER,
    "deaths_max" INTEGER,
    "injured_min" INTEGER,
    "injured_max" INTEGER,
    "abducted_min" INTEGER,
    "abducted_max" INTEGER,
    "summary" TEXT NOT NULL,
    "note" TEXT,
    "review_status" "ArchiveReviewStatus" NOT NULL DEFAULT 'UNREVIEWED',
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "archive_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "archive_sources" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "incident_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "title" TEXT,
    "source_type" "ArchiveSourceType" NOT NULL,
    "published_on" DATE,
    "accessed_on" DATE NOT NULL,

    CONSTRAINT "archive_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reference_events" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "dataset" TEXT NOT NULL,
    "dataset_version" TEXT NOT NULL,
    "dataset_event_id" TEXT NOT NULL,
    "licence" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "date_precision" INTEGER,
    "state" TEXT,
    "lga" TEXT,
    "place" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "where_precision" INTEGER,
    "side_a" TEXT,
    "side_b" TEXT,
    "deaths_low" INTEGER,
    "deaths_best" INTEGER,
    "deaths_high" INTEGER,

    CONSTRAINT "reference_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_pilots" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "lgas" TEXT[],
    "south" DOUBLE PRECISION NOT NULL,
    "west" DOUBLE PRECISION NOT NULL,
    "north" DOUBLE PRECISION NOT NULL,
    "east" DOUBLE PRECISION NOT NULL,
    "is_open" BOOLEAN NOT NULL DEFAULT false,
    "consent_version" TEXT NOT NULL,
    "consent_text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "research_pilots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pilot_reports" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "pilot_id" UUID NOT NULL,
    "receipt_hash" TEXT NOT NULL,
    "consent_version" TEXT NOT NULL,
    "received_on" DATE NOT NULL,
    "event_date" DATE NOT NULL,
    "event_type" "ArchiveEventType" NOT NULL,
    "target_type" "ArchiveTargetType" NOT NULL,
    "reporter_role" "PilotReporterRole" NOT NULL,
    "lga" TEXT NOT NULL,
    "cell_latitude" DOUBLE PRECISION,
    "cell_longitude" DOUBLE PRECISION,
    "status" "PilotReportStatus" NOT NULL DEFAULT 'RECEIVED',

    CONSTRAINT "pilot_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pilot_checks" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "report_id" UUID NOT NULL,
    "step" "PilotCheckStep" NOT NULL,
    "outcome" "PilotCheckOutcome" NOT NULL,
    "checked_on" DATE NOT NULL,
    "archive_key" TEXT,

    CONSTRAINT "pilot_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "archive_batches_key_key" ON "archive_batches"("key");

-- CreateIndex
CREATE UNIQUE INDEX "archive_incidents_key_key" ON "archive_incidents"("key");

-- CreateIndex
CREATE INDEX "archive_incidents_state_start_date_idx" ON "archive_incidents"("state", "start_date");

-- CreateIndex
CREATE INDEX "archive_incidents_start_date_idx" ON "archive_incidents"("start_date");

-- CreateIndex
CREATE UNIQUE INDEX "archive_sources_incident_id_url_key" ON "archive_sources"("incident_id", "url");

-- CreateIndex
CREATE INDEX "reference_events_state_start_date_idx" ON "reference_events"("state", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "reference_events_dataset_dataset_version_dataset_event_id_key" ON "reference_events"("dataset", "dataset_version", "dataset_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "research_pilots_slug_key" ON "research_pilots"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "pilot_reports_receipt_hash_key" ON "pilot_reports"("receipt_hash");

-- CreateIndex
CREATE INDEX "pilot_reports_pilot_id_event_date_idx" ON "pilot_reports"("pilot_id", "event_date");

-- CreateIndex
CREATE UNIQUE INDEX "pilot_checks_report_id_step_key" ON "pilot_checks"("report_id", "step");

-- AddForeignKey
ALTER TABLE "archive_incidents" ADD CONSTRAINT "archive_incidents_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "archive_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archive_sources" ADD CONSTRAINT "archive_sources_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "archive_incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pilot_reports" ADD CONSTRAINT "pilot_reports_pilot_id_fkey" FOREIGN KEY ("pilot_id") REFERENCES "research_pilots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pilot_checks" ADD CONSTRAINT "pilot_checks_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "pilot_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Supabase exposes public tables through its REST API. With row level security
-- on and no policies, only the server's own database role can reach these.
ALTER TABLE "archive_batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "archive_incidents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "archive_sources" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reference_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "research_pilots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pilot_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pilot_checks" ENABLE ROW LEVEL SECURITY;
