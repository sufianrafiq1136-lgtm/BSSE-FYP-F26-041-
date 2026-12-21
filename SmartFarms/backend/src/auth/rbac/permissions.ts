import { AuthChannel, FarmRole, PlatformRole } from '../../database/entities';

export enum Permission {
  PLATFORM_ACCOUNTS_MANAGE = 'platform:accounts:manage',
  PLATFORM_FARMS_MANAGE = 'platform:farms:manage',

  FARM_MANAGE = 'farm:manage',
  FARM_MEMBERS_MANAGE_MANAGERS = 'farm:members:manage_managers',
  FARM_MEMBERS_MANAGE_WORKERS = 'farm:members:manage_workers',
  FARM_DEVICES_MANAGE = 'farm:devices:manage',
  FARM_FINANCIALS_READ = 'farm:financials:read',
  FARM_OPERATIONS_MANAGE = 'farm:operations:manage',
  ENVIRONMENT_SETTINGS_MANAGE = 'environment:settings:manage',
  ENVIRONMENT_CLOSED_LOOP_CONTROL = 'environment:closed_loop:control',
  LIGHTING_CONTROL = 'lighting:control',
  WORKER_TASKS_SELF = 'worker:tasks:self',
}

export const PLATFORM_ROLE_PERMISSIONS: Readonly<
  Record<PlatformRole, readonly Permission[]>
> = {
  [PlatformRole.SUPER_ADMIN]: [
    Permission.PLATFORM_ACCOUNTS_MANAGE,
    Permission.PLATFORM_FARMS_MANAGE,
  ],
  [PlatformRole.NONE]: [],
};

export const FARM_ROLE_PERMISSIONS: Readonly<
  Record<FarmRole, readonly Permission[]>
> = {
  [FarmRole.FARM_OWNER]: [
    Permission.FARM_MANAGE,
    Permission.FARM_MEMBERS_MANAGE_MANAGERS,
    Permission.FARM_MEMBERS_MANAGE_WORKERS,
    Permission.FARM_DEVICES_MANAGE,
    Permission.FARM_FINANCIALS_READ,
    Permission.FARM_OPERATIONS_MANAGE,
    Permission.ENVIRONMENT_SETTINGS_MANAGE,
    Permission.ENVIRONMENT_CLOSED_LOOP_CONTROL,
    Permission.LIGHTING_CONTROL,
  ],
  [FarmRole.FARM_MANAGER]: [
    Permission.FARM_MEMBERS_MANAGE_WORKERS,
    Permission.FARM_OPERATIONS_MANAGE,
    Permission.ENVIRONMENT_SETTINGS_MANAGE,
    Permission.ENVIRONMENT_CLOSED_LOOP_CONTROL,
    Permission.LIGHTING_CONTROL,
  ],
  [FarmRole.FARM_WORKER]: [
    Permission.LIGHTING_CONTROL,
    Permission.WORKER_TASKS_SELF,
  ],
};

export function getPermissionsForFarmRole(
  role: FarmRole,
  channel: AuthChannel,
): readonly Permission[] {
  if (role === FarmRole.FARM_WORKER && channel !== AuthChannel.ON_SITE_CONTROLLER) {
    return [];
  }
  return FARM_ROLE_PERMISSIONS[role];
}

export function canAssignFarmRole(
  actorRole: FarmRole,
  targetRole: FarmRole,
): boolean {
  if (targetRole === FarmRole.FARM_OWNER) {
    // Ownership assignment/transfer is not allowed via standard farm role assignment.
    return false;
  }
  if (actorRole === FarmRole.FARM_OWNER) {
    return (
      targetRole === FarmRole.FARM_MANAGER ||
      targetRole === FarmRole.FARM_WORKER
    );
  }
  if (actorRole === FarmRole.FARM_MANAGER) {
    return targetRole === FarmRole.FARM_WORKER;
  }
  return false;
}
