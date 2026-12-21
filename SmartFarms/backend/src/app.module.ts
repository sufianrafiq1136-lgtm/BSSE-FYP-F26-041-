import { AlertsModule } from './alerts/alerts.module';
import { TasksModule } from './tasks/tasks.module';
import { HeatStressModule } from './heat-stress/heat-stress.module';
import { PowerModule } from './power/power.module';
import { TelemetryModule } from './telemetry/telemetry.module';
import { FinanceModule } from './finance/finance.module';
import { ProductionModule } from './production/production.module';
import { ManagementModule } from './management/management.module';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { createGlobalValidationPipe } from './common/pipes/validation.pipe';
import { createTypeOrmModuleOptions } from './database/database.config';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createTypeOrmModuleOptions(config),
    }),
    AuthModule,
    ManagementModule,
    ProductionModule,
    FinanceModule,
    TelemetryModule,
    PowerModule,
    HeatStressModule,
    AlertsModule,
    TasksModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_PIPE,
      useFactory: createGlobalValidationPipe,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
})
export class AppModule {}
