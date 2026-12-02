/** 個人／團隊可調整設定（持久化於 localStorage） */
export interface UserSettings {
  staffName: string;          // 預設 "Jason Huang"（寫入 Entries!K1 與檔名）
  defaultProjectCode: string; // 預設 "09PM16-P"
  defaultTask: string;        // 預設 "E03_Coding and Perform SIT Plan"
}

/** 來自 TaiwanCalendar 的單日行事曆資料 */
export interface TaiwanCalendarDay {
  date: string;        // "YYYYMMDD"
  week: string;        // "一" ~ "日"
  isHoliday: boolean;  // true=放假（含週末與國定假日）；false=上班（含補班日）
  description: string; // 假日名稱，如 "行憲紀念日"、""
}

/** 單一休假時段（1 小時整點為單位） */
export type TimeOffType = 'leave' | 'special_holiday';

export interface TimeOffBlock {
  id: string;
  type: TimeOffType;    // 'leave' -> O01_Leave; 'special_holiday' -> O02_Holiday
  startHour: number;    // 9, 10, 11, 13, 14, 15, 16, 17
  endHour: number;      // 10, 11, 12, 14, 15, 16, 17, 18 (且 endHour > startHour)
  description?: string; // leave 預設由時數自動生成 "請假{N}小時"；special_holiday 如 "颱風假"/"補假"
}

/** 工作日下班後加班時段（18:00 ~ 24:00，1 小時整點為單位） */
export interface OvertimeBlock {
  id: string;
  startHour: number;    // 18, 19, 20, 21, 22, 23
  endHour: number;      // 19, 20, 21, 22, 23, 24 (且 endHour > startHour)
}

/** 使用者針對特定日期的手動覆寫設定（依 "YYYY-MM-DD" 儲存） */
export type DayModeOverride =
  | 'default'         // 跟隨 TaiwanCalendar 與平日／週末預設規則
  | 'force_work'      // 強制改為正常上班（例如取消系統自動帶入的國定假日，或週末加班納入）
  | 'exclude'         // 強制排除不列入（例如取消補班日）
  | 'custom_time_off'; // 依 blocks 套用請假／颱風假／補假

export interface DayOverride {
  date: string;                    // "YYYY-MM-DD"
  mode: DayModeOverride;
  blocks: TimeOffBlock[];          // 當 mode === 'custom_time_off' 時生效
  overtimeBlocks?: OvertimeBlock[]; // 工作日下班後加班時段（E07_Overtime）
}

/** 單日時間軸切分後的片段 */
export interface DaySegment {
  kind: 'work' | 'holiday' | 'leave' | 'overtime';
  hours: number;
  startHour: number;
  endHour: number;
  description: string;
}

/** 加班可選模式：工作日下班後 (18~24)、週末全天 (00~24)、或不開放 */
export type OvertimeMode = 'none' | 'workday' | 'weekend';

/** 月曆單日完整計算狀態 */
export interface CalendarDayState {
  dateKey: string;              // "YYYY-MM-DD"
  year: number;
  month: number;                // 1..12
  day: number;                  // 1..31
  isoWeekday: number;           // 1 (Mon) .. 7 (Sun)
  isWeekend: boolean;
  isMakeupWorkday: boolean;     // 週六/週日但政府公告補班
  isNationalHoliday: boolean;   // 平日且政府公告國定假日/補假
  nationalHolidayName: string;  // TaiwanCalendar 原始假日名稱
  isWorkdayForOvertime: boolean; // 是否允許設定加班（工作日或週末）
  overtimeMode: OvertimeMode;    // 'workday' (18~24) | 'weekend' (00~24) | 'none'
  override?: DayOverride;
  effectiveStatus: 'work' | 'national_holiday' | 'leave' | 'partial_leave' | 'special_holiday' | 'partial_special_holiday' | 'mixed_time_off' | 'excluded';
  segments: DaySegment[];
  overtimeHours: number;
  totalHours: number;
}

/** 最終對應到 Excel Entries 頁籤的單列資料 */
export interface TimesheetRow {
  no: number;           // A 欄流水號（從 1 連續遞增）
  dateKey: string;      // "YYYY-MM-DD"
  date: Date;           // C 欄日期（UTC 午夜，避免時區偏移）
  isoWeekday: number;   // 1..7，對應 B 欄 WEEKDAY(C{r}, 2)
  task: string;         // D:F 欄 Task
  projectCode: string;  // G 欄 Project Code（請假為 ""）
  hours: number;        // H 欄 Time
  srNumber: string;     // I 欄 SR #（固定 "" 留給使用者填）
  description: string;  // J:L 欄 Description
  kind: 'work' | 'holiday' | 'leave' | 'overtime'; // 供前端預覽著色用
}

/** 週一～週日統計與月度摘要 */
export interface TimesheetSummary {
  weekdayHours: [number, number, number, number, number, number, number]; // Mon..Sun
  totalHours: number;
  includedDays: number;
  workHours: number;
  leaveHours: number;
  holidayHours: number;
  overtimeHours: number;
  isAllDaysValid8Hours: boolean;
}

export type CalendarDataSource = 'bundled' | 'cdn' | 'cache' | 'fallback';
