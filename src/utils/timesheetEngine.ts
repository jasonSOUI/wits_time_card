import {
  TASK_HOLIDAY,
  TASK_LEAVE,
  TASK_OVERTIME,
  VALID_END_HOURS,
  VALID_OVERTIME_END_HOURS,
  VALID_OVERTIME_START_HOURS,
  VALID_START_HOURS,
  VALID_WEEKEND_OVERTIME_END_HOURS,
  VALID_WEEKEND_OVERTIME_START_HOURS,
  WORK_SLOTS,
} from '../constants/taskCodes';
import type {
  CalendarDayState,
  DayOverride,
  DaySegment,
  OvertimeBlock,
  OvertimeMode,
  TaiwanCalendarDay,
  TimeOffBlock,
  TimesheetRow,
  TimesheetSummary,
  UserSettings,
} from '../types/timesheet';

export function formatDateKey(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function formatTaiwanCalendarDateKey(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}${mm}${dd}`;
}

/** 取得該日期的 ISO 星期幾：1 (週一) ~ 7 (週日) */
export function getIsoWeekday(year: number, month: number, day: number): number {
  const d = new Date(Date.UTC(year, month - 1, day));
  const jsDay = d.getUTCDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 7 : jsDay;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

/** 計算單一休假區間實際包含的工作時數（自動跳過 12:00~13:00 午休） */
export function calculateBlockHours(startHour: number, endHour: number): number {
  if (endHour <= startHour) return 0;
  let count = 0;
  for (const slot of WORK_SLOTS) {
    if (slot.start >= startHour && slot.end <= endHour) {
      count += 1;
    }
  }
  return count;
}

/** 檢核單日休假區間是否合法且無重疊 */
export function validateTimeOffBlocks(blocks: TimeOffBlock[]): {
  valid: boolean;
  error?: string;
} {
  const occupied = new Set<number>();

  for (const block of blocks) {
    if (!(VALID_START_HOURS as readonly number[]).includes(block.startHour)) {
      return { valid: false, error: `無效的開始時間：${formatHour(block.startHour)}` };
    }
    if (!(VALID_END_HOURS as readonly number[]).includes(block.endHour)) {
      return { valid: false, error: `無效的結束時間：${formatHour(block.endHour)}` };
    }
    if (block.endHour <= block.startHour) {
      return { valid: false, error: '結束時間必須晚於開始時間' };
    }

    const slots = WORK_SLOTS.filter(
      (slot) => slot.start >= block.startHour && slot.end <= block.endHour,
    );
    if (slots.length === 0) {
      return { valid: false, error: '所選時段不包含有效工時' };
    }

    for (const slot of slots) {
      if (occupied.has(slot.start)) {
        return {
          valid: false,
          error: `時段重疊（${formatHour(slot.start)}~${formatHour(slot.end)} 重複設定）`,
        };
      }
      occupied.add(slot.start);
    }
  }

  return { valid: true };
}

/** 檢核加班時段（工作日 18:00~24:00、週末 00:00~24:00，最小單位 1 小時，不可重疊） */
export function validateOvertimeBlocks(
  blocks: OvertimeBlock[],
  mode: Exclude<OvertimeMode, 'none'> = 'workday',
): {
  valid: boolean;
  error?: string;
} {
  const validStarts: readonly number[] =
    mode === 'weekend' ? VALID_WEEKEND_OVERTIME_START_HOURS : VALID_OVERTIME_START_HOURS;
  const validEnds: readonly number[] =
    mode === 'weekend' ? VALID_WEEKEND_OVERTIME_END_HOURS : VALID_OVERTIME_END_HOURS;

  const occupied = new Set<number>();

  for (const block of blocks) {
    if (!validStarts.includes(block.startHour)) {
      return { valid: false, error: `無效的加班開始時間：${formatHour(block.startHour)}` };
    }
    if (!validEnds.includes(block.endHour)) {
      return { valid: false, error: `無效的加班結束時間：${formatHour(block.endHour)}` };
    }
    if (block.endHour <= block.startHour) {
      return { valid: false, error: '加班結束時間必須晚於開始時間' };
    }

    for (let h = block.startHour; h < block.endHour; h++) {
      if (occupied.has(h)) {
        return {
          valid: false,
          error: `加班時段重疊（${formatHour(h)}~${formatHour(h + 1)} 重複設定）`,
        };
      }
      occupied.add(h);
    }
  }

  return { valid: true };
}

/** 計算加班時段切分（依時間排序，相鄰合併，描述為 加班{N}小時） */
export function computeOvertimeSegments(
  blocks: OvertimeBlock[],
  mode: Exclude<OvertimeMode, 'none'> = 'workday',
): DaySegment[] {
  const minHour = mode === 'weekend' ? 0 : 18;
  const maxHour = 24;
  const activeHours = new Set<number>();
  for (const b of blocks) {
    if (b.endHour <= b.startHour) continue;
    for (let h = Math.max(minHour, b.startHour); h < Math.min(maxHour, b.endHour); h++) {
      activeHours.add(h);
    }
  }

  const sorted = Array.from(activeHours).sort((a, b) => a - b);
  const grouped: { startHour: number; endHour: number; hours: number }[] = [];

  for (const h of sorted) {
    const prev = grouped[grouped.length - 1];
    if (prev && prev.endHour === h) {
      prev.endHour = h + 1;
      prev.hours += 1;
    } else {
      grouped.push({ startHour: h, endHour: h + 1, hours: 1 });
    }
  }

  return grouped.map((g) => ({
    kind: 'overtime',
    hours: g.hours,
    startHour: g.startHour,
    endHour: g.endHour,
    description: `加班${g.hours}小時`,
  }));
}

interface SlotState {
  start: number;
  end: number;
  kind: 'work' | 'holiday' | 'leave';
  blockId: string | null;
  customDescription: string;
}

/**
 * 8-Slot 時間軸切分演算法（規格 3.2）
 * 將每日 8 個工作小時槽依序套用休假區間，並合併相鄰且類型、備註相同的槽。
 * 數學保證：產出所有 segment 的 hours 加總必等於 8。
 */
export function computeDaySegments(blocks: TimeOffBlock[]): DaySegment[] {
  const slots: SlotState[] = WORK_SLOTS.map((s) => ({
    start: s.start,
    end: s.end,
    kind: 'work',
    blockId: null,
    customDescription: '',
  }));

  for (const block of blocks) {
    if (block.endHour <= block.startHour) continue;
    const kind = block.type === 'leave' ? 'leave' : 'holiday';
    const desc =
      block.type === 'leave'
        ? ''
        : (block.description?.trim() || '補假');

    for (const slot of slots) {
      if (slot.start >= block.startHour && slot.end <= block.endHour) {
        slot.kind = kind;
        slot.blockId = block.id;
        slot.customDescription = desc;
      }
    }
  }

  // 由早到晚依序合併相鄰且類型與備註相同的槽（11-12 與 13-14 視為相鄰）
  const grouped: {
    kind: 'work' | 'holiday' | 'leave';
    hours: number;
    startHour: number;
    endHour: number;
    customDescription: string;
  }[] = [];

  for (const slot of slots) {
    const prev = grouped[grouped.length - 1];
    const canMerge =
      prev &&
      prev.kind === slot.kind &&
      prev.customDescription === slot.customDescription;

    if (canMerge) {
      prev.hours += 1;
      prev.endHour = slot.end;
    } else {
      grouped.push({
        kind: slot.kind,
        hours: 1,
        startHour: slot.start,
        endHour: slot.end,
        customDescription: slot.customDescription,
      });
    }
  }

  return grouped.map((g) => ({
    kind: g.kind,
    hours: g.hours,
    startHour: g.startHour,
    endHour: g.endHour,
    description:
      g.kind === 'leave'
        ? `請假${g.hours}小時`
        : g.kind === 'holiday'
          ? g.customDescription || '補假'
          : '',
  }));
}

/** 建立整月每一天的計算狀態與最終 Excel 列資料 */
export function generateMonthTimesheet(
  year: number,
  month: number,
  calendarMap: Map<string, TaiwanCalendarDay>,
  overrides: Record<string, DayOverride>,
  settings: UserSettings,
): {
  days: CalendarDayState[];
  rows: TimesheetRow[];
  summary: TimesheetSummary;
} {
  const totalDays = getDaysInMonth(year, month);
  const days: CalendarDayState[] = [];
  const rows: TimesheetRow[] = [];

  let rowNo = 1;

  for (let day = 1; day <= totalDays; day++) {
    const dateKey = formatDateKey(year, month, day);
    const tcKey = formatTaiwanCalendarDateKey(year, month, day);
    const isoWeekday = getIsoWeekday(year, month, day);
    const isWeekend = isoWeekday >= 6;
    const tcDay = calendarMap.get(tcKey);

    // 補班日：週末但 TaiwanCalendar 標記 isHoliday === false
    const isMakeupWorkday = Boolean(isWeekend && tcDay && tcDay.isHoliday === false);
    // 國定假日：週一~週五且 TaiwanCalendar 標記 isHoliday === true
    const isNationalHoliday = Boolean(!isWeekend && tcDay && tcDay.isHoliday === true);
    const nationalHolidayName = isNationalHoliday
      ? tcDay?.description?.trim() || '國定假日'
      : '';

    const override = overrides[dateKey];
    const mode = override?.mode ?? 'default';

    let segments: DaySegment[] = [];
    let effectiveStatus: CalendarDayState['effectiveStatus'] = 'excluded';

    if (mode === 'exclude') {
      segments = [];
      effectiveStatus = 'excluded';
    } else if (mode === 'force_work') {
      segments = [{ kind: 'work', hours: 8, startHour: 9, endHour: 18, description: '' }];
      effectiveStatus = 'work';
    } else if (mode === 'custom_time_off' && override && override.blocks.length > 0) {
      segments = computeDaySegments(override.blocks);
      const hasWork = segments.some((s) => s.kind === 'work');
      const hasLeave = segments.some((s) => s.kind === 'leave');
      const hasHoliday = segments.some((s) => s.kind === 'holiday');

      if (hasLeave && hasHoliday) {
        effectiveStatus = 'mixed_time_off';
      } else if (hasLeave) {
        effectiveStatus = hasWork ? 'partial_leave' : 'leave';
      } else if (hasHoliday) {
        effectiveStatus = hasWork ? 'partial_special_holiday' : 'special_holiday';
      } else {
        effectiveStatus = 'work';
      }
    } else {
      // default 模式：依照 TaiwanCalendar 與平日/週末判定
      if (isNationalHoliday) {
        segments = [
          {
            kind: 'holiday',
            hours: 8,
            startHour: 9,
            endHour: 18,
            description: nationalHolidayName,
          },
        ];
        effectiveStatus = 'national_holiday';
      } else if (!isWeekend || isMakeupWorkday) {
        segments = [{ kind: 'work', hours: 8, startHour: 9, endHour: 18, description: '' }];
        effectiveStatus = 'work';
      } else {
        segments = [];
        effectiveStatus = 'excluded';
      }
    }

    // 加班模式判定：
    // - 工作日（非排除、非國定假日）：可設定下班後加班 18:00~24:00
    // - 週六、週日（非補班日且為預設排除狀態）：可設定全天加班 00:00~24:00
    // - 國定假日（未改回上班）或手動排除日：不開放加班
    let overtimeMode: OvertimeMode = 'none';
    if (effectiveStatus !== 'excluded' && effectiveStatus !== 'national_holiday') {
      overtimeMode = 'workday';
    } else if (isWeekend && effectiveStatus === 'excluded' && mode !== 'exclude') {
      overtimeMode = 'weekend';
    }

    const isWorkdayForOvertime = overtimeMode !== 'none';

    const overtimeSegments =
      overtimeMode !== 'none' &&
      override?.overtimeBlocks &&
      override.overtimeBlocks.length > 0
        ? computeOvertimeSegments(override.overtimeBlocks, overtimeMode)
        : [];

    const allSegments = [...segments, ...overtimeSegments];
    const overtimeHours = overtimeSegments.reduce((sum, s) => sum + s.hours, 0);
    const totalHours = allSegments.reduce((sum, s) => sum + s.hours, 0);

    days.push({
      dateKey,
      year,
      month,
      day,
      isoWeekday,
      isWeekend,
      isMakeupWorkday,
      isNationalHoliday,
      nationalHolidayName,
      isWorkdayForOvertime,
      overtimeMode,
      override,
      effectiveStatus,
      segments: allSegments,
      overtimeHours,
      totalHours,
    });

    // 轉為 Excel Entries 列
    for (const seg of allSegments) {
      const isLeave = seg.kind === 'leave';
      const isHoliday = seg.kind === 'holiday';
      const isOvertime = seg.kind === 'overtime';

      rows.push({
        no: rowNo++,
        dateKey,
        date: new Date(Date.UTC(year, month - 1, day)),
        isoWeekday,
        task: isLeave
          ? TASK_LEAVE
          : isHoliday
            ? TASK_HOLIDAY
            : isOvertime
              ? TASK_OVERTIME
              : settings.defaultTask,
        // 規格 3.4：只要類型為 O01_Leave，強制將 Project Code 與 SR # 輸出為空值；加班帶入預設 Project Code
        projectCode: isLeave ? '' : settings.defaultProjectCode,
        hours: seg.hours,
        srNumber: '',
        description: seg.description,
        kind: seg.kind,
      });
    }
  }

  const summary = computeSummary(days, rows);
  return { days, rows, summary };
}

export function computeSummary(
  days: CalendarDayState[],
  rows: TimesheetRow[],
): TimesheetSummary {
  const weekdayHours: [number, number, number, number, number, number, number] = [
    0, 0, 0, 0, 0, 0, 0,
  ];
  let workHours = 0;
  let leaveHours = 0;
  let holidayHours = 0;
  let overtimeHours = 0;

  for (const row of rows) {
    weekdayHours[row.isoWeekday - 1] += row.hours;
    if (row.kind === 'work') workHours += row.hours;
    else if (row.kind === 'leave') leaveHours += row.hours;
    else if (row.kind === 'overtime') overtimeHours += row.hours;
    else holidayHours += row.hours;
  }

  // 基準工作日數：只計入有 8h 正常班表／假日的日子（純週末加班不計入 8h 基準天數）
  const baseDaysList = days.filter((d) => d.totalHours - d.overtimeHours > 0);
  const includedDays = baseDaysList.length;
  const totalHours = workHours + leaveHours + holidayHours + overtimeHours;
  const isAllDaysValid8Hours =
    baseDaysList.every((d) => d.totalHours - d.overtimeHours === 8) &&
    totalHours - overtimeHours === includedDays * 8;

  return {
    weekdayHours,
    totalHours,
    includedDays,
    workHours,
    leaveHours,
    holidayHours,
    overtimeHours,
    isAllDaysValid8Hours,
  };
}
