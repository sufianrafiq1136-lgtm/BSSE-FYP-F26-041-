"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { AlertDetailView } from "@/components/alerts/alerts-views";

function PageInner() {
  const searchParams = useSearchParams();
  const alertId = searchParams.get("id") ?? "";
  return (
    <AlertsShell
      title="Alert details"
      subtitle="Inspect grouped event history, escalation status, notification deliveries, and field actions."
    >
      {({ farmId }) => <AlertDetailView farmId={farmId} alertId={alertId} />}
    </AlertsShell>
  );
}

export default function AlertDetailsPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
