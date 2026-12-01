import ExcelJS from 'exceljs';
import type { TimesheetRow, TimesheetSummary, UserSettings } from '../types/timesheet';

const DATA_START_ROW = 9;

interface CellStyleTemplate {
  font?: Partial<ExcelJS.Font>;
  alignment?: Partial<ExcelJS.Alignment>;
  border?: Partial<ExcelJS.Borders>;
  fill?: ExcelJS.Fill;
  numFmt?: string;
}

function cloneObj<T>(val: T): T {
  if (val === undefined || val === null) return val;
  return JSON.parse(JSON.stringify(val)) as T;
}

export function buildExportFileName(year: number, month: number, staffName: string): string {
  const mm = String(month).padStart(2, '0');
  const cleanName = (staffName || 'User')
    .replace(/\s+/g, '')
    .replace(/[\\/:*?"<>|]/g, '');
  return `Timesheet_${year}_${mm}_${cleanName || 'User'}.xlsx`;
}

/**
 * 載入原公司範本並以動態資料寫回，完整保留 TaskCode、Entries、工作表1、
 * 樣式、欄寬、合併儲存格、公式與 Task_0911 資料驗證。
 */
export async function buildTimesheetWorkbookBuffer(
  templateBuffer: ArrayBuffer | Uint8Array,
  rows: TimesheetRow[],
  settings: UserSettings,
  summary: TimesheetSummary,
): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  const data = templateBuffer instanceof Uint8Array ? templateBuffer : new Uint8Array(templateBuffer);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await workbook.xlsx.load(data as any);

  // 0. 清理原範本殘留的孤兒外部連結名稱（dfdf/qq/S）與無效 FilterDatabase，
  //    僅保留 Task_0911，避免 Microsoft Excel 開檔時跳出「部分內容有問題」復原提示
  workbook.definedNames.model = [
    { name: 'Task_0911', ranges: ['TaskCode!$D$2:$D$33'] },
  ];

  // 修正所有工作表異常 DPI（原範本含 unsigned -1 = 4294967295）與註解 VML inset NaN 問題
  for (const ws of workbook.worksheets) {
    if (ws.pageSetup) {
      if (ws.pageSetup.horizontalDpi && ws.pageSetup.horizontalDpi > 65535) {
        delete ws.pageSetup.horizontalDpi;
      }
      if (ws.pageSetup.verticalDpi && ws.pageSetup.verticalDpi > 65535) {
        delete ws.pageSetup.verticalDpi;
      }
    }
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        const note = cell.note as
          | { margins?: { inset?: number[] }; texts?: unknown }
          | string
          | undefined;
        if (note && typeof note === 'object' && note.margins?.inset) {
          note.margins.inset = note.margins.inset.map((v) =>
            Number.isFinite(v) ? v : 0.13,
          );
        }
      });
    });
  }

  // 確保開啟時停留在 Entries（index 1）
  const entriesIndex = workbook.worksheets.findIndex((s) => s.name === 'Entries');
  const targetActiveTab = entriesIndex >= 0 ? entriesIndex : 1;
  if (workbook.views && workbook.views.length > 0) {
    workbook.views = workbook.views.map((v, idx) =>
      idx === 0 ? { ...v, activeTab: targetActiveTab } : v,
    );
  } else {
    workbook.views = [
      {
        x: 0,
        y: 0,
        width: 19380,
        height: 20970,
        firstSheet: 0,
        activeTab: targetActiveTab,
        visibility: 'visible',
      },
    ];
  }

  const sheet = workbook.getWorksheet('Entries');
  if (!sheet) {
    throw new Error('範本檔案缺少 Entries 頁籤');
  }

  // 1. 先從原範本第 9 列擷取標準列高與 A~L 欄樣式
  const templateRow = sheet.getRow(DATA_START_ROW);
  const templateRowHeight = templateRow.height ?? 15.75;
  const colStyles: Record<number, CellStyleTemplate> = {};

  for (let col = 1; col <= 12; col++) {
    const cell = templateRow.getCell(col);
    colStyles[col] = {
      font: cloneObj(cell.font),
      alignment: cloneObj(cell.alignment),
      border: cloneObj(cell.border),
      fill: cloneObj(cell.fill),
      numFmt: cell.numFmt,
    };
  }

  // 2. 更新表頭 Staff Name (K1) 與拉寬 Date 欄 (C) 避免兩位數日期顯示 ####
  sheet.getCell('K1').value = settings.staffName.trim() || 'Jason Huang';
  sheet.getColumn(3).width = 12;

  // 3. 清除原範本第 9 列以下的所有合併儲存格
  const existingMerges = Object.values(
    (sheet as unknown as { _merges?: Record<string, { model?: { top: number; left: number; bottom: number; right: number }; range?: string }> })._merges ?? {},
  );
  for (const m of existingMerges) {
    if (m.model && m.model.top >= DATA_START_ROW) {
      sheet.unMergeCells(m.model.top, m.model.left, m.model.bottom, m.model.right);
    }
  }

  // 4. 清除舊資料驗證與舊資料列（只針對原範本既有的資料列，避免額外建立空列）
  const wsInternal = sheet as unknown as {
    dataValidations?: { model: Record<string, ExcelJS.DataValidation> };
  };
  if (wsInternal.dataValidations) {
    wsInternal.dataValidations.model = {};
  }
  const originalRowCount = sheet.rowCount;
  for (let r = DATA_START_ROW; r <= originalRowCount; r++) {
    const row = sheet.getRow(r);
    for (let c = 1; c <= 12; c++) {
      const cell = row.getCell(c);
      cell.value = null;
      cell.border = {};
      cell.fill = { type: 'pattern', pattern: 'none' };
    }
  }

  // 5. 寫入新資料列（第 9 列起）
  const lastRow = rows.length > 0 ? DATA_START_ROW + rows.length - 1 : DATA_START_ROW;

  for (let i = 0; i < rows.length; i++) {
    const item = rows[i];
    const r = DATA_START_ROW + i;
    const excelRow = sheet.getRow(r);
    excelRow.height = templateRowHeight;

    // 合併 D{r}:F{r} 與 J{r}:L{r}
    sheet.mergeCells(r, 4, r, 6);
    sheet.mergeCells(r, 10, r, 12);

    // 套用每欄原始樣式
    for (let c = 1; c <= 12; c++) {
      const cell = excelRow.getCell(c);
      const st = colStyles[c];
      if (st.font) cell.font = cloneObj(st.font);
      if (st.alignment) cell.alignment = cloneObj(st.alignment);
      if (st.border) cell.border = cloneObj(st.border);
      if (st.fill) cell.fill = cloneObj(st.fill);
      if (st.numFmt) cell.numFmt = st.numFmt;
    }

    // 填入數值與公式
    excelRow.getCell(1).value = item.no; // A: No.
    excelRow.getCell(2).value = {
      formula: `WEEKDAY(C${r},2)`,
      result: item.isoWeekday,
    }; // B: Weekday

    const dateCell = excelRow.getCell(3);
    dateCell.value = item.date; // C: Date (UTC midnight)
    dateCell.numFmt = 'mm-dd-yy';

    const taskCell = excelRow.getCell(4);
    taskCell.value = item.task; // D:F: Task
    taskCell.dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['Task_0911'],
      showInputMessage: true,
      showErrorMessage: true,
    };

    const projectCell = excelRow.getCell(7);
    projectCell.value = item.projectCode ? item.projectCode : null; // G: Project Code
    projectCell.numFmt = '@';

    const timeCell = excelRow.getCell(8);
    timeCell.value = item.hours; // H: Time
    timeCell.numFmt = '0.0_ ';

    excelRow.getCell(9).value = null; // I: SR # (留白給使用者填)
    excelRow.getCell(10).value = item.description ? item.description : null; // J:L: Description
  }

  // 6. 更新第 6 列週統計公式（C6:I6 對應 Mon~Sun，J6 對應 Weekly Total）
  const weekdayCols = ['C', 'D', 'E', 'F', 'G', 'H', 'I'] as const;
  weekdayCols.forEach((colLetter, idx) => {
    const cell = sheet.getCell(`${colLetter}6`);
    const weekdayNum = idx + 1;
    cell.value =
      rows.length > 0
        ? {
            formula: `SUMIF($B$${DATA_START_ROW}:$B$${lastRow},${weekdayNum},$H$${DATA_START_ROW}:$H$${lastRow})`,
            result: summary.weekdayHours[idx],
          }
        : 0;
    cell.numFmt = '0.0_ ';
  });

  const totalCell = sheet.getCell('J6');
  totalCell.value = {
    formula: 'SUM(C6:I6)',
    result: summary.totalHours,
  };
  totalCell.numFmt = '0.0_ ';

  // 清除多餘舊列尾端
  if (sheet.rowCount > lastRow) {
    sheet.spliceRows(lastRow + 1, sheet.rowCount - lastRow);
  }

  // 強制 Excel 開啟時重算所有公式
  workbook.calcProperties.fullCalcOnLoad = true;

  const outBuffer = await workbook.xlsx.writeBuffer();
  return outBuffer instanceof ArrayBuffer
    ? outBuffer
    : (outBuffer as Uint8Array).buffer.slice(
        (outBuffer as Uint8Array).byteOffset,
        (outBuffer as Uint8Array).byteOffset + (outBuffer as Uint8Array).byteLength,
      );
}

/** 在瀏覽器中載入範本並觸發 .xlsx 下載 */
export async function downloadTimesheetExcel(
  year: number,
  month: number,
  rows: TimesheetRow[],
  settings: UserSettings,
  summary: TimesheetSummary,
): Promise<string> {
  const res = await fetch(`${import.meta.env.BASE_URL}template.xlsx`);
  if (!res.ok) {
    throw new Error('無法載入 Excel 範本檔（public/template.xlsx）');
  }
  const templateBuffer = await res.arrayBuffer();
  const outputBuffer = await buildTimesheetWorkbookBuffer(
    templateBuffer,
    rows,
    settings,
    summary,
  );

  const fileName = buildExportFileName(year, month, settings.staffName);
  const blob = new Blob([outputBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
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
