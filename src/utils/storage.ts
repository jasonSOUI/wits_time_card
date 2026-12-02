import { DEFAULT_USER_SETTINGS } from '../constants/taskCodes';
import type { DayOverride, UserSettings } from '../types/timesheet';

const SETTINGS_KEY = 'timesheet_user_settings_v1';
const OVERRIDES_KEY = 'timesheet_day_overrides_v1';

export interface TimesheetBackupPayload {
  version: 1;
  exportedAt: string;
  settings: UserSettings;
  overrides: Record<string, DayOverride>;
}

export function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return normalizeSettings(parsed);
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

function normalizeSettings(parsed: Partial<UserSettings> | undefined): UserSettings {
  return {
    staffName:
      typeof parsed?.staffName === 'string' && parsed.staffName.trim()
        ? parsed.staffName
        : DEFAULT_USER_SETTINGS.staffName,
    defaultProjectCode:
      typeof parsed?.defaultProjectCode === 'string'
        ? parsed.defaultProjectCode
        : DEFAULT_USER_SETTINGS.defaultProjectCode,
    defaultTask:
      typeof parsed?.defaultTask === 'string' && parsed.defaultTask.trim()
        ? parsed.defaultTask
        : DEFAULT_USER_SETTINGS.defaultTask,
  };
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 忽略儲存錯誤
  }
}

export function loadDayOverrides(): Record<string, DayOverride> {
  try {
    const raw = localStorage.getItem(OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, DayOverride>;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveDayOverrides(overrides: Record<string, DayOverride>): void {
  try {
    localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {
    // 忽略儲存錯誤
  }
}

export function createBackupPayload(
  settings: UserSettings,
  overrides: Record<string, DayOverride>,
): TimesheetBackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: normalizeSettings(settings),
    overrides,
  };
}

const VALID_MODES = new Set(['default', 'force_work', 'exclude', 'custom_time_off']);

export function parseBackupJson(rawText: string): {
  settings: UserSettings;
  overrides: Record<string, DayOverride>;
  overrideCount: number;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('檔案不是有效的 JSON 格式');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('備份檔案結構無效');
  }

  const obj = parsed as Record<string, unknown>;
  if (!obj.settings && !obj.overrides) {
    throw new Error('備份檔案缺少 settings 或 overrides 資料');
  }

  const settings = normalizeSettings(
    obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
      ? (obj.settings as Partial<UserSettings>)
      : undefined,
  );

  const overrides: Record<string, DayOverride> = {};
  if (obj.overrides && typeof obj.overrides === 'object' && !Array.isArray(obj.overrides)) {
    for (const [dateKey, entry] of Object.entries(obj.overrides as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const e = entry as Partial<DayOverride>;
      if (typeof e.mode !== 'string' || !VALID_MODES.has(e.mode)) continue;
      overrides[dateKey] = {
        date: dateKey,
        mode: e.mode,
        blocks: Array.isArray(e.blocks) ? e.blocks : [],
        ...(Array.isArray(e.overtimeBlocks) && e.overtimeBlocks.length > 0
          ? { overtimeBlocks: e.overtimeBlocks }
          : {}),
      };
    }
  }

  return {
    settings,
    overrides,
    overrideCount: Object.keys(overrides).length,
  };
}

export function downloadBackupJson(
  settings: UserSettings,
  overrides: Record<string, DayOverride>,
): string {
  const payload = createBackupPayload(settings, overrides);
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const fileName = `timesheet-backup-${stamp}.json`;

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return fileName;
}
