import axios, { type InternalAxiosRequestConfig } from "axios";
import {
  clearMemoryCsrfToken,
  getCsrfToken,
  setMemoryCsrfToken,
} from "@/lib/csrf";

const AUTH_SYNC_CHANNEL = "smartfarms-auth-sync";
const REFRESH_LOCK_NAME = "smartfarms-token-refresh";
const RECENT_REFRESH_WINDOW_MS = 4000;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type AuthSyncEvent =
  | { type: "REFRESH_SUCCEEDED"; at: number }
  | { type: "REFRESH_FAILED"; at: number }
  | { type: "LOGGED_OUT"; at: number };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly body?: unknown,
    readonly details?: string[],
  ) {
    super(message);
  }
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let refreshInFlight: Promise<void> | null = null;
let lastRefreshSucceededAt = 0;
let onSessionExpiredHandler: (() => void) | null = null;
let syncChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!syncChannel) {
    syncChannel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
    syncChannel.onmessage = (event: MessageEvent<AuthSyncEvent>) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "REFRESH_SUCCEEDED") {
        lastRefreshSucceededAt = Math.max(lastRefreshSucceededAt, msg.at);
      } else if (msg.type === "LOGGED_OUT" || msg.type === "REFRESH_FAILED") {
        clearMemoryCsrfToken();
        onSessionExpiredHandler?.();
      }
    };
  }
  return syncChannel;
}

export function broadcastAuthEvent(event: AuthSyncEvent): void {
  const channel = getSyncChannel();
  channel?.postMessage(event);
}

export function registerSessionExpiredHandler(
  handler: (() => void) | null,
): void {
  onSessionExpiredHandler = handler;
  getSyncChannel();
}

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  timeout: 10000,
  withCredentials: true,
});

const refreshClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  timeout: 10000,
  withCredentials: true,
});

function isRefreshExcludedUrl(url: string | undefined): boolean {
  if (!url) return false;
  return (
    url === "/health" ||
    url.includes("/api/v1/auth/login") ||
    url.includes("/api/v1/auth/controller/login") ||
    url.includes("/api/v1/auth/refresh") ||
    url.includes("/api/v1/auth/logout") ||
    url.includes("/api/v1/auth/password")
  );
}

async function performSingleRefresh(): Promise<void> {
  if (Date.now() - lastRefreshSucceededAt < RECENT_REFRESH_WINDOW_MS) {
    return;
  }

  const csrfToken = getCsrfToken();
  const headers: Record<string, string> = {};
  if (csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  const response = await refreshClient.post<{ csrfToken?: string }>(
    "/api/v1/auth/refresh",
    {},
    { headers },
  );

  if (response.data?.csrfToken) {
    setMemoryCsrfToken(response.data.csrfToken);
  }
  const now = Date.now();
  lastRefreshSucceededAt = now;
  broadcastAuthEvent({ type: "REFRESH_SUCCEEDED", at: now });
}

export function coordinateSessionRefresh(): Promise<void> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const run = async () => {
    if (
      typeof navigator !== "undefined" &&
      "locks" in navigator &&
      typeof navigator.locks?.request === "function"
    ) {
      await navigator.locks.request(REFRESH_LOCK_NAME, async () => {
        await performSingleRefresh();
      });
    } else {
      await performSingleRefresh();
    }
  };

  refreshInFlight = run().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

api.interceptors.request.use((config) => {
  if (!config.baseURL) {
    throw new ApiError("Set NEXT_PUBLIC_API_URL to the backend address.");
  }

  const method = (config.method ?? "GET").toUpperCase();
  const url = config.url ?? "";
  const isLoginRoute =
    url.includes("/api/v1/auth/login") ||
    url.includes("/api/v1/auth/controller/login");

  if (MUTATING_METHODS.has(method) && !isLoginRoute) {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      config.headers.set("X-CSRF-Token", csrfToken);
    }
  }

  return config;
});

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (!axios.isAxiosError(error)) {
    return new ApiError("An unexpected error occurred.");
  }

  const responseData = error.response?.data as
    | { message?: unknown; details?: unknown }
    | undefined;
  const details = Array.isArray(responseData?.details)
    ? responseData.details.map((item) => String(item))
    : undefined;

  let message: string;
  if (typeof responseData?.message === "string" && responseData.message.trim()) {
    message = responseData.message;
  } else if (error.response) {
    message = `Backend returned HTTP ${error.response.status}.`;
  } else if (error.code === "ECONNABORTED") {
    message = "Backend request timed out.";
  } else {
    message = "Could not reach the backend.";
  }

  return new ApiError(message, error.response?.status, responseData, details);
}

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const originalConfig = error.config as RetryableRequestConfig | undefined;
      if (
        originalConfig &&
        !originalConfig._retry &&
        !isRefreshExcludedUrl(originalConfig.url)
      ) {
        originalConfig._retry = true;
        try {
          await coordinateSessionRefresh();
          const refreshedCsrf = getCsrfToken();
          if (
            refreshedCsrf &&
            MUTATING_METHODS.has((originalConfig.method ?? "GET").toUpperCase())
          ) {
            originalConfig.headers.set("X-CSRF-Token", refreshedCsrf);
          }
          return api(originalConfig);
        } catch {
          clearMemoryCsrfToken();
          broadcastAuthEvent({ type: "REFRESH_FAILED", at: Date.now() });
          onSessionExpiredHandler?.();
          return Promise.reject(
            new ApiError("Your session has expired. Please sign in again.", 401),
          );
        }
      }
    }

    return Promise.reject(toApiError(error));
  },
);
