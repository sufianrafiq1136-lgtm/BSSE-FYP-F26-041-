import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import type { DataSourceOptions } from 'typeorm';

export type PostgresDataSourceOptions = Extract<
  DataSourceOptions,
  { type: 'postgres' }
>;

export interface DatabaseEnvConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}

function parseDatabasePort(rawPort: string): number {
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid DB_PORT value: "${rawPort}"`);
  }
  return port;
}

function getRequiredEnv(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key];
  if (!value) {
    throw new Error(`Missing required database environment variable: ${key}`);
  }
  return value;
}

export function readDatabaseEnvFromProcess(
  env: NodeJS.ProcessEnv = process.env,
): DatabaseEnvConfig {
  return {
    host: getRequiredEnv(env, 'DB_HOST'),
    port: parseDatabasePort(getRequiredEnv(env, 'DB_PORT')),
    username: getRequiredEnv(env, 'DB_USERNAME'),
    password: getRequiredEnv(env, 'DB_PASSWORD'),
    database: getRequiredEnv(env, 'DB_NAME'),
  };
}

export function readDatabaseEnvFromConfigService(
  config: ConfigService,
): DatabaseEnvConfig {
  return {
    host: config.getOrThrow<string>('DB_HOST'),
    port: parseDatabasePort(config.getOrThrow<string>('DB_PORT')),
    username: config.getOrThrow<string>('DB_USERNAME'),
    password: config.getOrThrow<string>('DB_PASSWORD'),
    database: config.getOrThrow<string>('DB_NAME'),
  };
}

export function createBasePostgresOptions(
  env: DatabaseEnvConfig,
): PostgresDataSourceOptions {
  return {
    type: 'postgres',
    host: env.host,
    port: env.port,
    username: env.username,
    password: env.password,
    database: env.database,
    synchronize: false,
    dropSchema: false,
    connectTimeoutMS: 5000,
    migrationsTableName: 'typeorm_migrations',
  };
}

export function createTypeOrmModuleOptions(
  config: ConfigService,
): TypeOrmModuleOptions {
  return {
    ...createBasePostgresOptions(readDatabaseEnvFromConfigService(config)),
    autoLoadEntities: true,
  };
}

export function createDataSourceOptions(
  env: NodeJS.ProcessEnv = process.env,
): DataSourceOptions {
  const isTypeScriptRuntime = __filename.endsWith('.ts');
  const entityGlob = isTypeScriptRuntime ? '*.entity.ts' : '*.entity.js';
  const migrationGlob = isTypeScriptRuntime ? '*.ts' : '*.js';

  return {
    ...createBasePostgresOptions(readDatabaseEnvFromProcess(env)),
    entities: [join(__dirname, '..', '**', entityGlob)],
    migrations: [join(__dirname, 'migrations', migrationGlob)],
  };
}
