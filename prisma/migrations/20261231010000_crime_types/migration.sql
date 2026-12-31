-- Run after 20261230120000_research_data and before deploying the code that goes with it.
-- Safe to run twice. Only adds; no existing report is changed.

-- AlterEnum
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'HOMICIDE';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'BURGLARY';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'THEFT';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'VEHICLE_CRIME';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'ARSON';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'CYBERCRIME';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'HARASSMENT';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'STALKING';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'DISTURBANCE';
ALTER TYPE "CrimeCategory" ADD VALUE IF NOT EXISTS 'WEAPON_VIOLATION';

-- AlterTable
ALTER TABLE "incident_reports" ADD COLUMN IF NOT EXISTS "other_crime_type" TEXT;
