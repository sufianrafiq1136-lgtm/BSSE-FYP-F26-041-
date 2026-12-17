"use client";

import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { WhatsAppSummarySettingsView } from "@/components/alerts/urdu-summary-views";

function PageInner() {
  return (
    <AlertsShell
      title="WhatsApp summary settings"
      subtitle="Configure daily delivery time, Asia/Karachi timezone, verified phone, and consent."
      ownerOnly
    >
      {({ farmId }) => <WhatsAppSummarySettingsView farmId={farmId} />}
    </AlertsShell>
  );
}

export default function WhatsAppSummarySettingsPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
