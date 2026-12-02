import { Sparkles } from 'lucide-react';
import type { CalendarDayState } from '../types/timesheet';

interface CalendarGridProps {
  days: CalendarDayState[];
  onSelectDay: (day: CalendarDayState) => void;
}

const WEEKDAY_HEADERS = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'];

function getCellStyle(day: CalendarDayState): string {
  switch (day.effectiveStatus) {
    case 'excluded':
      if (day.overtimeHours > 0) {
        return 'border-orange-300 bg-orange-50/75 text-[#18181B] hover:border-orange-400 hover:shadow-sm';
      }
      return 'border-[#E7E5DF] bg-[#F3F2EE]/80 text-[#A1A1AA] hover:border-[#D4D2C8] hover:bg-[#ECEAE3]';
    case 'national_holiday':
      return 'border-amber-200 bg-amber-50/75 text-[#18181B] hover:border-amber-400 hover:shadow-sm';
    case 'leave':
    case 'partial_leave':
      return 'border-rose-200 bg-rose-50/75 text-[#18181B] hover:border-rose-400 hover:shadow-sm';
    case 'special_holiday':
    case 'partial_special_holiday':
      return 'border-violet-200 bg-violet-50/75 text-[#18181B] hover:border-violet-400 hover:shadow-sm';
    case 'mixed_time_off':
      return 'border-fuchsia-200 bg-fuchsia-50/70 text-[#18181B] hover:border-fuchsia-400 hover:shadow-sm';
    case 'work':
    default:
      if (day.isMakeupWorkday) {
        return 'border-blue-200 bg-blue-50/60 text-[#18181B] hover:border-blue-400 hover:shadow-sm';
      }
      return 'border-[#E2E0D8] bg-white text-[#18181B] hover:border-[#0F5C4D]/60 hover:shadow-sm';
  }
}

