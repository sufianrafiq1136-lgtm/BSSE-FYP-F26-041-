"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  registerSessionExpiredHandler,
} from "@/lib/api";
import { clearMemoryCsrfToken } from "@/lib/csrf";
import {
  changeCurrentPassword,
  fetchCurrentUser,
  loginWithCredentials,
  logoutAllSessions,
  logoutCurrentSession,
} from "@/services/auth";
import type { AuthUser, FarmRole, Permission } from "@/types/auth";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type EffectiveRole = "SUPER_ADMIN" | FarmRole | "NONE";

export function resolvePrimaryRole(user: AuthUser | null): EffectiveRole {
  if (!user) return "NONE";
  if (user.platformRole === "SUPER_ADMIN") return "SUPER_ADMIN";
  if (user.memberships.some((m) => m.role === "FARM_OWNER")) return "FARM_OWNER";
  if (user.memberships.some((m) => m.role === "FARM_MANAGER"))
    return "FARM_MANAGER";
  if (user.memberships.some((m) => m.role === "FARM_WORKER"))
    return "FARM_WORKER";
  return "NONE";
}

export function resolveDefaultRoute(user: AuthUser | null): string {
  if (!user) return "/login";
  if (user.mustChangePassword) return "/change-password";

  const role = resolvePrimaryRole(user);
  switch (role) {
    case "SUPER_ADMIN":
      return "/dashboard/admin";
    case "FARM_OWNER":
      return "/dashboard/owner";
    case "FARM_MANAGER":
      return "/dashboard/manager";
    case "FARM_WORKER":
      return "/dashboard/worker";
    default:
      return "/forbidden";
  }
}

export function formatRoleLabel(role: EffectiveRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "FARM_OWNER":
      return "Farm Owner";
    case "FARM_MANAGER":
      return "Farm Manager";
    case "FARM_WORKER":
      return "Farm Worker";
    default:
      return "Unassigned";
  }
}

export type SignOutReason = "expired" | "password-changed" | null;

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  primaryRole: EffectiveRole;
  sessionExpired: boolean;
  signOutReason: SignOutReason;
  clearSessionExpired: () => void;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
  hasPermission: (permission: Permission, farmId?: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [signOutReason, setSignOutReason] = useState<SignOutReason>(null);

  const handleForcedSignOut = useCallback(() => {
    setUser(null);
    setStatus("unauthenticated");
    setSignOutReason((prev) => prev ?? "expired");
    clearMemoryCsrfToken();
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    registerSessionExpiredHandler(handleForcedSignOut);
    return () => registerSessionExpiredHandler(null);
  }, [handleForcedSignOut]);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const current = await fetchCurrentUser();
      setUser(current);
      setStatus("authenticated");
      setSignOutReason(null);
      return current;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        setStatus("unauthenticated");
        return null;
      }
      setUser(null);
      setStatus("unauthenticated");
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchCurrentUser()
      .then((current) => {
        if (!active) return;
        setUser(current);
        setStatus("authenticated");
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setStatus("unauthenticated");
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (identifier: string, password: string): Promise<AuthUser> => {
      const response = await loginWithCredentials({ identifier, password });
      const hydrated: AuthUser = {
        ...response.user,
        channel: response.session.channel,
      };
      setUser(hydrated);
      setStatus("authenticated");
      setSignOutReason(null);
      queryClient.clear();
      return hydrated;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    await logoutCurrentSession();
    setUser(null);
    setStatus("unauthenticated");
    setSignOutReason(null);
    queryClient.clear();
  }, [queryClient]);

  const logoutAll = useCallback(async () => {
    await logoutAllSessions();
    setUser(null);
    setStatus("unauthenticated");
    setSignOutReason(null);
    queryClient.clear();
  }, [queryClient]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      setSignOutReason("password-changed");
      await changeCurrentPassword({ currentPassword, newPassword });
      setUser(null);
      setStatus("unauthenticated");
      queryClient.clear();
    },
    [queryClient],
  );

  const hasPermission = useCallback(
    (permission: Permission, farmId?: string): boolean => {
      if (!user) return false;
      if (user.platformPermissions.includes(permission)) return true;
      if (farmId) {
        const membership = user.memberships.find((m) => m.farmId === farmId);
        return Boolean(membership?.permissions.includes(permission));
      }
      return user.memberships.some((m) => m.permissions.includes(permission));
    },
    [user],
  );

  const primaryRole = useMemo(() => resolvePrimaryRole(user), [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      primaryRole,
      sessionExpired: signOutReason === "expired",
      signOutReason,
      clearSessionExpired: () => setSignOutReason(null),
      login,
      logout,
      logoutAll,
      changePassword,
      refreshUser,
      hasPermission,
    }),
    [
      user,
      status,
      primaryRole,
      signOutReason,
      login,
      logout,
      logoutAll,
      changePassword,
      refreshUser,
      hasPermission,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return ctx;
}
