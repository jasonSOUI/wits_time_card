import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  calculateBlockHours,
  computeDaySegments,
  computeOvertimeSegments,
  generateMonthTimesheet,
  validateOvertimeBlocks,
  validateTimeOffBlocks,
} from './timesheetEngine';
import {
  DEFAULT_USER_SETTINGS,
  TASK_HOLIDAY,
  TASK_LEAVE,
  TASK_OVERTIME,
} from '../constants/taskCodes';
import type { DayOverride, TaiwanCalendarDay, TimeOffBlock } from '../types/timesheet';

function loadCalendarMap(year: number): Map<string, TaiwanCalendarDay> {
  const filePath = resolve(process.cwd(), 'public', 'calendar', `${year}.json`);
  const list = JSON.parse(readFileSync(filePath, 'utf-8')) as TaiwanCalendarDay[];
  return new Map(list.map((d) => [d.date, d]));
}

describe('8-Slot 時間軸切分演算法 (computeDaySegments)', () => {
  it('正常上班（無休假）→ 1 列上班 8h', () => {
    const segs = computeDaySegments([]);
    expect(segs).toEqual([
      { kind: 'work', hours: 8, startHour: 9, endHour: 18, description: '' },
    ]);
  });

  it('請整天 09:00~18:00 → 1 列請假 8h（請假8小時）', () => {
    const segs = computeDaySegments([
      { id: '1', type: 'leave', startHour: 9, endHour: 18 },
    ]);
    expect(segs).toEqual([
      { kind: 'leave', hours: 8, startHour: 9, endHour: 18, description: '請假8小時' },
    ]);
  });

  it('請上午 09:00~12:00 → 2 列：① 請假 3h → ② 上班 5h', () => {
    const segs = computeDaySegments([
      { id: '1', type: 'leave', startHour: 9, endHour: 12 },
    ]);
    expect(segs).toEqual([
      { kind: 'leave', hours: 3, startHour: 9, endHour: 12, description: '請假3小時' },
      { kind: 'work', hours: 5, startHour: 13, endHour: 18, description: '' },
    ]);
  });

  it('請下午 13:00~18:00 → 2 列：① 上班 3h → ② 請假 5h', () => {
    const segs = computeDaySegments([
      { id: '1', type: 'leave', startHour: 13, endHour: 18 },
    ]);
    expect(segs).toEqual([
      { kind: 'work', hours: 3, startHour: 9, endHour: 12, description: '' },
      { kind: 'leave', hours: 5, startHour: 13, endHour: 18, description: '請假5小時' },
    ]);
  });

  it('跨午休請假 09:00~14:00 → 自動扣午休，① 請假 4h → ② 上班 4h', () => {
    expect(calculateBlockHours(9, 14)).toBe(4);
    const segs = computeDaySegments([
      { id: '1', type: 'leave', startHour: 9, endHour: 14 },
    ]);
    expect(segs).toEqual([
      { kind: 'leave', hours: 4, startHour: 9, endHour: 14, description: '請假4小時' },
      { kind: 'work', hours: 4, startHour: 14, endHour: 18, description: '' },
    ]);
  });

  it('請中間時段 10:00~12:00 → 3 列：① 上班 1h → ② 請假 2h → ③ 上班 5h', () => {
    const segs = computeDaySegments([
      { id: '1', type: 'leave', startHour: 10, endHour: 12 },
    ]);
    expect(segs).toEqual([
      { kind: 'work', hours: 1, startHour: 9, endHour: 10, description: '' },
      { kind: 'leave', hours: 2, startHour: 10, endHour: 12, description: '請假2小時' },
      { kind: 'work', hours: 5, startHour: 13, endHour: 18, description: '' },
    ]);
  });

  it('請下午中間 14:00~16:00 → 3 列：① 上班 4h → ② 請假 2h → ③ 上班 2h', () => {
    const segs = computeDaySegments([
      { id: '1', type: 'leave', startHour: 14, endHour: 16 },
    ]);
    expect(segs).toEqual([
      { kind: 'work', hours: 4, startHour: 9, endHour: 14, description: '' },
      { kind: 'leave', hours: 2, startHour: 14, endHour: 16, description: '請假2小時' },
      { kind: 'work', hours: 2, startHour: 16, endHour: 18, description: '' },
    ]);
  });

  it('整天颱風假 09:00~18:00 → 1 列 O02_Holiday 8h（備註：颱風假）', () => {
    const segs = computeDaySegments([
      { id: '1', type: 'special_holiday', startHour: 9, endHour: 18, description: '颱風假' },
    ]);
    expect(segs).toEqual([
      { kind: 'holiday', hours: 8, startHour: 9, endHour: 18, description: '颱風假' },
    ]);
  });

  it('下午半天颱風假 13:00~18:00 → 2 列：① 上班 3h → ② 颱風假 5h', () => {
    const segs = computeDaySegments([
      { id: '1', type: 'special_holiday', startHour: 13, endHour: 18, description: '颱風假' },
    ]);
    expect(segs).toEqual([
      { kind: 'work', hours: 3, startHour: 9, endHour: 12, description: '' },
      { kind: 'holiday', hours: 5, startHour: 13, endHour: 18, description: '颱風假' },
    ]);
  });

  it('同日多段休假（上午請假 09:00~11:00 + 下午颱風假 14:00~18:00）合計必為 8h', () => {
    const segs = computeDaySegments([
      { id: '1', type: 'leave', startHour: 9, endHour: 11 },
      { id: '2', type: 'special_holiday', startHour: 14, endHour: 18, description: '颱風假' },
    ]);
    expect(segs).toEqual([
      { kind: 'leave', hours: 2, startHour: 9, endHour: 11, description: '請假2小時' },
      { kind: 'work', hours: 2, startHour: 11, endHour: 14, description: '' },
      { kind: 'holiday', hours: 4, startHour: 14, endHour: 18, description: '颱風假' },
    ]);
    expect(segs.reduce((s, x) => s + x.hours, 0)).toBe(8);
  });
});

