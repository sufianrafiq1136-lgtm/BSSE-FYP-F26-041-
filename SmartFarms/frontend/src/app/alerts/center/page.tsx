"use client";

import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { AlertListView } from "@/components/alerts/alerts-views";

function PageInner() {
  return (
    <AlertsShell
      title="Alert center"
      subtitle="Monitor active environmental, sensor, power, and flock alerts across your farm."
    >
      {({ farmId }) => <AlertListView farmId={farmId} mode="center" />}
    </AlertsShell>
  );
}

export default function AlertCenterPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
