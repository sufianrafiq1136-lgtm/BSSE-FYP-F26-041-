"use client";

import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { DailyUrduSummaryView } from "@/components/alerts/urdu-summary-views";

function PageInner() {
  return (
    <AlertsShell
      title="Daily Urdu summary"
      subtitle="Owner-only daily farm report in natural Urdu for WhatsApp delivery."
      ownerOnly
    >
      {({ farmId }) => <DailyUrduSummaryView farmId={farmId} />}
    </AlertsShell>
  );
}

export default function DailyUrduSummaryPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
