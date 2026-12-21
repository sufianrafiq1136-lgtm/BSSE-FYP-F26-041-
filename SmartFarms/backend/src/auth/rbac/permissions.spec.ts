import { AuthChannel, FarmRole, PlatformRole } from '../../database/entities';
import {
  canAssignFarmRole,
  getPermissionsForFarmRole,
  Permission,
  PLATFORM_ROLE_PERMISSIONS,
} from './permissions';

describe('RBAC permissions policy', () => {
  it('restricts Super Admin platform permissions to platform management only', () => {
    const perms = PLATFORM_ROLE_PERMISSIONS[PlatformRole.SUPER_ADMIN];
    expect(perms).toContain(Permission.PLATFORM_ACCOUNTS_MANAGE);
    expect(perms).toContain(Permission.PLATFORM_FARMS_MANAGE);
    expect(perms).not.toContain(Permission.FARM_FINANCIALS_READ);
    expect(perms).not.toContain(Permission.FARM_OPERATIONS_MANAGE);
  });

  it('grants Farm Worker lighting control only on the on-site controller channel', () => {
    const controllerPerms = getPermissionsForFarmRole(
      FarmRole.FARM_WORKER,
      AuthChannel.ON_SITE_CONTROLLER,
    );
    const smartphonePerms = getPermissionsForFarmRole(
      FarmRole.FARM_WORKER,
      AuthChannel.SMARTPHONE,
    );

    expect(controllerPerms).toEqual([
      Permission.LIGHTING_CONTROL,
      Permission.WORKER_TASKS_SELF,
    ]);
    expect(controllerPerms).not.toContain(Permission.ENVIRONMENT_SETTINGS_MANAGE);
    expect(controllerPerms).not.toContain(
      Permission.ENVIRONMENT_CLOSED_LOOP_CONTROL,
    );
    expect(smartphonePerms).toEqual([]);
  });

  it('separates Farm Owner and Farm Manager capabilities', () => {
    const ownerPerms = getPermissionsForFarmRole(
      FarmRole.FARM_OWNER,
      AuthChannel.SMARTPHONE,
    );
    const managerPerms = getPermissionsForFarmRole(
      FarmRole.FARM_MANAGER,
      AuthChannel.SMARTPHONE,
    );

    expect(ownerPerms).toContain(Permission.FARM_FINANCIALS_READ);
    expect(ownerPerms).toContain(Permission.FARM_DEVICES_MANAGE);
    expect(managerPerms).toContain(Permission.FARM_OPERATIONS_MANAGE);
    expect(managerPerms).toContain(Permission.ENVIRONMENT_SETTINGS_MANAGE);
    expect(managerPerms).not.toContain(Permission.FARM_FINANCIALS_READ);
    expect(managerPerms).not.toContain(Permission.FARM_DEVICES_MANAGE);
    expect(managerPerms).not.toContain(Permission.FARM_MANAGE);
  });

  it('prevents role escalation in farm role assignments', () => {
    expect(canAssignFarmRole(FarmRole.FARM_OWNER, FarmRole.FARM_MANAGER)).toBe(
      true,
    );
    expect(canAssignFarmRole(FarmRole.FARM_OWNER, FarmRole.FARM_WORKER)).toBe(
      true,
    );
    expect(canAssignFarmRole(FarmRole.FARM_OWNER, FarmRole.FARM_OWNER)).toBe(
      false,
    );

    expect(canAssignFarmRole(FarmRole.FARM_MANAGER, FarmRole.FARM_WORKER)).toBe(
      true,
    );
    expect(
      canAssignFarmRole(FarmRole.FARM_MANAGER, FarmRole.FARM_MANAGER),
    ).toBe(false);
    expect(canAssignFarmRole(FarmRole.FARM_MANAGER, FarmRole.FARM_OWNER)).toBe(
      false,
    );

    expect(canAssignFarmRole(FarmRole.FARM_WORKER, FarmRole.FARM_WORKER)).toBe(
      false,
    );
  });
});
