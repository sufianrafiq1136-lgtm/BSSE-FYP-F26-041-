import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AllowedChannels,
  CurrentUser,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { AuthChannel } from '../database/entities';
import { OverviewService } from './overview.service';

@Controller()
@UseGuards(RbacGuard)
@AllowedChannels(AuthChannel.SMARTPHONE)
export class OverviewController {
  constructor(private readonly overviewService: OverviewService) {}

  @Get('overview/summary')
  summary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('farmId') farmId?: string,
    @Query('shedId') shedId?: string,
  ) {
    return this.overviewService.getOverviewSummary(user, farmId, shedId);
  }

  @Get('overview/team')
  team(
    @CurrentUser() user: AuthenticatedUser,
    @Query('farmId') farmId?: string,
    @Query('shedId') shedId?: string,
  ) {
    return this.overviewService.getScopedTeamMembers(user, farmId, shedId);
  }

  @Get('overview/sheds/:shedId')
  shedDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shedId', ParseUUIDPipe) shedId: string,
  ) {
    return this.overviewService.getShedDetails(user, shedId);
  }

  @Get('overview/batches-summary')
  batchesSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('farmId') farmId?: string,
  ) {
    return this.overviewService.getShedFirstBatchesSummary(user, farmId);
  }

  @Get('search')
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query('q') query = '',
    @Query('farmId') farmId?: string,
    @Query('shedId') shedId?: string,
  ) {
    return this.overviewService.globalSearch(user, query, farmId, shedId);
  }
}
