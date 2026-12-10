import 'dotenv/config';
import { randomBytes } from 'node:crypto';

export interface AppConfig {
  port: number;
  databasePath: string;
  /** Mật khẩu đăng nhập từ biến môi trường (ưu tiên hơn mật khẩu lưu trong DB nếu có) */
  appPassword: string;
  sessionSecret: string;
  publicBaseUrl: string;
  zalo: {
    provider: string;
    appId: string;
    appSecret: string;
    oaId: string;
    accessToken: string;
    refreshToken: string;
  };
  nodeEnv: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: Number(env.PORT ?? 3000),
    databasePath: env.DATABASE_PATH ?? 'data/chu-nhiem.db',
    appPassword: env.APP_PASSWORD ?? '',
    sessionSecret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
    publicBaseUrl: env.PUBLIC_BASE_URL ?? 'http://localhost:5173',
    zalo: {
      provider: env.ZALO_PROVIDER ?? '',
      appId: env.ZALO_APP_ID ?? '',
      appSecret: env.ZALO_APP_SECRET ?? '',
      oaId: env.ZALO_OA_ID ?? '',
      accessToken: env.ZALO_OA_ACCESS_TOKEN ?? '',
      refreshToken: env.ZALO_OA_REFRESH_TOKEN ?? '',
    },
    nodeEnv: env.NODE_ENV ?? 'development',
  };
}
