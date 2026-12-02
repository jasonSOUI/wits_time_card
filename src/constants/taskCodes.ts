import type { UserSettings } from '../types/timesheet';

export const TASK_LEAVE = 'O01_Leave';
export const TASK_HOLIDAY = 'O02_Holiday';
export const TASK_OVERTIME = 'E07_Overtime';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  staffName: 'Jason Huang',
  defaultProjectCode: '09PM16-P',
  defaultTask: 'E03_Coding and Perform SIT Plan',
};

/** 與範本 Excel TaskCode!$D$2:$D$33 完全一致的任務代碼清單（目前僅啟用 E03，其餘先註解保留供日後開啟） */
export const TASK_CODES: readonly string[] = [
  // 'N01_Activities/Meeting of Department/Company',
  // 'N02_Prepare and Review Rules and Terms',
  // 'N03_Performance Review',
  // 'N04_Administration',
  // 'A01_Prepare/Review Feasibility Study/Enhancement Cycle/Project/New Product',
  // 'A02_問題咨詢',
  // 'E01_Prepare and Review BRD',
  // 'E02_Prepare and Review Technical Spec',
  'E03_Coding and Perform SIT Plan',
  // 'E04_UAT Support',
  // 'E05_Prepare PR or SPRR',
  // 'E06_Code Review',
  // 'E07_Overtime',
  // 'O01_Leave',
  // 'O02_Holiday',
  // 'L01_Incident Report',
  // 'L02_PIS',
  // 'L03_URDC',
  // 'L04_線上問題排除',
  // 'B01_Prepare/Review Feasibility Study',
  // 'B02_Prepare/Review  RFP',
  // 'B03_Vendor Selection',
  // 'B04_Review Contract/SOW',
  // 'B05_Prepare/Review  ACR',
  // 'B06_Prepare/Review Project Plan',
  // 'B07_Budget Control',
  // 'B08_Issue Log Follow up',
  // 'B09_Prepare/Review Project Status Report',
  // 'B10_Prepare/Review PSC Report',
  // 'B11_Launch Monitor & Control',
  // 'M01_Professional Training',
  // 'M02_Orientation',
] as const;

/** 標準上班時間軸：8 個 1 小時槽（自動排除 12:00~13:00 午休） */
export const WORK_SLOTS: readonly { start: number; end: number }[] = [
  { start: 9, end: 10 },
  { start: 10, end: 11 },
  { start: 11, end: 12 },
  { start: 13, end: 14 },
  { start: 14, end: 15 },
  { start: 15, end: 16 },
  { start: 16, end: 17 },
  { start: 17, end: 18 },
] as const;

/** 可選開始時間（排除 12:00） */
export const VALID_START_HOURS = [9, 10, 11, 13, 14, 15, 16, 17] as const;

/** 可選結束時間（排除 13:00） */
export const VALID_END_HOURS = [10, 11, 12, 14, 15, 16, 17, 18] as const;

/** 工作日下班後加班時段（18:00 ~ 24:00，最小單位 1 小時） */
export const VALID_OVERTIME_START_HOURS = [18, 19, 20, 21, 22, 23] as const;
export const VALID_OVERTIME_END_HOURS = [19, 20, 21, 22, 23, 24] as const;

/** 週末（週六、週日）加班時段（00:00 ~ 24:00，最小單位 1 小時） */
export const VALID_WEEKEND_OVERTIME_START_HOURS = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
] as const;
export const VALID_WEEKEND_OVERTIME_END_HOURS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
] as const;
