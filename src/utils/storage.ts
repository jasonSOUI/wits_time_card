import { DEFAULT_USER_SETTINGS } from '../constants/taskCodes';
import type { DayOverride, UserSettings } from '../types/timesheet';

const SETTINGS_KEY = 'timesheet_user_settings_v1';
const OVERRIDES_KEY = 'timesheet_day_overrides_v1';

export function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      staffName:
        typeof parsed.staffName === 'string' && parsed.staffName.trim()
          ? parsed.staffName
          : DEFAULT_USER_SETTINGS.staffName,
      defaultProjectCode:
        typeof parsed.defaultProjectCode === 'string'
          ? parsed.defaultProjectCode
          : DEFAULT_USER_SETTINGS.defaultProjectCode,
      defaultTask:
        typeof parsed.defaultTask === 'string' && parsed.defaultTask.trim()
          ? parsed.defaultTask
          : DEFAULT_USER_SETTINGS.defaultTask,
    };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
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
