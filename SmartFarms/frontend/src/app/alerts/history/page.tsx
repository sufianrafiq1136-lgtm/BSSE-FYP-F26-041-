"use client";

import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { AlertListView } from "@/components/alerts/alerts-views";

function PageInner() {
  return (
    <AlertsShell
      title="Alert history"
      subtitle="Complete farm alert log including acknowledged, escalated, and resolved incidents."
    >
      {({ farmId }) => <AlertListView farmId={farmId} mode="history" />}
    </AlertsShell>
  );
}

export default function AlertHistoryPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
