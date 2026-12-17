"use client";

import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { NotificationPreferencesView } from "@/components/alerts/alerts-views";

function PageInner() {
  return (
    <AlertsShell
      title="Notification preferences"
      subtitle="Manage your verified phone number, in-app, SMS, WhatsApp channels, and consent."
    >
      {({ farmId }) => <NotificationPreferencesView farmId={farmId} />}
    </AlertsShell>
  );
}

export default function NotificationPreferencesPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
