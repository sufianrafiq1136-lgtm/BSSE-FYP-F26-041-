"use client";

import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { DeliveryHistoryView } from "@/components/alerts/alerts-views";

function PageInner() {
  return (
    <AlertsShell
      title="Notification delivery history"
      subtitle="Track queued, sent, delivered, read, and failed notifications across channels."
    >
      {({ farmId }) => <DeliveryHistoryView farmId={farmId} />}
    </AlertsShell>
  );
}

export default function NotificationDeliveriesPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
