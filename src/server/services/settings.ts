import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { settings } from '../db/schema';
import { nowIso, parseJson } from '../lib/util';
import type { AlertThresholds, Channel, PortalSettings, ThiDuaConfig } from '../../shared/types';

export const DEFAULT_ALERT_THRESHOLDS: AlertThresholds = {
  lowScore: 5,
  dangerScore: 3.5,
  absenceInfo: 10,
  absenceWarning: 20,
  absenceDanger: 30,
  absenceLimit: 45,
  unexcusedIn30Days: 3,
  violationsIn30Days: 3,
  sameViolationIn30Days: 2,
  conductPointsDrop: 30,
};
export const DEFAULT_THIDUA: ThiDuaConfig = { basePoints: 100, weekStartsOn: 1 };
export const DEFAULT_PORTAL: PortalSettings = {
  enabled: false,
  showSeating: true,
  showScores: true,
  showAttendance: true,
  showViolations: false,
  showFund: true,
  showAnnouncements: true,
  allowLeaveRequests: true,
  allowFeedback: true,
  welcomeMessage: '',
};

export interface ZaloOaSettings {
  appId: string;
  appSecret: string;
  oaId: string;
  accessToken: string;
  refreshToken: string;
  /** ISO thời điểm access token hết hạn */
  expiresAt: string | null;
  oaName: string | null;
  /** OA secret key (trang cài đặt webhook của OA) – dùng kiểm tra chữ ký X-ZEvent-Signature */
  oaSecretKey: string;
  /** Trạng thái OAuth đang chờ callback (PKCE) */
  oauthState: { state: string; codeVerifier: string; createdAt: string } | null;
}
export interface ZaloZnsSettings {
  enabled: boolean;
}
export interface SecuritySettings {
  passwordHash: string | null;
}

export const SETTING_KEYS = {
  alertThresholds: 'app.alertThresholds',
  thiDua: 'app.thiDua',
  zaloProvider: 'zalo.provider',
  zaloOa: 'zalo.oa',
  zaloZns: 'zalo.zns',
  security: 'app.security',
  portal: 'app.portal',
} as const;

export class SettingsService {
  constructor(private readonly db: Db) {}

  get<T>(key: string, fallback: T): T {
    const row = this.db.select().from(settings).where(eq(settings.key, key)).get();
    if (!row) return fallback;
    const parsed = parseJson<T | null>(row.value, null);
    if (parsed === null) return fallback;
    if (typeof fallback === 'object' && fallback !== null && !Array.isArray(fallback) && typeof parsed === 'object') {
      return { ...(fallback as object), ...(parsed as object) } as T;
    }
    return parsed;
  }

  set<T>(key: string, value: T): void {
    const text = JSON.stringify(value);
    this.db
      .insert(settings)
      .values({ key, value: text, updatedAt: nowIso() })
      .onConflictDoUpdate({ target: settings.key, set: { value: text, updatedAt: nowIso() } })
      .run();
  }

  patch<T extends object>(key: string, fallback: T, partial: Partial<T>): T {
    const next = { ...this.get(key, fallback), ...partial };
    this.set(key, next);
    return next;
  }

  alertThresholds(): AlertThresholds {
    return this.get(SETTING_KEYS.alertThresholds, DEFAULT_ALERT_THRESHOLDS);
  }
  thiDua(): ThiDuaConfig {
    return this.get(SETTING_KEYS.thiDua, DEFAULT_THIDUA);
  }
  zaloProvider(): Channel {
    const v = this.get<string>(SETTING_KEYS.zaloProvider, 'manual');
    return (['mock', 'manual', 'oa', 'zns'] as const).includes(v as Channel) ? (v as Channel) : 'manual';
  }
  zaloOa(): ZaloOaSettings {
    return this.get<ZaloOaSettings>(SETTING_KEYS.zaloOa, {
      appId: '',
      appSecret: '',
      oaId: '',
      accessToken: '',
      refreshToken: '',
      expiresAt: null,
      oaName: null,
      oaSecretKey: '',
      oauthState: null,
    });
  }
  zaloZns(): ZaloZnsSettings {
    return this.get<ZaloZnsSettings>(SETTING_KEYS.zaloZns, { enabled: false });
  }
  portal(): PortalSettings {
    return this.get(SETTING_KEYS.portal, DEFAULT_PORTAL);
  }
  security(): SecuritySettings {
    return this.get<SecuritySettings>(SETTING_KEYS.security, { passwordHash: null });
  }
}
