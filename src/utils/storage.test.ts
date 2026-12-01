import { describe, expect, it } from 'vitest';
import { createBackupPayload, parseBackupJson } from './storage';
import { DEFAULT_USER_SETTINGS } from '../constants/taskCodes';
import type { DayOverride } from '../types/timesheet';

describe('localStorage 備份匯出／匯入驗證 (storage)', () => {
  it('可正確序列化並還原個人設定與休假紀錄', () => {
    const settings = {
      staffName: 'Amy Lin',
      defaultProjectCode: '10PM99-A',
      defaultTask: 'E06_Code Review',
    };
    const overrides: Record<string, DayOverride> = {
      '2026-12-04': {
        date: '2026-12-04',
        mode: 'custom_time_off',
        blocks: [{ id: 'b1', type: 'leave', startHour: 9, endHour: 12 }],
      },
      '2026-12-25': {
        date: '2026-12-25',
        mode: 'force_work',
        blocks: [],
      },
    };

    const payload = createBackupPayload(settings, overrides);
    const restored = parseBackupJson(JSON.stringify(payload));

    expect(restored.settings).toEqual(settings);
    expect(restored.overrideCount).toBe(2);
    expect(restored.overrides['2026-12-04'].blocks).toHaveLength(1);
    expect(restored.overrides['2026-12-25'].mode).toBe('force_work');
  });

  it('格式錯誤或缺少必要欄位時拋出明確錯誤', () => {
    expect(() => parseBackupJson('not json')).toThrow('不是有效的 JSON');
    expect(() => parseBackupJson('[]')).toThrow('結構無效');
    expect(() => parseBackupJson('{"foo":"bar"}')).toThrow('缺少 settings 或 overrides');
  });

  it('缺少部分 settings 欄位時自動補齊預設值並忽略無效日期鍵值', () => {
    const raw = JSON.stringify({
      settings: { staffName: 'Test User' },
      overrides: {
        invalid_key: { date: 'invalid_key', mode: 'force_work', blocks: [] },
        '2026-12-10': { date: '2026-12-10', mode: 'exclude', blocks: [] },
      },
    });
    const restored = parseBackupJson(raw);
    expect(restored.settings.staffName).toBe('Test User');
    expect(restored.settings.defaultProjectCode).toBe(
      DEFAULT_USER_SETTINGS.defaultProjectCode,
    );
    expect(restored.overrideCount).toBe(1);
    expect(restored.overrides['2026-12-10'].mode).toBe('exclude');
  });
});