export function CalendarGrid({ days, onSelectDay }: CalendarGridProps) {
  if (days.length === 0) return null;

  // 第一天是週幾 (1=Mon .. 7=Sun)，補齊前置空格
  const leadingEmpty = days[0].isoWeekday - 1;
  const trailingEmpty = (7 - ((leadingEmpty + days.length) % 7)) % 7;

  return (
    <div className="flex flex-col rounded-2xl border border-[#E2E0D8] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#18181B]">互動式工時月曆</h2>
          <p className="text-xs text-[#71717A]">
            點擊任一日期設定請假、颱風假、補假或切換上班／休假狀態
          </p>
        </div>

        {/* 狀態圖例 */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#52525B]">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E0D8] bg-white px-2 py-0.5">
            <span className="h-2 w-2 rounded-full bg-[#0F5C4D]" />
            上班
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            國定假日
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-rose-700">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            請假
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-violet-700">
            <span className="h-2 w-2 rounded-full bg-violet-500" />
            颱風／補假
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-700">
            <span className="h-2 w-2 rounded-full bg-blue-500" />
            補班
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-orange-700">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            加班
          </span>
        </div>
      </div>

      {/* 星期標頭 */}
      <div className="mb-1.5 grid grid-cols-7 gap-1.5 sm:gap-2">
        {WEEKDAY_HEADERS.map((label, idx) => (
          <div
            key={label}
            className={`py-1.5 text-center text-xs font-semibold ${
              idx >= 5 ? 'text-[#A1A1AA]' : 'text-[#52525B]'
            }`}
          >
            {label}
          </div>
        ))}
      </div>

      {/* 日期網格 */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: leadingEmpty }).map((_, idx) => (
          <div key={`empty-pre-${idx}`} className="min-h-[88px] rounded-xl bg-transparent" />
        ))}

        {days.map((day) => {
          const isOverridden = Boolean(
            (day.override && day.override.mode !== 'default') || day.overtimeHours > 0,
          );

          return (
            <button
              key={day.dateKey}
              type="button"
              onClick={() => onSelectDay(day)}
              className={`group relative flex min-h-[88px] flex-col justify-between rounded-xl border p-2 text-left transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/40 ${getCellStyle(day)}`}
            >
              {/* 日期數字與標記 */}
              <div className="flex w-full items-start justify-between gap-1">
                <span
                  className={`font-mono-num text-sm font-bold leading-none ${
                    day.effectiveStatus === 'excluded' && day.overtimeHours === 0
                      ? 'text-[#A1A1AA]'
                      : 'text-[#18181B]'
                  }`}
                >
                  {day.day}
                </span>

                <div className="flex items-center gap-1">
                  {day.isMakeupWorkday && (
                    <span className="rounded bg-blue-600 px-1 py-0.5 text-[10px] font-semibold leading-none text-white">
                      補班
                    </span>
                  )}
                  {isOverridden && (
                    <span
                      title="已手動調整"
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#18181B]/10 text-[#18181B]"
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
              </div>

              {/* 內容狀態膠囊 */}
              <div className="mt-1.5 flex flex-col gap-1">
                {day.effectiveStatus === 'excluded' && (
                  day.overtimeHours > 0 ? (
                    <div className="flex flex-col gap-0.5">
                      {day.segments.map((seg, idx) => (
                        <span
                          key={idx}
                          className="truncate rounded bg-orange-500/90 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white"
                        >
                          加班 {seg.hours}h
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#A1A1AA]">
                      {day.override?.mode === 'exclude' ? '已排除' : '休假日'}
                    </span>
                  )
                )}

                {day.effectiveStatus === 'work' && (
                  <div className="flex flex-col gap-0.5">
                    <span className="inline-flex w-fit items-center rounded-md bg-[#0F5C4D]/10 px-1.5 py-0.5 text-[11px] font-medium text-[#0F5C4D]">
                      上班 8h
                    </span>
                    {day.overtimeHours > 0 && (
                      <span className="inline-flex w-fit items-center rounded bg-orange-500/90 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white">
                        加班 {day.overtimeHours}h
                      </span>
                    )}
                  </div>
                )}

                {day.effectiveStatus === 'national_holiday' && (
                  <span
                    title={day.nationalHolidayName}
                    className="line-clamp-2 rounded-md bg-amber-200/70 px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-amber-900"
                  >
                    {day.nationalHolidayName}
                  </span>
                )}

                {(day.effectiveStatus === 'leave' ||
                  day.effectiveStatus === 'partial_leave' ||
                  day.effectiveStatus === 'special_holiday' ||
                  day.effectiveStatus === 'partial_special_holiday' ||
                  day.effectiveStatus === 'mixed_time_off') && (
                  <div className="flex flex-col gap-0.5">
                    {day.segments.map((seg, idx) => {
                      if (seg.kind === 'leave') {
                        return (
                          <span
                            key={idx}
                            className="truncate rounded bg-rose-600/90 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white"
                          >
                            請假 {seg.hours}h
                          </span>
                        );
                      }
                      if (seg.kind === 'holiday') {
                        return (
                          <span
                            key={idx}
                            className="truncate rounded bg-violet-600/90 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white"
                          >
                            {seg.description} {seg.hours}h
                          </span>
                        );
                      }
                      if (seg.kind === 'overtime') {
                        return (
                          <span
                            key={idx}
                            className="truncate rounded bg-orange-500/90 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white"
                          >
                            加班 {seg.hours}h
                          </span>
                        );
                      }
                      return (
                        <span
                          key={idx}
                          className="truncate rounded bg-[#0F5C4D]/12 px-1.5 py-0.5 text-[10px] font-medium leading-tight text-[#0F5C4D]"
                        >
                          上班 {seg.hours}h
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </button>
          );
        })}

        {Array.from({ length: trailingEmpty }).map((_, idx) => (
          <div key={`empty-post-${idx}`} className="min-h-[88px] rounded-xl bg-transparent" />
        ))}
      </div>
    </div>
  );
}
