import type { Request } from 'express';
import {
  AuthChannel,
  ControllerDeviceType,
  FarmRole,
  PlatformRole,
  UserStatus,
} from '../database/entities';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  sv: number;
  ch: AuthChannel;
  did?: string;
  fid?: string;
  iss?: string;
  aud?: string;
  iat?: number;
  exp?: number;
}

export interface ActiveMembershipSummary {
  farmName?: string;
  farmId: string;
  role: FarmRole;
}

export interface AuthenticatedUser {
  id: string;
  email: string | null;
  username: string;
  fullName: string;
  platformRole: PlatformRole;
  status: UserStatus;
  mustChangePassword: boolean;
  sessionId: string;
  familyId: string;
  channel: AuthChannel;
  deviceId: string | null;
  boundFarmId: string | null;
  authTransport: 'cookie' | 'bearer';
  memberships: ActiveMembershipSummary[];
}

export interface AuthenticatedDevice {
  id: string;
  farmId: string;
  deviceIdentifier: string;
  name: string;
  deviceType: ControllerDeviceType;
}

export interface FarmRequestContext {
  farm: {
    id: string;
    name: string;
    code: string;
    isExperimentalTestbed: boolean;
    isActive: boolean;
  };
  membership: {
    id: string;
    farmId: string;
    userId: string;
    role: FarmRole;
  };
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  device?: AuthenticatedDevice;
  farmContext?: FarmRequestContext;
  cookies: Record<string, string | undefined>;
}
