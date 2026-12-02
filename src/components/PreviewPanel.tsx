import { useId } from 'react';
import { Download, RotateCcw, FileSpreadsheet } from 'lucide-react';
import type { TimesheetRow, TimesheetSummary } from '../types/timesheet';

interface PreviewPanelProps {
  year: number;
  month: number;
  rows: TimesheetRow[];
  summary: TimesheetSummary;
  hasMonthOverrides: boolean;
  isExporting: boolean;
  onExport: () => void;
  onClearMonth: () => void;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatPreviewDate(dateKey: string): string {
  // dateKey = YYYY-MM-DD -> 預覽顯示 mm-dd（匯出 Excel 仍維持原 mm-dd-yy 日期格式）
  const [, m, d] = dateKey.split('-');
  return `${m}-${d}`;
}

export function PreviewPanel({
  year,
  month,
  rows,
  summary,
  hasMonthOverrides,
  isExporting,
  onExport,
  onClearMonth,
}: PreviewPanelProps) {
  const captionId = useId();

  return (
    <div className="flex flex-col rounded-2xl border border-[#E2E0D8] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
      {/* 標題與操作 */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F5C4D]/10 text-[#0F5C4D]">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#18181B]">
              即時 Excel 預覽
            </h2>
            <p className="text-xs text-[#71717A]">
              共 <span className="font-mono-num font-semibold text-[#18181B]">{rows.length}</span> 列 · 對應 Entries 第 9～{Math.max(9, 8 + rows.length)} 列
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasMonthOverrides && (
            <button
              type="button"
              onClick={onClearMonth}
              className="inline-flex items-center gap-1 rounded-xl border border-[#D4D2C8] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#52525B] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              清除本月設定
            </button>
          )}
          <button
            type="button"
            disabled={isExporting || rows.length === 0}
            onClick={onExport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F5C4D] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0B463B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {isExporting ? '產生中...' : '下載 .xlsx'}
          </button>
        </div>
      </div>

      {/* Excel 第 5~6 列：Mon ~ Sun 與 Weekly Total 統計條 */}
      <div className="mb-3 overflow-x-auto rounded-xl border border-[#D4D2C8]">
        <div className="grid min-w-[440px] grid-cols-8 text-center text-xs">
          {WEEKDAY_LABELS.map((label) => (
            <div
              key={label}
              className="border-r border-[#1F6E5E] bg-[#0F5C4D] py-1.5 font-semibold text-white"
            >
              {label}
            </div>
          ))}
          <div className="bg-[#0B463B] py-1.5 font-bold text-amber-200">
            Total
          </div>

          {summary.weekdayHours.map((hrs, idx) => (
            <div
              key={idx}
              className={`font-mono-num border-r border-[#E5E3DC] py-2 font-semibold ${
                hrs > 0 ? 'bg-white text-[#18181B]' : 'bg-[#FAF9F6] text-[#A1A1AA]'
              }`}
            >
              {hrs.toFixed(1)}
            </div>
          ))}
          <div className="font-mono-num bg-emerald-50/70 py-2 font-bold text-[#0F5C4D]">
            {summary.totalHours.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Excel 第 8 列起：Entries 預覽表格 */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="preview-table-wrapper rounded-xl border border-[#E2E0D8] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/30"
      >
        <table className="preview-table text-left text-xs">
          <caption id={captionId} className="sr-only">
            {year} 年 {month} 月 Timesheet Entries 預覽表格
          </caption>
          <thead>
            <tr className="bg-[#F3F2EE] text-[11px] font-semibold text-[#3F3F46]">
              <th scope="col" className="border-b border-[#D4D2C8] px-2 py-2 text-center w-10">
                No.
              </th>
              <th scope="col" className="border-b border-[#D4D2C8] px-2 py-2 whitespace-nowrap">
                Date
              </th>
              <th scope="col" className="border-b border-[#D4D2C8] px-2 py-2">
                Task
              </th>
              <th scope="col" className="border-b border-[#D4D2C8] px-2 py-2 whitespace-nowrap text-center">
                Project Code
              </th>
              <th scope="col" className="border-b border-[#D4D2C8] px-2 py-2 text-right whitespace-nowrap">
                Time
              </th>
              <th scope="col" className="border-b border-[#D4D2C8] px-2 py-2">
                Description
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEAE3]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-sm text-[#71717A]">
                  本月目前沒有任何列入的工作日
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const rowBg =
                  row.kind === 'leave'
                    ? 'bg-rose-50/60 hover:bg-rose-50'
                    : row.kind === 'holiday'
                      ? 'bg-amber-50/55 hover:bg-amber-50'
                      : row.kind === 'overtime'
                        ? 'bg-orange-50/65 hover:bg-orange-50'
                        : 'bg-white hover:bg-[#FAF9F6]';

                return (
                  <tr key={row.no} className={`transition-colors ${rowBg}`}>
                    <td className="font-mono-num px-2 py-2 text-center text-[#71717A]">
                      {row.no}
                    </td>
                    <td className="font-mono-num px-2 py-2 whitespace-nowrap font-medium text-[#18181B]">
                      {formatPreviewDate(row.dateKey)}
                    </td>
                    <td className="max-w-[180px] truncate px-2 py-2 text-[#18181B]" title={row.task}>
                      <span
                        className={
                          row.kind === 'leave'
                            ? 'font-semibold text-rose-700'
                            : row.kind === 'holiday'
                              ? 'font-semibold text-amber-800'
                              : row.kind === 'overtime'
                                ? 'font-semibold text-orange-700'
                                : 'text-[#3F3F46]'
                        }
                      >
                        {row.task}
                      </span>
                    </td>
                    <td className="font-mono-num px-2 py-2 text-center whitespace-nowrap">
                      {row.projectCode ? (
                        <span className="text-[#3F3F46]">{row.projectCode}</span>
                      ) : (
                        <span className="rounded bg-rose-100/80 px-1.5 py-0.5 text-[10px] font-medium text-rose-600">
                          空白
                        </span>
                      )}
                    </td>
                    <td className="font-mono-num px-2 py-2 text-right font-semibold text-[#18181B]">
                      {row.hours.toFixed(1)}
                    </td>
                    <td className="max-w-[140px] truncate px-2 py-2 text-[#3F3F46]" title={row.description}>
                      {row.description || (
                        <span className="text-[11px] text-[#A1A1AA]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-2.5 text-[11px] text-[#71717A]">
        提示：下載 Excel 後，所有 <code className="font-mono-num">SR #</code> 與上班日{' '}
        <code className="font-mono-num">Description</code> 留白供本機填寫；頁籤{' '}
        <code className="font-mono-num">TaskCode</code>、下拉選單與{' '}
        <code className="font-mono-num">SUMIF</code> 公式皆已自動對齊。
      </p>
    </div>
  );
}
