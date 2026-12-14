import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { createDataSourceOptions } from './database.config';

loadEnv({
  path: resolve(process.cwd(), '.env'),
  quiet: true,
});

const AppDataSource = new DataSource(createDataSourceOptions(process.env));

export default AppDataSource;
