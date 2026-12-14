import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AuthChannel,
  FarmEntity,
  FarmMembershipEntity,
} from '../../database/entities';
import type { AuthenticatedRequest } from '../auth.types';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class FarmScopeGuard implements CanActivate {
  constructor(
    @InjectRepository(FarmEntity)
    private readonly farmRepository: Repository<FarmEntity>,
    @InjectRepository(FarmMembershipEntity)
    private readonly membershipRepository: Repository<FarmMembershipEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.user;
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }

    const rawFarmId = req.params?.farmId;
    const farmId = Array.isArray(rawFarmId) ? rawFarmId[0] : rawFarmId;
    if (!farmId || !UUID_REGEX.test(farmId)) {
      throw new NotFoundException('Farm resource not found.');
    }

    if (
      user.channel === AuthChannel.ON_SITE_CONTROLLER &&
      user.boundFarmId !== farmId
    ) {
      throw new NotFoundException('Farm resource not found.');
    }

    const farm = await this.farmRepository.findOne({
      where: { id: farmId, isActive: true },
    });
    if (!farm) {
      throw new NotFoundException('Farm resource not found.');
    }

    const membership = await this.membershipRepository.findOne({
      where: {
        userId: user.id,
        farmId: farm.id,
        isActive: true,
      },
    });
    // Return 404 for unauthorized cross-farm resource access (including Super Admin
    // on private farm operational/financial routes without explicit farm membership).
    if (!membership) {
      throw new NotFoundException('Farm resource not found.');
    }

    req.farmContext = {
      farm: {
        id: farm.id,
        name: farm.name,
        code: farm.code,
        isExperimentalTestbed: farm.isExperimentalTestbed,
        isActive: farm.isActive,
      },
      membership: {
        id: membership.id,
        farmId: membership.farmId,
        userId: membership.userId,
        role: membership.role,
      },
    };

    return true;
  }
}
