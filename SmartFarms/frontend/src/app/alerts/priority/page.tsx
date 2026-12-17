"use client";

import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { AlertListView } from "@/components/alerts/alerts-views";

function PageInner() {
  return (
    <AlertsShell
      title="Priority alerts"
      subtitle="High and Critical farm alerts requiring rapid acknowledgement or owner escalation."
    >
      {({ farmId }) => <AlertListView farmId={farmId} mode="priority" />}
    </AlertsShell>
  );
}

export default function PriorityAlertsPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
