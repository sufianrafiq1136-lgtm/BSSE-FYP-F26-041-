"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useAuth } from "@/providers/auth-provider";
import { syncDrafts } from "./queue";
export function QueueSync() {
  const { user } = useAuth();
  const client = useQueryClient();
  useEffect(() => {
    if (
      !user ||
      user.mustChangePassword ||
      user.channel === "ON_SITE_CONTROLLER"
    )
      return;
    const sync = () => {
      for (const m of user.memberships)
        if (m.role !== "FARM_WORKER")
          void syncDrafts(user.id, m.farmId).catch(() => undefined);
    };
    const saved = (event: Event) => {
      const d = (
        event as CustomEvent<{ user: string; farm: string; batch: string }>
      ).detail;
      if (d.user === user.id) {
        void client.invalidateQueries({
          queryKey: ["production", d.user, d.farm, d.batch],
        });
        void client.invalidateQueries({
          queryKey: ["management", d.user, "farms/" + d.farm + "/batches"],
        });
      }
    };
    window.addEventListener("flock-record-saved", saved);
    sync();
    window.addEventListener("online", sync);
    const timer = setInterval(sync, 30000);
    return () => {
      window.removeEventListener("online", sync);
      clearInterval(timer);
      window.removeEventListener("flock-record-saved", saved);
    };
  }, [user, client]);
  return null;
}
