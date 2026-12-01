import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ExcelJS from 'exceljs';
import { buildExportFileName, buildTimesheetWorkbookBuffer } from './excelExporter';
import { generateMonthTimesheet } from './timesheetEngine';
import { DEFAULT_USER_SETTINGS, TASK_LEAVE } from '../constants/taskCodes';
import type { DayOverride, TaiwanCalendarDay } from '../types/timesheet';

function loadCalendarMap(year: number): Map<string, TaiwanCalendarDay> {
  const filePath = resolve(process.cwd(), 'public', 'calendar', `${year}.json`);
  const list = JSON.parse(readFileSync(filePath, 'utf-8')) as TaiwanCalendarDay[];
  return new Map(list.map((d) => [d.date, d]));
}

describe('ExcelJS 匯出還原驗證 (excelExporter)', () => {
  it('檔名規則正確移除空白與非法字元', () => {
    expect(buildExportFileName(2026, 12, 'Jason Huang')).toBe(
      'Timesheet_2026_12_JasonHuang.xlsx',
    );
    expect(buildExportFileName(2026, 3, 'Amy  Lin')).toBe(
      'Timesheet_2026_03_AmyLin.xlsx',
    );
  });

  it('產出的 .xlsx 完整保留 3 頁籤、Active Sheet、公式、合併儲存格與 Task_0911 下拉驗證', async () => {
    const templatePath = resolve(process.cwd(), 'public', 'template.xlsx');
    const templateBuf = readFileSync(templatePath);
    const cal2026 = loadCalendarMap(2026);

    const overrides: Record<string, DayOverride> = {
      '2026-12-03': {
        date: '2026-12-03',
        mode: 'custom_time_off',
        blocks: [{ id: '1', type: 'leave', startHour: 10, endHour: 12 }], // 拆 3 列，總列數超過原範本
      },
      '2026-12-15': {
        date: '2026-12-15',
        mode: 'custom_time_off',
        blocks: [{ id: '2', type: 'special_holiday', startHour: 13, endHour: 18, description: '颱風假' }],
      },
    };

    const settings = {
      ...DEFAULT_USER_SETTINGS,
      staffName: 'Jason Huang',
    };

    const { rows, summary } = generateMonthTimesheet(2026, 12, cal2026, overrides, settings);
    const outBuf = await buildTimesheetWorkbookBuffer(templateBuf, rows, settings, summary);

    // 重新讀回驗證
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(outBuf);

    // 1. 三個頁籤完整存在且順序正確
    expect(wb.worksheets.map((s) => s.name)).toEqual(['TaskCode', 'Entries', '工作表1']);

    // 2. Active Sheet 為 Entries (index 1)
    expect(wb.views[0]?.activeTab).toBe(1);

    const entries = wb.getWorksheet('Entries')!;
    const lastRow = 8 + rows.length;

    // 3. K1 Staff Name 與 C 欄 (Date) 寬度足夠顯示 YYYY/MM/DD
    expect(entries.getCell('K1').value).toBe('Jason Huang');
    expect(entries.getColumn(3).width).toBeGreaterThanOrEqual(12);

    // 4. 第 6 列 SUMIF 公式範圍精準對齊 lastRow
    const expectedCols = ['C', 'D', 'E', 'F', 'G', 'H', 'I'];
    expectedCols.forEach((col, idx) => {
      const val = entries.getCell(`${col}6`).value as ExcelJS.CellFormulaValue;
      expect(val.formula).toBe(`SUMIF($B$9:$B$${lastRow},${idx + 1},$H$9:$H$${lastRow})`);
      expect(val.result ?? 0).toBe(summary.weekdayHours[idx]);
    });

    // 4.1 確認 Task_0911 名稱定義完整保留，且無孤兒外部連結名稱
    expect(wb.definedNames.getRanges('Task_0911').ranges).toContain('TaskCode!$D$2:$D$33');
    expect(wb.definedNames.model.map((m) => m.name)).toEqual(['Task_0911']);

    // 4.2 確認註解 VML inset 不含 NaN
    const i8Note = entries.getCell('I8').note as { margins?: { inset?: number[] } } | undefined;
    if (i8Note?.margins?.inset) {
      expect(i8Note.margins.inset.every((n) => Number.isFinite(n))).toBe(true);
    }

    const totalVal = entries.getCell('J6').value as ExcelJS.CellFormulaValue;
    expect(totalVal.formula).toBe('SUM(C6:I6)');
    expect(totalVal.result).toBe(summary.totalHours);

    // 5. 逐列檢查流水號、WEEKDAY 公式、日期格式、Task 下拉驗證、合併儲存格、請假清空 Project Code
    const merges = (entries as unknown as { _merges: Record<string, unknown> })._merges;
    for (let i = 0; i < rows.length; i++) {
      const r = 9 + i;
      const src = rows[i];

      expect(entries.getCell(`A${r}`).value).toBe(i + 1);
      const bVal = entries.getCell(`B${r}`).value as ExcelJS.CellFormulaValue;
      expect(bVal.formula).toBe(`WEEKDAY(C${r},2)`);
      expect(entries.getCell(`C${r}`).numFmt).toBe('mm-dd-yy');

      const dCell = entries.getCell(`D${r}`);
      expect(dCell.value).toBe(src.task);
      expect(dCell.dataValidation?.type).toBe('list');
      expect(dCell.dataValidation?.formulae).toEqual(['Task_0911']);

      // 合併儲存格檢查
      expect(merges[`D${r}`]).toBeDefined();
      expect(merges[`J${r}`]).toBeDefined();

      if (src.task === TASK_LEAVE) {
        expect(entries.getCell(`G${r}`).value).toBeNull();
        expect(entries.getCell(`I${r}`).value).toBeNull();
      } else {
        expect(entries.getCell(`G${r}`).value).toBe(settings.defaultProjectCode);
      }

      expect(entries.getCell(`H${r}`).value).toBe(src.hours);
      expect(entries.getCell(`H${r}`).numFmt).toBe('0.0_ ');
    }

    // 6. 確認無多餘殘留列
    expect(entries.rowCount).toBe(lastRow);
  });
});
