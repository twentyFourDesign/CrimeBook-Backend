"use client";

import { PageTitle } from "../_components/ui";
import { IncidentMap } from "./IncidentMap";

export default function AdminMapPage() {
  return (
    <div className="space-y-6">
      <PageTitle title="Map" />
      <IncidentMap />
    </div>
  );
}
