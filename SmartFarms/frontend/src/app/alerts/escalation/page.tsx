"use client";

import { Suspense } from "react";
import { AlertsShell } from "@/components/alerts/alerts-shell";
import { EscalationSettingsView } from "@/components/alerts/alerts-views";

function PageInner() {
  return (
    <AlertsShell
      title="Escalation settings"
      subtitle="Configure grouping windows, cooldown intervals, and Manager-to-Owner escalation timers."
    >
      {({ farmId, isOwner }) => (
        <EscalationSettingsView farmId={farmId} isOwner={isOwner} />
      )}
    </AlertsShell>
  );
}

export default function EscalationSettingsPage() {
  return (
    <Suspense fallback={null}>
      <PageInner />
    </Suspense>
  );
}
