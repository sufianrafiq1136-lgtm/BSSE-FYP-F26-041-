import { INestApplication, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import { readAuthConfig } from '../auth/auth.config';

export function configureHttpApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const authConfig = readAuthConfig(config);

  const expressApp = app.getHttpAdapter().getInstance() as {
    disable?: (setting: string) => void;
  };
  expressApp.disable?.('x-powered-by');

  app.use(cookieParser());
  app.enableCors({
    origin: authConfig.corsOrigin,
    credentials: true,
  });
  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: '', method: RequestMethod.GET },
    ],
  });
}
