import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { VALID_END_HOURS, VALID_START_HOURS } from '../constants/taskCodes';
import type {
  CalendarDayState,
  DayOverride,
  TimeOffBlock,
  TimeOffType,
} from '../types/timesheet';
import {
  calculateBlockHours,
  computeDaySegments,
  formatHour,
  validateTimeOffBlocks,
} from '../utils/timesheetEngine';

interface DayEditModalProps {
  day: CalendarDayState | null;
  onClose: () => void;
  onSave: (dateKey: string, override: DayOverride | null) => void;
}

const WEEKDAY_NAMES = ['', '一', '二', '三', '四', '五', '六', '日'];

function createId(): string {
  return Math.random().toString(36).slice(2, 9);
}

export function DayEditModal({ day, onClose, onSave }: DayEditModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [blocks, setBlocks] = useState<TimeOffBlock[]>([]);

  // 當選取日期改變時同步狀態並開啟原生 modal dialog
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (day) {
      if (day.override?.mode === 'custom_time_off' && day.override.blocks.length > 0) {
        setBlocks(day.override.blocks.map((b) => ({ ...b })));
      } else {
        setBlocks([
          {
            id: createId(),
            type: 'leave',
            startHour: 9,
            endHour: 12,
            description: '',
          },
        ]);
      }
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [day]);

  // 監聽原生 close 事件（包含 Esc 與 closedby="any" 輕點關閉）並同步 React 狀態
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Safari fallback for closedby="any" (modern-web-guidance: dialog / light-dismiss-a-dialog)
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    const needsFallback =
      typeof HTMLDialogElement !== 'undefined' &&
      !('closedBy' in HTMLDialogElement.prototype);

    if (needsFallback) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (needsFallback) {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      }
    };
  }, [onClose]);

  const validation = useMemo(() => validateTimeOffBlocks(blocks), [blocks]);
  const previewSegments = useMemo(
    () => (validation.valid ? computeDaySegments(blocks) : []),
    [blocks, validation.valid],
  );

  const applyQuickOverride = (override: DayOverride | null) => {
    if (!day) return;
    onSave(day.dateKey, override);
    dialogRef.current?.close();
  };

  const handleSaveCustom = () => {
    if (!day || !validation.valid || blocks.length === 0) return;
    onSave(day.dateKey, {
      date: day.dateKey,
      mode: 'custom_time_off',
      blocks: blocks.map((b) => ({
        ...b,
        description: b.type === 'special_holiday' ? b.description?.trim() || '補假' : undefined,
      })),
    });
    dialogRef.current?.close();
  };

  const updateBlock = (id: string, patch: Partial<TimeOffBlock>) => {
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== id) return b;
        const next = { ...b, ...patch };
        // 若開始時間 >= 結束時間，自動將結束時間調整到下一個合法整點
        if (next.endHour <= next.startHour) {
          const nextValidEnd = VALID_END_HOURS.find((h) => h > next.startHour);
          if (nextValidEnd) next.endHour = nextValidEnd;
        }
        return next;
      }),
    );
  };

  const addSecondBlock = () => {
    // 找一個尚未被佔用的時段當預設
    const defaultStart = blocks.some((b) => b.endHour <= 12) ? 13 : 9;
    const defaultEnd = defaultStart === 13 ? 18 : 12;
    setBlocks((prev) => [
      ...prev,
      {
        id: createId(),
        type: 'leave',
        startHour: defaultStart,
        endHour: defaultEnd,
        description: '',
      },
    ]);
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const originalStatusLabel = day
    ? day.isNationalHoliday
      ? `國定假日（${day.nationalHolidayName}）`
      : day.isMakeupWorkday
        ? '政府公告補班日'
        : day.isWeekend
          ? '週末休假日'
          : '一般上班日'
    : '';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {day && (
        <div className="flex max-h-[88dvh] w-[min(94vw,600px)] flex-col overflow-hidden rounded-2xl border border-[#D4D2C8] bg-white shadow-2xl">
          {/* Modal 標頭 */}
          <div className="flex items-start justify-between gap-3 border-b border-[#E5E3DC] bg-[#FAF9F6] px-5 py-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 id={titleId} className="font-mono-num text-lg font-bold text-[#18181B]">
                  {day.dateKey}（週{WEEKDAY_NAMES[day.isoWeekday]}）
                </h1>
                <span className="rounded-full border border-[#D4D2C8] bg-white px-2.5 py-0.5 text-xs font-medium text-[#52525B]">
                  行事曆預設：{originalStatusLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#71717A]">
                可一鍵快速套用休假或自訂多段整點時段（自動扣除 12:00~13:00 午休）
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="關閉視窗"
              className="rounded-lg p-1.5 text-[#71717A] transition hover:bg-[#ECEAE3] hover:text-[#18181B]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Modal 內容 */}
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {/* 一鍵快速設定 */}
            <div>
              <h2 className="mb-2 text-xs font-semibold tracking-wider text-[#52525B] uppercase">
                一鍵快速套用
              </h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  autoFocus
                  onClick={() =>
                    applyQuickOverride({
                      date: day.dateKey,
                      mode: 'custom_time_off',
                      blocks: [{ id: createId(), type: 'leave', startHour: 9, endHour: 18 }],
                    })
                  }
                  className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-left text-xs font-semibold text-rose-800 transition hover:border-rose-400 hover:bg-rose-100/70"
                >
                  <div>請整天 (8h)</div>
                  <div className="font-mono-num mt-0.5 text-[11px] font-normal text-rose-600">
                    09:00 ~ 18:00
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyQuickOverride({
                      date: day.dateKey,
                      mode: 'custom_time_off',
                      blocks: [{ id: createId(), type: 'leave', startHour: 9, endHour: 12 }],
                    })
                  }
                  className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-left text-xs font-semibold text-rose-800 transition hover:border-rose-400 hover:bg-rose-100/70"
                >
                  <div>請上午 (3h)</div>
                  <div className="font-mono-num mt-0.5 text-[11px] font-normal text-rose-600">
                    09:00 ~ 12:00
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyQuickOverride({
                      date: day.dateKey,
                      mode: 'custom_time_off',
                      blocks: [{ id: createId(), type: 'leave', startHour: 13, endHour: 18 }],
                    })
                  }
                  className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-left text-xs font-semibold text-rose-800 transition hover:border-rose-400 hover:bg-rose-100/70"
                >
                  <div>請下午 (5h)</div>
                  <div className="font-mono-num mt-0.5 text-[11px] font-normal text-rose-600">
                    13:00 ~ 18:00
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyQuickOverride({
                      date: day.dateKey,
                      mode: 'custom_time_off',
                      blocks: [
                        {
                          id: createId(),
                          type: 'special_holiday',
                          startHour: 9,
                          endHour: 18,
                          description: '颱風假',
                        },
                      ],
                    })
                  }
                  className="rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-2 text-left text-xs font-semibold text-violet-800 transition hover:border-violet-400 hover:bg-violet-100/70"
                >
                  <div>颱風假 (整天)</div>
                  <div className="font-mono-num mt-0.5 text-[11px] font-normal text-violet-600">
                    O02_Holiday · 8h
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyQuickOverride({
                      date: day.dateKey,
                      mode: 'custom_time_off',
                      blocks: [
                        {
                          id: createId(),
                          type: 'special_holiday',
                          startHour: 9,
                          endHour: 18,
                          description: '補假',
                        },
                      ],
                    })
                  }
                  className="rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-2 text-left text-xs font-semibold text-violet-800 transition hover:border-violet-400 hover:bg-violet-100/70"
                >
                  <div>補假 (整天)</div>
                  <div className="font-mono-num mt-0.5 text-[11px] font-normal text-violet-600">
                    O02_Holiday · 8h
                  </div>
                </button>

                {/* 依原狀態顯示正常上班 / 排除 / 恢復預設 */}
                {(day.isNationalHoliday || day.isWeekend || day.effectiveStatus !== 'work') && (
                  <button
                    type="button"
                    onClick={() =>
                      applyQuickOverride({
                        date: day.dateKey,
                        mode: 'force_work',
                        blocks: [],
                      })
                    }
                    className="rounded-xl border border-[#0F5C4D]/30 bg-[#0F5C4D]/8 px-3 py-2 text-left text-xs font-semibold text-[#0F5C4D] transition hover:border-[#0F5C4D] hover:bg-[#0F5C4D]/15"
                  >
                    <div>改為正常上班</div>
                    <div className="mt-0.5 text-[11px] font-normal text-[#0F5C4D]/80">
                      {day.isNationalHoliday
                        ? '覆寫國定假日'
                        : day.isWeekend
                          ? '納入加班/上班'
                          : '上班 8h'}
                    </div>
                  </button>
                )}

                {(!day.isWeekend || day.isMakeupWorkday || day.effectiveStatus !== 'excluded') && (
                  <button
                    type="button"
                    onClick={() =>
                      applyQuickOverride({
                        date: day.dateKey,
                        mode: 'exclude',
                        blocks: [],
                      })
                    }
                    className="rounded-xl border border-[#D4D2C8] bg-[#F5F4F0] px-3 py-2 text-left text-xs font-semibold text-[#52525B] transition hover:border-[#A1A1AA] hover:bg-[#EAE8E1]"
                  >
                    <div>排除此日不列入</div>
                    <div className="mt-0.5 text-[11px] font-normal text-[#71717A]">
                      {day.isMakeupWorkday ? '取消補班日' : '不產出於 Excel'}
                    </div>
                  </button>
                )}

                {day.override && day.override.mode !== 'default' && (
                  <button
                    type="button"
                    onClick={() => applyQuickOverride(null)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#A1A1AA] bg-white px-3 py-2 text-xs font-semibold text-[#3F3F46] transition hover:border-[#18181B] hover:bg-[#FAF9F6]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    恢復行事曆預設
                  </button>
                )}
              </div>
            </div>

            {/* 自訂時段區 */}
            <div className="rounded-xl border border-[#E2E0D8] bg-[#FAF9F6] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-semibold tracking-wider text-[#52525B] uppercase">
                  自訂請假／特殊假時段
                </h2>
                <button
                  type="button"
                  onClick={addSecondBlock}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#0F5C4D]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F5C4D] transition hover:border-[#0F5C4D] hover:bg-[#0F5C4D]/5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增同日另一時段
                </button>
              </div>

              <div className="space-y-3">
                {blocks.map((block, index) => {
                  const hours = calculateBlockHours(block.startHour, block.endHour);
                  const validEnds = VALID_END_HOURS.filter((h) => h > block.startHour);

                  return (
                    <div
                      key={block.id}
                      className="rounded-xl border border-[#E2E0D8] bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#3F3F46]">
                          時段 #{index + 1}
                          <span className="font-mono-num ml-2 rounded bg-[#F3F2EE] px-1.5 py-0.5 text-[11px] text-[#0F5C4D]">
                            實際 {hours} 小時
                          </span>
                        </span>
                        {blocks.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeBlock(block.id)}
                            aria-label={`移除時段 ${index + 1}`}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-rose-600 transition hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            移除
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        {/* 類型 */}
                        <label className="sm:col-span-5 flex flex-col gap-1">
                          <span className="text-[11px] font-medium text-[#71717A]">休假類型</span>
                          <select
                            value={block.type}
                            onChange={(e) => {
                              const nextType = e.target.value as TimeOffType;
                              updateBlock(block.id, {
                                type: nextType,
                                description:
                                  nextType === 'special_holiday'
                                    ? block.description || '颱風假'
                                    : '',
                              });
                            }}
                            className="h-9 rounded-lg border border-[#D4D2C8] bg-[#FAF9F6] px-2 text-xs font-medium text-[#18181B] focus:border-[#0F5C4D] focus:bg-white focus:outline-none"
                          >
                            <option value="leave">一般請假 (O01_Leave)</option>
                            <option value="special_holiday">颱風假／補假 (O02_Holiday)</option>
                          </select>
                        </label>

                        {/* 開始時間 */}
                        <label className="sm:col-span-3 flex flex-col gap-1">
                          <span className="text-[11px] font-medium text-[#71717A]">開始時間</span>
                          <select
                            value={block.startHour}
                            onChange={(e) =>
                              updateBlock(block.id, { startHour: Number(e.target.value) })
                            }
                            className="font-mono-num h-9 rounded-lg border border-[#D4D2C8] bg-[#FAF9F6] px-2 text-xs text-[#18181B] focus:border-[#0F5C4D] focus:bg-white focus:outline-none"
                          >
                            {VALID_START_HOURS.map((h) => (
                              <option key={h} value={h}>
                                {formatHour(h)}
                              </option>
                            ))}
                          </select>
                        </label>

                        {/* 結束時間 */}
                        <label className="sm:col-span-4 flex flex-col gap-1">
                          <span className="text-[11px] font-medium text-[#71717A]">結束時間</span>
                          <select
                            value={block.endHour}
                            onChange={(e) =>
                              updateBlock(block.id, { endHour: Number(e.target.value) })
                            }
                            className="font-mono-num h-9 rounded-lg border border-[#D4D2C8] bg-[#FAF9F6] px-2 text-xs text-[#18181B] focus:border-[#0F5C4D] focus:bg-white focus:outline-none"
                          >
                            {validEnds.map((h) => (
                              <option key={h} value={h}>
                                {formatHour(h)}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {/* 備註 */}
                      <div className="mt-2.5">
                        {block.type === 'leave' ? (
                          <div className="flex items-center justify-between rounded-lg bg-rose-50/70 px-2.5 py-1.5 text-xs text-rose-800">
                            <span>
                              Excel 備註自動填入：<strong>請假{hours}小時</strong>
                            </span>
                            <span className="text-[11px] text-rose-600">
                              Project Code 自動清空
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={block.description ?? ''}
                              onChange={(e) =>
                                updateBlock(block.id, { description: e.target.value })
                              }
                              placeholder="輸入備註，例如：颱風假、補假"
                              className="h-8 flex-1 rounded-lg border border-[#D4D2C8] bg-[#FAF9F6] px-2.5 text-xs text-[#18181B] focus:border-[#0F5C4D] focus:bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { description: '颱風假' })}
                              className="rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-100"
                            >
                              颱風假
                            </button>
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { description: '補假' })}
                              className="rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-100"
                            >
                              補假
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 錯誤提示 */}
              {!validation.valid && (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{validation.error}</span>
                </div>
              )}

              {/* 即時 8-Slot 切分結果預覽 */}
              {validation.valid && previewSegments.length > 0 && (
                <div className="mt-4 rounded-xl border border-[#E2E0D8] bg-white p-3">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#3F3F46]">
                    <span>當日 Excel 產出順序即時預覽</span>
                    <span className="font-mono-num text-[11px] text-[#0F5C4D]">
                      合計 8 小時
                    </span>
                  </div>

                  {/* 視覺比例條 */}
                  <div className="mb-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#F3F2EE]">
                    {previewSegments.map((seg, i) => (
                      <div
                        key={i}
                        style={{ width: `${(seg.hours / 8) * 100}%` }}
                        className={
                          seg.kind === 'leave'
                            ? 'bg-rose-500'
                            : seg.kind === 'holiday'
                              ? 'bg-violet-500'
                              : 'bg-[#0F5C4D]'
                        }
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {previewSegments.map((seg, idx) => (
                      <span
                        key={idx}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium ${
                          seg.kind === 'leave'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : seg.kind === 'holiday'
                              ? 'bg-violet-50 text-violet-800 border border-violet-200'
                              : 'bg-[#0F5C4D]/10 text-[#0F5C4D] border border-[#0F5C4D]/20'
                        }`}
                      >
                        <span className="font-mono-num font-bold">#{idx + 1}</span>
                        <span>
                          {seg.kind === 'leave'
                            ? seg.description
                            : seg.kind === 'holiday'
                              ? seg.description
                              : '正常上班'}
                        </span>
                        <span className="font-mono-num opacity-80">({seg.hours}h)</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Modal 底部按鈕 */}
          <div className="flex items-center justify-end gap-2 border-t border-[#E5E3DC] bg-[#FAF9F6] px-5 py-3.5">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="rounded-xl border border-[#D4D2C8] bg-white px-4 py-2 text-xs font-semibold text-[#52525B] transition hover:bg-[#F3F2EE]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!validation.valid || blocks.length === 0}
              onClick={handleSaveCustom}
              className="rounded-xl bg-[#0F5C4D] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0B463B] disabled:cursor-not-allowed disabled:opacity-45"
            >
              套用自訂時段
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
