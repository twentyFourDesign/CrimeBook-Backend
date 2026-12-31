"use client";

import { useState } from "react";
import { Choice, PageTitle } from "../_components/ui";
import AdminCommunityVerificationsPage from "./community/page";
import AdminPoliceVerificationsPage from "./police/page";

const TABS = [
  { value: "community", label: "Citizens" },
  { value: "police", label: "Police officers" },
] as const;

export default function UnifiedAdminVerificationsPage() {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]["value"]>("community");

  return (
    <div className="space-y-7">
      <PageTitle title="Verifications" note="Check each document, then approve or reject the person." />
      <Choice label="Who to check" options={TABS} value={activeTab} onChange={setActiveTab} />
      {activeTab === "community" ? <AdminCommunityVerificationsPage /> : <AdminPoliceVerificationsPage />}
    </div>
  );
}
