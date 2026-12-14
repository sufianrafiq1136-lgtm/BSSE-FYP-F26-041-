import {
  createBasePostgresOptions,
  createDataSourceOptions,
  readDatabaseEnvFromProcess,
} from './database.config';

describe('database.config', () => {
  const validEnv: NodeJS.ProcessEnv = {
    DB_HOST: 'localhost',
    DB_PORT: '5432',
    DB_USERNAME: 'test_user',
    DB_PASSWORD: 'test_value',
    DB_NAME: 'SmartFarms_db',
  };

  it('parses required PostgreSQL environment variables', () => {
    expect(readDatabaseEnvFromProcess(validEnv)).toEqual({
      host: 'localhost',
      port: 5432,
      username: 'test_user',
      password: 'test_value',
      database: 'SmartFarms_db',
    });
  });

  it('throws when a required database environment variable is missing', () => {
    const incompleteEnv: NodeJS.ProcessEnv = { ...validEnv };
    delete incompleteEnv.DB_NAME;
    expect(() => readDatabaseEnvFromProcess(incompleteEnv)).toThrow(
      'Missing required database environment variable: DB_NAME',
    );
  });

  it('throws when DB_PORT is not a valid port number', () => {
    expect(() =>
      readDatabaseEnvFromProcess({ ...validEnv, DB_PORT: 'not-a-port' }),
    ).toThrow('Invalid DB_PORT value: "not-a-port"');
  });

  it('always disables synchronize and dropSchema in base options', () => {
    const options = createBasePostgresOptions(
      readDatabaseEnvFromProcess(validEnv),
    );
    expect(options.type).toBe('postgres');
    expect(options.synchronize).toBe(false);
    expect(options.dropSchema).toBe(false);
    expect(options.connectTimeoutMS).toBe(5000);
    expect(options.migrationsTableName).toBe('typeorm_migrations');
  });

  it('configures entities and migrations paths for DataSource', () => {
    const options = createDataSourceOptions(validEnv);
    expect(options.type).toBe('postgres');
    expect(options.synchronize).toBe(false);
    expect(options.dropSchema).toBe(false);
    expect(Array.isArray(options.entities)).toBe(true);
    expect(Array.isArray(options.migrations)).toBe(true);
  });
});
