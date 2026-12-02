import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
} from 'lucide-react';
import { CalendarGrid } from './components/CalendarGrid';
import { DayEditModal } from './components/DayEditModal';
import { PreviewPanel } from './components/PreviewPanel';
import { SettingsBar } from './components/SettingsBar';
import type {
  CalendarDataSource,
  CalendarDayState,
  DayOverride,
  TaiwanCalendarDay,
  UserSettings,
} from './types/timesheet';
import { loadTaiwanCalendar } from './utils/calendar';
import { downloadTimesheetExcel } from './utils/excelExporter';
import {
  downloadBackupJson,
  loadDayOverrides,
  loadUserSettings,
  parseBackupJson,
  saveDayOverrides,
  saveUserSettings,
} from './utils/storage';
import { generateMonthTimesheet } from './utils/timesheetEngine';

const SOURCE_LABELS: Record<CalendarDataSource, string> = {
  bundled: '內建行事曆',
  cache: '本機快取',
  cdn: '線上最新',
  fallback: '僅排除六日',
};

export default function App() {
  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useState<number>(today.getFullYear());
  const [month, setMonth] = useState<number>(today.getMonth() + 1);

  const [settings, setSettings] = useState<UserSettings>(() => loadUserSettings());
  const [overrides, setOverrides] = useState<Record<string, DayOverride>>(() =>
    loadDayOverrides(),
  );

  const [calendarMap, setCalendarMap] = useState<Map<string, TaiwanCalendarDay>>(
    () => new Map(),
  );
  const [calendarSource, setCalendarSource] = useState<CalendarDataSource>('bundled');
  const [calendarNotice, setCalendarNotice] = useState<string | null>(null);
  const [isLoadingCalendar, setIsLoadingCalendar] = useState<boolean>(false);

  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // 持久化設定
  useEffect(() => {
    saveUserSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveDayOverrides(overrides);
  }, [overrides]);

  // 載入指定年份的台灣行事曆
  const fetchCalendar = useCallback(
    async (targetYear: number, forceOnline = false) => {
      setIsLoadingCalendar(true);
      setCalendarNotice(null);
      try {
        const result = await loadTaiwanCalendar(targetYear, { forceOnline });
        setCalendarMap(result.days);
        setCalendarSource(result.source);
        if (result.errorMessage) {
          setCalendarNotice(result.errorMessage);
        }
      } finally {
        setIsLoadingCalendar(false);
      }
    },
    [],
  );

  useEffect(() => {
    fetchCalendar(year, false);
  }, [year, fetchCalendar]);

  // 計算當月每一天與 Excel 預覽列
  const { days, rows, summary } = useMemo(
    () => generateMonthTimesheet(year, month, calendarMap, overrides, settings),
    [year, month, calendarMap, overrides, settings],
  );

  const selectedDay: CalendarDayState | null = useMemo(
    () => (selectedDateKey ? days.find((d) => d.dateKey === selectedDateKey) ?? null : null),
    [days, selectedDateKey],
  );

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;
  const hasMonthOverrides = useMemo(
    () => Object.keys(overrides).some((k) => k.startsWith(monthPrefix)),
    [overrides, monthPrefix],
  );

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const handlePrevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const handleResetToCurrentMonth = () => {
    setYear(today.getFullYear());
    setMonth(today.getMonth() + 1);
  };

  const handleSaveDayOverride = useCallback(
    (dateKey: string, override: DayOverride | null) => {
      setOverrides((prev) => {
        const next = { ...prev };
        const hasOvertime = Boolean(
          override?.overtimeBlocks && override.overtimeBlocks.length > 0,
        );
        if (!override || (override.mode === 'default' && !hasOvertime)) {
          delete next[dateKey];
        } else {
          next[dateKey] = override;
        }
        return next;
      });
    },
    [],
  );

  const handleClearMonthOverrides = useCallback(() => {
    setOverrides((prev) => {
      const next: Record<string, DayOverride> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(monthPrefix)) {
          next[k] = v;
        }
      }
      return next;
    });
    showToast('success', `已清除 ${year} 年 ${month} 月的所有手動調整`);
  }, [monthPrefix, year, month, showToast]);

  const handleExportBackup = useCallback(() => {
    try {
      const fileName = downloadBackupJson(settings, overrides);
      showToast('success', `已匯出備份檔 ${fileName}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '匯出備份失敗';
      showToast('error', msg);
    }
  }, [settings, overrides, showToast]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const restored = parseBackupJson(text);
        setSettings(restored.settings);
        setOverrides(restored.overrides);
        showToast(
          'success',
          `已還原設定與 ${restored.overrideCount} 筆休假／覆寫紀錄`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '匯入備份失敗';
        showToast('error', `匯入失敗：${msg}`);
      }
    },
    [showToast],
  );

  const handleExport = useCallback(async () => {
    setIsExporting(true);
    try {
      const fileName = await downloadTimesheetExcel(
        year,
        month,
        rows,
        settings,
        summary,
      );
      showToast('success', `已成功下載 ${fileName}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '匯出 Excel 時發生未知錯誤';
      showToast('error', msg);
    } finally {
      setIsExporting(false);
    }
  }, [year, month, rows, settings, summary, showToast]);

  return (
    <div className="min-h-dvh pb-12">
      {/* 頂部導覽與月份切換列 */}
      <header className="sticky top-0 z-20 border-b border-[#E2E0D8] bg-[#F5F4F0]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* 品牌識別 */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F5C4D] text-white shadow-sm">
              <CalendarIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#18181B] sm:text-lg">
                Timesheet 自動產生器
              </h1>
              <p className="text-[11px] text-[#71717A]">
                純前端本機運算 · 資料存於 localStorage，資料不外洩 · 100% 還原公司 Excel 格式
              </p>
            </div>
          </div>

          {/* 年月切換器 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-xl border border-[#D4D2C8] bg-white p-1 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="上個月"
                className="rounded-lg p-1.5 text-[#52525B] transition hover:bg-[#F3F2EE] hover:text-[#18181B]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="font-mono-num flex items-center gap-1 px-2 text-sm font-bold text-[#18181B]">
                <select
                  aria-label="選擇年份"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="cursor-pointer rounded bg-transparent px-1 py-0.5 focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/30"
                >
                  {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                    <option key={y} value={y}>
                      {y} 年
                    </option>
                  ))}
                </select>
                <select
                  aria-label="選擇月份"
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="cursor-pointer rounded bg-transparent px-1 py-0.5 focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/30"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {String(m).padStart(2, '0')} 月
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="下個月"
                className="rounded-lg p-1.5 text-[#52525B] transition hover:bg-[#F3F2EE] hover:text-[#18181B]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetToCurrentMonth}
              className="rounded-xl border border-[#D4D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#52525B] transition hover:bg-[#FAF9F6] hover:text-[#18181B]"
            >
              回到本月
            </button>

            <button
              type="button"
              disabled={isLoadingCalendar}
              onClick={() => fetchCalendar(year, true)}
              title="從 TaiwanCalendar 線上同步當年度最新行事曆"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4D2C8] bg-white px-3 py-2 text-xs font-medium text-[#52525B] transition hover:bg-[#FAF9F6] hover:text-[#18181B] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingCalendar ? 'animate-spin text-[#0F5C4D]' : ''}`}
              />
              <span>{SOURCE_LABELS[calendarSource]}</span>
            </button>

            <button
              type="button"
              disabled={isExporting || rows.length === 0}
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F5C4D] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0B463B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>{isExporting ? '產生中...' : '下載 Excel (.xlsx)'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 主內容區 */}
      <main className="mx-auto mt-5 max-w-[1440px] space-y-5 px-4 sm:px-6">
        {/* 行事曆降級提示 */}
        {calendarNotice && (
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{calendarNotice}</span>
          </div>
        )}

        {/* 個人設定與統計摘要 */}
        <SettingsBar
          settings={settings}
          onChangeSettings={setSettings}
          summary={summary}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
        />

        {/* 主工作區：左欄月曆 + 右欄即時預覽 */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CalendarGrid
              days={days}
              onSelectDay={(d) => setSelectedDateKey(d.dateKey)}
            />
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <PreviewPanel
              year={year}
              month={month}
              rows={rows}
              summary={summary}
              hasMonthOverrides={hasMonthOverrides}
              isExporting={isExporting}
              onExport={handleExport}
              onClearMonth={handleClearMonthOverrides}
            />
          </div>
        </div>
      </main>

      {/* 單日設定 Modal */}
      <DayEditModal
        day={selectedDay}
        onClose={() => setSelectedDateKey(null)}
        onSave={handleSaveDayOverride}
      />

      {/* Toast 提示 */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
