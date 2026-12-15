import { z } from "zod";
import { api, ApiError, broadcastAuthEvent } from "@/lib/api";
import { clearMemoryCsrfToken, setMemoryCsrfToken } from "@/lib/csrf";
import type {
  AuthUser,
  ControllerDeviceSummary,
  LoginResponse,
} from "@/types/auth";

const platformRoleSchema = z.enum(["SUPER_ADMIN", "NONE"]);
const farmRoleSchema = z.enum(["FARM_OWNER", "FARM_MANAGER", "FARM_WORKER"]);
const userStatusSchema = z.enum(["ACTIVE", "SUSPENDED", "DEACTIVATED"]);
const authChannelSchema = z.enum(["SMARTPHONE", "ON_SITE_CONTROLLER"]);
const permissionSchema = z.enum([
  "platform:accounts:manage",
  "platform:farms:manage",
  "farm:manage",
  "farm:members:manage_managers",
  "farm:members:manage_workers",
  "farm:devices:manage",
  "farm:financials:read",
  "farm:operations:manage",
  "environment:settings:manage",
  "environment:closed_loop:control",
  "lighting:control",
]);

const membershipSchema = z.object({
  farmName: z.string().optional(),
  farmId: z.string(),
  role: farmRoleSchema,
  permissions: z.array(permissionSchema),
});

const authUserSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  username: z.string(),
  fullName: z.string(),
  platformRole: platformRoleSchema,
  platformPermissions: z.array(permissionSchema),
  status: userStatusSchema,
  mustChangePassword: z.boolean(),
  channel: authChannelSchema.optional(),
  deviceId: z.string().nullable().optional(),
  boundFarmId: z.string().nullable().optional(),
  memberships: z.array(membershipSchema),
});

const loginResponseSchema = z.object({
  user: authUserSchema,
  session: z.object({
    channel: authChannelSchema,
    expiresIn: z.number(),
    refreshExpiresAt: z.string(),
  }),
  csrfToken: z.string(),
});

const controllerDeviceSchema = z.object({
  id: z.string(),
  farmId: z.string(),
  deviceIdentifier: z.string(),
  name: z.string(),
  deviceType: z.enum(["ON_SITE_CONTROLLER", "BENCH_TESTBED_CONTROLLER"]),
  isActive: z.boolean(),
  revokedAt: z.string().nullable(),
  lastSeenAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export async function loginWithCredentials(payload: {
  identifier: string;
  password: string;
}): Promise<LoginResponse> {
  const response = await api.post<unknown>("/api/v1/auth/login", payload);
  const parsed = loginResponseSchema.safeParse(response.data);
  if (!parsed.success) {
    throw new ApiError("Unexpected login response from backend.", response.status);
  }
  setMemoryCsrfToken(parsed.data.csrfToken);
  return parsed.data;
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const response = await api.get<unknown>("/api/v1/auth/me");
  const parsed = authUserSchema.safeParse(response.data);
  if (!parsed.success) {
    throw new ApiError("Unexpected profile response from backend.", response.status);
  }
  return parsed.data;
}

export async function changeCurrentPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ message: string }> {
  const response = await api.patch<{ message: string }>(
    "/api/v1/auth/password",
    payload,
  );
  clearMemoryCsrfToken();
  broadcastAuthEvent({ type: "LOGGED_OUT", at: Date.now() });
  return response.data;
}

export async function logoutCurrentSession(): Promise<void> {
  try {
    await api.post("/api/v1/auth/logout");
  } finally {
    clearMemoryCsrfToken();
    broadcastAuthEvent({ type: "LOGGED_OUT", at: Date.now() });
  }
}

export async function logoutAllSessions(): Promise<void> {
  try {
    await api.post("/api/v1/auth/logout-all");
  } finally {
    clearMemoryCsrfToken();
    broadcastAuthEvent({ type: "LOGGED_OUT", at: Date.now() });
  }
}

export async function fetchFarmControllerDevices(
  farmId: string,
): Promise<ControllerDeviceSummary[]> {
  const response = await api.get<unknown>(`/api/v1/farms/${farmId}/devices`);
  const parsed = z.array(controllerDeviceSchema).safeParse(response.data);
  if (!parsed.success) {
    throw new ApiError("Unexpected devices response from backend.", response.status);
  }
  return parsed.data;
}
