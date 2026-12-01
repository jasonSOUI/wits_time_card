import { Briefcase, CheckCircle2, Clock, FolderKanban, Palmtree, User, CalendarOff } from 'lucide-react';
import { TASK_CODES } from '../constants/taskCodes';
import type { TimesheetSummary, UserSettings } from '../types/timesheet';

interface SettingsBarProps {
  settings: UserSettings;
  onChangeSettings: (next: UserSettings) => void;
  summary: TimesheetSummary;
}

export function SettingsBar({
  settings,
  onChangeSettings,
  summary,
}: SettingsBarProps) {
  return (
    <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* 個人化設定卡片 */}
      <div className="xl:col-span-7 rounded-2xl border border-[#E2E0D8] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-[#52525B] uppercase">
            基本設定（自動儲存於本機）
          </h2>
          <span className="text-[11px] text-[#71717A]">
            匯出至 Entries!K1 與預設上班列
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <label className="sm:col-span-4 flex flex-col gap-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#3F3F46]">
              <User className="h-3.5 w-3.5 text-[#0F5C4D]" />
              Staff Name
            </span>
            <input
              type="text"
              value={settings.staffName}
              onChange={(e) =>
                onChangeSettings({ ...settings, staffName: e.target.value })
              }
              placeholder="Jason Huang"
              className="h-9 rounded-lg border border-[#D4D2C8] bg-[#FAF9F6] px-2.5 text-sm text-[#18181B] transition focus:border-[#0F5C4D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
            />
          </label>

          <label className="sm:col-span-3 flex flex-col gap-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#3F3F46]">
              <FolderKanban className="h-3.5 w-3.5 text-[#0F5C4D]" />
              Project Code
            </span>
            <input
              type="text"
              value={settings.defaultProjectCode}
              onChange={(e) =>
                onChangeSettings({ ...settings, defaultProjectCode: e.target.value })
              }
              placeholder="09PM16-P"
              className="font-mono-num h-9 rounded-lg border border-[#D4D2C8] bg-[#FAF9F6] px-2.5 text-sm text-[#18181B] transition focus:border-[#0F5C4D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
            />
          </label>

          <label className="sm:col-span-5 flex flex-col gap-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#3F3F46]">
              <Briefcase className="h-3.5 w-3.5 text-[#0F5C4D]" />
              預設上班 Task
            </span>
            <select
              value={settings.defaultTask}
              onChange={(e) =>
                onChangeSettings({ ...settings, defaultTask: e.target.value })
              }
              className="h-9 rounded-lg border border-[#D4D2C8] bg-[#FAF9F6] px-2.5 text-sm text-[#18181B] transition focus:border-[#0F5C4D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
            >
              {TASK_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* 當月工時摘要指標 */}
      <div className="xl:col-span-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E0D8] bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
            <span>表單總時數</span>
            <Clock className="h-3.5 w-3.5 text-[#0F5C4D]" />
          </div>
          <div className="mt-2">
            <div className="font-mono-num text-2xl font-bold text-[#18181B]">
              {summary.totalHours}
              <span className="ml-1 text-xs font-normal text-[#71717A]">hr</span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-[11px] text-[#0F5C4D]">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>
                {summary.includedDays} 天 × 8h{' '}
                <span className="whitespace-nowrap">(含假日)</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E0D8] bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
            <span>實際上班</span>
            <Briefcase className="h-3.5 w-3.5 text-[#3F3F46]" />
          </div>
          <div className="mt-2">
            <div className="font-mono-num text-2xl font-bold text-[#18181B]">
              {summary.workHours}
              <span className="ml-1 text-xs font-normal text-[#71717A]">hr</span>
            </div>
            <div className="mt-1 text-[11px] text-[#71717A]">
              扣除假日與請假
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-rose-200/80 bg-rose-50/40 p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-rose-700">
            <span>請假時數</span>
            <CalendarOff className="h-3.5 w-3.5 text-rose-600" />
          </div>
          <div className="mt-2">
            <div className="font-mono-num text-2xl font-bold text-rose-700">
              {summary.leaveHours}
              <span className="ml-1 text-xs font-normal text-rose-500">hr</span>
            </div>
            <div className="mt-1 text-[11px] text-rose-600/80">
              O01_Leave
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-amber-800">
            <span>假日／颱風</span>
            <Palmtree className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <div className="mt-2">
            <div className="font-mono-num text-2xl font-bold text-amber-800">
              {summary.holidayHours}
              <span className="ml-1 text-xs font-normal text-amber-600">hr</span>
            </div>
            <div className="mt-1 text-[11px] text-amber-700/80">
              O02_Holiday
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
