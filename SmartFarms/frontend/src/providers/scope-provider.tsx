"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/providers/auth-provider";

const STORAGE_PREFIX = "smartfarms:scope:";

export interface ScopeFilterState {
  farmId: string; // "" means All Farms
  shedId: string; // "" means All Sheds
  setFarmId: (farmId: string) => void;
  setShedId: (shedId: string) => void;
  setScope: (farmId: string, shedId: string) => void;
  resetScope: () => void;
  buildHref: (
    basePath: string,
    extra?: Record<string, string | undefined>,
  ) => string;
}

const ScopeContext = createContext<ScopeFilterState | null>(null);

function readInitialScopeForUser(
  userId: string,
  authorizedFarmIds: Set<string>,
): { farmId: string; shedId: string } {
  if (typeof window === "undefined") return { farmId: "", shedId: "" };
  const params = new URLSearchParams(window.location.search);
  const urlFarm = params.get("farm");
  const urlShed = params.get("shed");

  let nextFarm = "";
  let nextShed = "";

  if (urlFarm !== null || urlShed !== null) {
    nextFarm = urlFarm && urlFarm !== "all" ? urlFarm : "";
    nextShed = urlShed && urlShed !== "all" ? urlShed : "";
  } else {
    try {
      const saved = window.sessionStorage.getItem(STORAGE_PREFIX + userId);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          farmId?: string;
          shedId?: string;
        };
        nextFarm = parsed.farmId ?? "";
        nextShed = parsed.shedId ?? "";
      }
    } catch {
      // Ignore malformed storage
    }
  }

  if (nextFarm && !authorizedFarmIds.has(nextFarm)) {
    nextFarm = "";
    nextShed = "";
  }

  return { farmId: nextFarm, shedId: nextShed };
}

function syncUrlParams(farmId: string, shedId: string) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (farmId) {
    url.searchParams.set("farm", farmId);
  } else {
    url.searchParams.delete("farm");
  }
  if (shedId) {
    url.searchParams.set("shed", shedId);
  } else {
    url.searchParams.delete("shed");
  }
  window.history.replaceState(window.history.state, "", url.toString());
}

export function ScopeProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const [override, setOverride] = useState<{
    userId: string;
    farmId: string;
    shedId: string;
  } | null>(null);

  const authorizedFarmIds = useMemo(
    () =>
      new Set(
        (user?.memberships ?? [])
          .filter((m) => m.role === "FARM_OWNER" || m.role === "FARM_MANAGER")
          .map((m) => m.farmId),
      ),
    [user],
  );

  const resolvedScope = useMemo(() => {
    if (status !== "authenticated" || !user) {
      return { farmId: "", shedId: "" };
    }
    if (override && override.userId === user.id) {
      const validFarm =
        override.farmId && authorizedFarmIds.has(override.farmId)
          ? override.farmId
          : "";
      const validShed = override.farmId && !validFarm ? "" : override.shedId;
      return { farmId: validFarm, shedId: validShed };
    }
    return readInitialScopeForUser(user.id, authorizedFarmIds);
  }, [status, user, override, authorizedFarmIds]);

  const { farmId, shedId } = resolvedScope;

  const persist = useCallback(
    (nextFarm: string, nextShed: string) => {
      if (!user) return;
      setOverride({ userId: user.id, farmId: nextFarm, shedId: nextShed });
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem(
            STORAGE_PREFIX + user.id,
            JSON.stringify({ farmId: nextFarm, shedId: nextShed }),
          );
        } catch {
          // Ignore storage quota errors
        }
      }
      syncUrlParams(nextFarm, nextShed);
    },
    [user],
  );

  const setFarmId = useCallback(
    (nextFarmRaw: string) => {
      const nextFarm =
        nextFarmRaw &&
        nextFarmRaw !== "all" &&
        authorizedFarmIds.has(nextFarmRaw)
          ? nextFarmRaw
          : "";
      // Changing farm MUST reset shed selection to All Sheds
      persist(nextFarm, "");
    },
    [authorizedFarmIds, persist],
  );

  const setShedId = useCallback(
    (nextShedRaw: string) => {
      const nextShed = nextShedRaw && nextShedRaw !== "all" ? nextShedRaw : "";
      persist(farmId, nextShed);
    },
    [farmId, persist],
  );

  const setScope = useCallback(
    (nextFarmRaw: string, nextShedRaw: string) => {
      const nextFarm =
        nextFarmRaw &&
        nextFarmRaw !== "all" &&
        authorizedFarmIds.has(nextFarmRaw)
          ? nextFarmRaw
          : "";
      const nextShed = nextShedRaw && nextShedRaw !== "all" ? nextShedRaw : "";
      persist(nextFarm, nextShed);
    },
    [authorizedFarmIds, persist],
  );

  const resetScope = useCallback(() => {
    persist("", "");
  }, [persist]);

  const buildHref = useCallback(
    (basePath: string, extra?: Record<string, string | undefined>) => {
      const [pathWithoutHash, hash] = basePath.split("#");
      const [cleanPath, existingQuery] = pathWithoutHash.split("?");
      const params = new URLSearchParams(existingQuery ?? "");
      if (farmId && !params.has("farm")) {
        params.set("farm", farmId);
      }
      if (shedId && !params.has("shed")) {
        params.set("shed", shedId);
      }
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          if (v !== undefined && v !== "") {
            params.set(k, v);
          } else {
            params.delete(k);
          }
        }
      }
      const query = params.toString();
      return `${cleanPath}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
    },
    [farmId, shedId],
  );

  const value = useMemo<ScopeFilterState>(
    () => ({
      farmId,
      shedId,
      setFarmId,
      setShedId,
      setScope,
      resetScope,
      buildHref,
    }),
    [farmId, shedId, setFarmId, setShedId, setScope, resetScope, buildHref],
  );

  return (
    <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>
  );
}

export function useScopeFilter(): ScopeFilterState {
  const ctx = useContext(ScopeContext);
  if (!ctx) {
    throw new Error("useScopeFilter must be used inside ScopeProvider.");
  }
  return ctx;
}
