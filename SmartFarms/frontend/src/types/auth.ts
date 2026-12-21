export type PlatformRole = "SUPER_ADMIN" | "NONE";

export type FarmRole = "FARM_OWNER" | "FARM_MANAGER" | "FARM_WORKER";

export type UserStatus = "ACTIVE" | "SUSPENDED" | "DEACTIVATED";

export type AuthChannel = "SMARTPHONE" | "ON_SITE_CONTROLLER";

export type Permission =
  | "platform:accounts:manage"
  | "platform:farms:manage"
  | "farm:manage"
  | "farm:members:manage_managers"
  | "farm:members:manage_workers"
  | "farm:devices:manage"
  | "farm:financials:read"
  | "farm:operations:manage"
  | "environment:settings:manage"
  | "environment:closed_loop:control"
  | "lighting:control";

export interface AuthMembership {
  farmName?: string;
  farmId: string;
  role: FarmRole;
  permissions: Permission[];
}

export interface AuthUser {
  id: string;
  email: string | null;
  username: string;
  fullName: string;
  platformRole: PlatformRole;
  platformPermissions: Permission[];
  status: UserStatus;
  mustChangePassword: boolean;
  channel?: AuthChannel;
  deviceId?: string | null;
  boundFarmId?: string | null;
  memberships: AuthMembership[];
}

export interface LoginResponse {
  user: AuthUser;
  session: {
    channel: AuthChannel;
    expiresIn: number;
    refreshExpiresAt: string;
  };
  csrfToken: string;
}

export interface ControllerDeviceSummary {
  id: string;
  farmId: string;
  farmName?: string;
  shedId?: string | null;
  shedName?: string | null;
  deviceIdentifier: string;
  name: string;
  deviceType: "ON_SITE_CONTROLLER" | "BENCH_TESTBED_CONTROLLER";
  controllerMode?: "physical" | "simulated";
  simulationRunning?: boolean;
  simulationStartedAt?: string | null;
  simulationLastReadingAt?: string | null;
  isActive: boolean;
  isConnected?: boolean;
  connectedDeviceCount?: number;
  equipmentDeviceCount?: number;
  sensorNodeCount?: number;
  revokedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
}