describe('時段檢核防呆 (validateTimeOffBlocks)', () => {
  it('禁止時間重疊', () => {
    const blocks: TimeOffBlock[] = [
      { id: '1', type: 'leave', startHour: 9, endHour: 14 },
      { id: '2', type: 'leave', startHour: 13, endHour: 16 },
    ];
    const result = validateTimeOffBlocks(blocks);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('重疊');
  });

  it('禁止開始時間為 12:00 或結束時間為 13:00', () => {
    expect(
      validateTimeOffBlocks([{ id: '1', type: 'leave', startHour: 12, endHour: 14 }]).valid,
    ).toBe(false);
    expect(
      validateTimeOffBlocks([{ id: '1', type: 'leave', startHour: 10, endHour: 13 }]).valid,
    ).toBe(false);
  });

  it('非重疊多段通過檢核', () => {
    const blocks: TimeOffBlock[] = [
      { id: '1', type: 'leave', startHour: 9, endHour: 11 },
      { id: '2', type: 'special_holiday', startHour: 15, endHour: 18, description: '補假' },
    ];
    expect(validateTimeOffBlocks(blocks)).toEqual({ valid: true });
  });
});

describe('整月產出與台灣行事曆整合 (generateMonthTimesheet)', () => {
  it('2026/10 自動帶入國定假日，且請假欄位保護清空 Project Code 與 SR #', () => {
    const cal2026 = loadCalendarMap(2026);
    const overrides: Record<string, DayOverride> = {
      '2026-10-05': {
        date: '2026-10-05',
        mode: 'custom_time_off',
        blocks: [{ id: 'b1', type: 'leave', startHour: 9, endHour: 12 }],
      },
    };

    const { days, rows, summary } = generateMonthTimesheet(
      2026,
      10,
      cal2026,
      overrides,
      DEFAULT_USER_SETTINGS,
    );

    // 確認所有國定假日都使用 O02_Holiday 與預設 Project Code
    const nationalHolidayDays = days.filter((d) => d.isNationalHoliday);
    expect(nationalHolidayDays.length).toBeGreaterThan(0);

    for (const hDay of nationalHolidayDays) {
      const hRows = rows.filter((r) => r.dateKey === hDay.dateKey);
      expect(hRows).toHaveLength(1);
      expect(hRows[0].task).toBe(TASK_HOLIDAY);
      expect(hRows[0].projectCode).toBe(DEFAULT_USER_SETTINGS.defaultProjectCode);
      expect(hRows[0].hours).toBe(8);
      expect(hRows[0].description.length).toBeGreaterThan(0);
    }

    // 確認 2026-10-05 拆為 2 列：請假 3h（Project Code 強制空白）→ 上班 5h
    const oct5Rows = rows.filter((r) => r.dateKey === '2026-10-05');
    expect(oct5Rows).toHaveLength(2);
    expect(oct5Rows[0].task).toBe(TASK_LEAVE);
    expect(oct5Rows[0].projectCode).toBe('');
    expect(oct5Rows[0].srNumber).toBe('');
    expect(oct5Rows[0].hours).toBe(3);
    expect(oct5Rows[0].description).toBe('請假3小時');

    expect(oct5Rows[1].task).toBe(DEFAULT_USER_SETTINGS.defaultTask);
    expect(oct5Rows[1].projectCode).toBe(DEFAULT_USER_SETTINGS.defaultProjectCode);
    expect(oct5Rows[1].hours).toBe(5);

    // 流水號連續遞增
    expect(rows.map((r) => r.no)).toEqual(rows.map((_, i) => i + 1));

    // 總工時檢核
    expect(summary.isAllDaysValid8Hours).toBe(true);
    expect(summary.totalHours).toBe(summary.includedDays * 8);
  });

  it('國定假日可手動覆寫為正常上班 (force_work)，補班日可納入或排除', () => {
    const calMap = new Map<string, TaiwanCalendarDay>([
      ['20261225', { date: '20261225', week: '五', isHoliday: true, description: '行憲紀念日' }],
      ['20261226', { date: '20261226', week: '六', isHoliday: false, description: '補行上班' }],
    ]);

    // 1. 預設狀態：12/25 國定假日、12/26 補班日納入
    const defaultRes = generateMonthTimesheet(2026, 12, calMap, {}, DEFAULT_USER_SETTINGS);
    const dec25Default = defaultRes.rows.filter((r) => r.dateKey === '2026-12-25');
    const dec26Default = defaultRes.rows.filter((r) => r.dateKey === '2026-12-26');
    expect(dec25Default[0].task).toBe(TASK_HOLIDAY);
    expect(dec25Default[0].description).toBe('行憲紀念日');
    expect(dec26Default).toHaveLength(1);
    expect(dec26Default[0].task).toBe(DEFAULT_USER_SETTINGS.defaultTask);

    // 2. 人工覆寫：12/25 改正常上班、12/26 取消排除
    const overriddenRes = generateMonthTimesheet(
      2026,
      12,
      calMap,
      {
        '2026-12-25': { date: '2026-12-25', mode: 'force_work', blocks: [] },
        '2026-12-26': { date: '2026-12-26', mode: 'exclude', blocks: [] },
      },
      DEFAULT_USER_SETTINGS,
    );
    const dec25Override = overriddenRes.rows.filter((r) => r.dateKey === '2026-12-25');
    const dec26Override = overriddenRes.rows.filter((r) => r.dateKey === '2026-12-26');
    expect(dec25Override[0].task).toBe(DEFAULT_USER_SETTINGS.defaultTask);
    expect(dec25Override[0].description).toBe('');
    expect(dec26Override).toHaveLength(0);
  });
});

