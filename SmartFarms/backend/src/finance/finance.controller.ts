import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/auth.types';
import { FarmRole } from '../database/entities';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import {
  ExpenseDto,
  ExpenseCorrectionDto,
  SaleDto,
  SaleCorrectionDto,
  CloseDto,
} from './finance.dto';
import { FinanceService } from './finance.service';
@Controller('farms/:farmId/costing')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@Roles(FarmRole.FARM_OWNER)
export class FinanceController {
  constructor(private finance: FinanceService) {}
  @Get() overview(@Param('farmId') farm: string) {
    return this.finance.summary(farm);
  }
  @Get(':batch') details(
    @Param('farmId') farm: string,
    @Param('batch', ParseUUIDPipe) batch: string,
  ) {
    return this.finance.details(farm, batch);
  }
  @Post(':batch/expenses') addExpense(
    @Param('farmId') farm: string,
    @Param('batch', ParseUUIDPipe) batch: string,
    @CurrentUser() u: AuthenticatedUser,
    @Body() dto: ExpenseDto,
  ) {
    return this.finance.save(farm, batch, u.id, dto);
  }
  @Patch(':batch/expenses/:id') editExpense(
    @Param('farmId') farm: string,
    @Param('batch', ParseUUIDPipe) batch: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: AuthenticatedUser,
    @Body() dto: ExpenseCorrectionDto,
  ) {
    return this.finance.save(farm, batch, u.id, dto, id, dto.version);
  }
  @Post(':batch/sales') addSale(
    @Param('farmId') farm: string,
    @Param('batch', ParseUUIDPipe) batch: string,
    @CurrentUser() u: AuthenticatedUser,
    @Body() dto: SaleDto,
  ) {
    return this.finance.save(farm, batch, u.id, dto);
  }
  @Patch(':batch/sales/:id') editSale(
    @Param('farmId') farm: string,
    @Param('batch', ParseUUIDPipe) batch: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: AuthenticatedUser,
    @Body() dto: SaleCorrectionDto,
  ) {
    return this.finance.save(farm, batch, u.id, dto, id, dto.version);
  }
  @Patch(':batch/status') status(
    @Param('farmId') farm: string,
    @Param('batch', ParseUUIDPipe) batch: string,
    @CurrentUser() u: AuthenticatedUser,
    @Body() dto: CloseDto,
  ) {
    return this.finance.close(farm, batch, u.id, dto);
  }
}
