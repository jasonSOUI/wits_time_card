import type { CalendarDataSource, TaiwanCalendarDay } from '../types/timesheet';

const CACHE_KEY_PREFIX = 'timesheet_tw_calendar_';
const CDN_BASE = 'https://cdn.jsdelivr.net/gh/ruyut/TaiwanCalendar/data';

export interface CalendarLoadResult {
  days: Map<string, TaiwanCalendarDay>;
  source: CalendarDataSource;
  errorMessage?: string;
}

function toDayMap(list: TaiwanCalendarDay[]): Map<string, TaiwanCalendarDay> {
  const map = new Map<string, TaiwanCalendarDay>();
  for (const item of list) {
    if (item && typeof item.date === 'string') {
      map.set(item.date, item);
    }
  }
  return map;
}

function readFromLocalStorage(year: number): TaiwanCalendarDay[] | null {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${year}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function saveToLocalStorage(year: number, data: TaiwanCalendarDay[]): void {
  try {
    localStorage.setItem(`${CACHE_KEY_PREFIX}${year}`, JSON.stringify(data));
  } catch {
    // 忽略儲存空間不足等錯誤
  }
}

async function fetchJsonArray(url: string): Promise<TaiwanCalendarDay[] | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('json') && !contentType.includes('text/plain')) {
      // Vite SPA fallback 可能會對不存在的檔案回傳 index.html
      const text = await res.text();
      if (text.trim().startsWith('<')) return null;
      const parsed = JSON.parse(text);
      return Array.isArray(parsed) ? parsed : null;
    }
    const data = await res.json();
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

/**
 * 雙層備援載入策略（規格 2.2）：
 * 1. forceOnline=false 時，優先載入專案內建 /calendar/{year}.json
 * 2. 次之讀取 localStorage 快取
 * 3. 再從 jsDelivr TaiwanCalendar CDN 抓取並快取
 * 4. 皆無資料時降級為 fallback（僅排除六日並顯示提示）
 */
export async function loadTaiwanCalendar(
  year: number,
  options?: { forceOnline?: boolean },
): Promise<CalendarLoadResult> {
  const forceOnline = options?.forceOnline ?? false;

  if (!forceOnline) {
    const bundled = await fetchJsonArray(`${import.meta.env.BASE_URL}calendar/${year}.json`);
    if (bundled && bundled.length > 0) {
      return { days: toDayMap(bundled), source: 'bundled' };
    }

    const cached = readFromLocalStorage(year);
    if (cached && cached.length > 0) {
      return { days: toDayMap(cached), source: 'cache' };
    }
  }

  const online = await fetchJsonArray(`${CDN_BASE}/${year}.json`);
  if (online && online.length > 0) {
    saveToLocalStorage(year, online);
    return { days: toDayMap(online), source: 'cdn' };
  }

  // 若 forceOnline 失敗，嘗試退回內建或快取
  if (forceOnline) {
    const bundled = await fetchJsonArray(`${import.meta.env.BASE_URL}calendar/${year}.json`);
    if (bundled && bundled.length > 0) {
      return {
        days: toDayMap(bundled),
        source: 'bundled',
        errorMessage: '線上同步失敗，已維持使用內建行事曆資料。',
      };
    }
    const cached = readFromLocalStorage(year);
    if (cached && cached.length > 0) {
      return {
        days: toDayMap(cached),
        source: 'cache',
        errorMessage: '線上同步失敗，已維持使用本機快取資料。',
      };
    }
  }

  return {
    days: new Map(),
    source: 'fallback',
    errorMessage: `查無 ${year} 年台灣行事曆資料（或無法連線），系統已自動排除六日，您仍可手動標記國定假日。`,
  };
}