describe('工作日加班時段 (E07_Overtime)', () => {
  it('檢核僅允許 18:00~24:00 整點且禁止重疊', () => {
    expect(validateOvertimeBlocks([{ id: '1', startHour: 18, endHour: 20 }])).toEqual({
      valid: true,
    });
    expect(validateOvertimeBlocks([{ id: '1', startHour: 17, endHour: 20 }]).valid).toBe(
      false,
    );
    expect(validateOvertimeBlocks([{ id: '1', startHour: 20, endHour: 25 }]).valid).toBe(
      false,
    );
    expect(
      validateOvertimeBlocks([
        { id: '1', startHour: 18, endHour: 21 },
        { id: '2', startHour: 20, endHour: 22 },
      ]).valid,
    ).toBe(false);
  });

  it('相鄰加班時段自動合併，輸出 加班{N}小時', () => {
    const segs = computeOvertimeSegments([
      { id: '1', startHour: 18, endHour: 19 },
      { id: '2', startHour: 19, endHour: 20 },
    ]);
    expect(segs).toEqual([
      { kind: 'overtime', hours: 2, startHour: 18, endHour: 20, description: '加班2小時' },
    ]);
  });

  it('工作日加班產出 E07_Overtime、帶入預設 Project Code，且假日不套用加班', () => {
    const calMap = new Map<string, TaiwanCalendarDay>([
      ['20261225', { date: '20261225', week: '五', isHoliday: true, description: '行憲紀念日' }],
    ]);

    const overrides: Record<string, DayOverride> = {
      '2026-12-03': {
        date: '2026-12-03',
        mode: 'default',
        blocks: [],
        overtimeBlocks: [{ id: 'ot1', startHour: 18, endHour: 20 }],
      },
      // 國定假日即使有殘留 overtimeBlocks，第一版也不應產出加班
      '2026-12-25': {
        date: '2026-12-25',
        mode: 'default',
        blocks: [],
        overtimeBlocks: [{ id: 'ot2', startHour: 18, endHour: 20 }],
      },
    };

    const { days, rows, summary } = generateMonthTimesheet(
      2026,
      12,
      calMap,
      overrides,
      DEFAULT_USER_SETTINGS,
    );

    const dec3Rows = rows.filter((r) => r.dateKey === '2026-12-03');
    expect(dec3Rows).toHaveLength(2);
    expect(dec3Rows[0].task).toBe(DEFAULT_USER_SETTINGS.defaultTask);
    expect(dec3Rows[0].hours).toBe(8);
    expect(dec3Rows[1].task).toBe(TASK_OVERTIME);
    expect(dec3Rows[1].projectCode).toBe(DEFAULT_USER_SETTINGS.defaultProjectCode);
    expect(dec3Rows[1].hours).toBe(2);
    expect(dec3Rows[1].description).toBe('加班2小時');

    // 12/25 國定假日不可套用加班
    const dec25Day = days.find((d) => d.dateKey === '2026-12-25')!;
    expect(dec25Day.isWorkdayForOvertime).toBe(false);
    const dec25Rows = rows.filter((r) => r.dateKey === '2026-12-25');
    expect(dec25Rows).toHaveLength(1);
    expect(dec25Rows[0].task).toBe(TASK_HOLIDAY);

    expect(summary.overtimeHours).toBe(2);
    expect(summary.totalHours).toBe(summary.includedDays * 8 + 2);
    expect(summary.isAllDaysValid8Hours).toBe(true);
  });

  it('週六與週日支援 00:00~24:00 加班，僅產出 E07_Overtime 列且不計入 8h 基準工作日數', () => {
    // 2026-12-05 (六)、2026-12-06 (日)
    expect(
      validateOvertimeBlocks([{ id: 'w1', startHour: 0, endHour: 4 }], 'weekend'),
    ).toEqual({ valid: true });
    expect(
      validateOvertimeBlocks([{ id: 'w2', startHour: 0, endHour: 24 }], 'weekend'),
    ).toEqual({ valid: true });

    const calMap = new Map<string, TaiwanCalendarDay>();
    const overrides: Record<string, DayOverride> = {
      '2026-12-05': {
        date: '2026-12-05',
        mode: 'default',
        blocks: [],
        overtimeBlocks: [{ id: 'sat1', startHour: 0, endHour: 4 }],
      },
      '2026-12-06': {
        date: '2026-12-06',
        mode: 'default',
        blocks: [],
        overtimeBlocks: [{ id: 'sun1', startHour: 9, endHour: 17 }],
      },
    };

    const { days, rows, summary } = generateMonthTimesheet(
      2026,
      12,
      calMap,
      overrides,
      DEFAULT_USER_SETTINGS,
    );

    const satDay = days.find((d) => d.dateKey === '2026-12-05')!;
    const sunDay = days.find((d) => d.dateKey === '2026-12-06')!;
    expect(satDay.overtimeMode).toBe('weekend');
    expect(sunDay.overtimeMode).toBe('weekend');

    const satRows = rows.filter((r) => r.dateKey === '2026-12-05');
    expect(satRows).toHaveLength(1);
    expect(satRows[0].task).toBe(TASK_OVERTIME);
    expect(satRows[0].projectCode).toBe(DEFAULT_USER_SETTINGS.defaultProjectCode);
    expect(satRows[0].hours).toBe(4);
    expect(satRows[0].description).toBe('加班4小時');

    const sunRows = rows.filter((r) => r.dateKey === '2026-12-06');
    expect(sunRows).toHaveLength(1);
    expect(sunRows[0].hours).toBe(8);
    expect(sunRows[0].description).toBe('加班8小時');

    // 週六 (idx 5) 與週日 (idx 6) 統計正確，且基準工作日數維持 23 天
    expect(summary.weekdayHours[5]).toBe(4);
    expect(summary.weekdayHours[6]).toBe(8);
    expect(summary.includedDays).toBe(23);
    expect(summary.overtimeHours).toBe(12);
    expect(summary.totalHours).toBe(23 * 8 + 12);
    expect(summary.isAllDaysValid8Hours).toBe(true);
  });
});
