import { getScopedName } from './storageScope';

const DAILY_STREAK_KEY_BASE = 'aangan_daily_streak_v1';

export interface DailyCheckInStreak {
  count: number;
  bestCount: number;
  lastVisitDate: string;
}

export interface DailyCheckInResult extends DailyCheckInStreak {
  isNewDay: boolean;
}

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDateKey(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utcDay = Date.UTC(year, month, day);
  return Number.isFinite(utcDay) ? utcDay : null;
}

export function getDailyVisitStreak(): DailyCheckInStreak {
  const today = toLocalDateKey(new Date());
  if (typeof window === 'undefined') {
    return { count: 1, bestCount: 1, lastVisitDate: today };
  }
  try {
    const raw = window.localStorage.getItem(getScopedName(DAILY_STREAK_KEY_BASE));
    if (!raw) {
      return { count: 1, bestCount: 1, lastVisitDate: today };
    }
    const parsed = JSON.parse(raw) as Partial<DailyCheckInStreak>;
    const count =
      typeof parsed.count === 'number' && Number.isFinite(parsed.count) && parsed.count >= 1
        ? Math.floor(parsed.count)
        : 1;
    const bestCount =
      typeof parsed.bestCount === 'number' &&
      Number.isFinite(parsed.bestCount) &&
      parsed.bestCount >= count
        ? Math.floor(parsed.bestCount)
        : count;
    const lastVisitDate =
      typeof parsed.lastVisitDate === 'string' && parseLocalDateKey(parsed.lastVisitDate) !== null
        ? parsed.lastVisitDate
        : today;
    return { count, bestCount, lastVisitDate };
  } catch {
    return { count: 1, bestCount: 1, lastVisitDate: today };
  }
}

export function recordDailyVisitCheckIn(now: Date = new Date()): DailyCheckInResult {
  const today = toLocalDateKey(now);
  const todayUtc = parseLocalDateKey(today) ?? 0;

  if (typeof window === 'undefined') {
    return { count: 1, bestCount: 1, lastVisitDate: today, isNewDay: true };
  }

  let existing: DailyCheckInStreak | null = null;
  try {
    const raw = window.localStorage.getItem(getScopedName(DAILY_STREAK_KEY_BASE));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DailyCheckInStreak>;
      if (
        typeof parsed.count === 'number' &&
        Number.isFinite(parsed.count) &&
        parsed.count >= 1 &&
        typeof parsed.lastVisitDate === 'string' &&
        parseLocalDateKey(parsed.lastVisitDate) !== null
      ) {
        const count = Math.floor(parsed.count);
        const bestCount =
          typeof parsed.bestCount === 'number' &&
          Number.isFinite(parsed.bestCount) &&
          parsed.bestCount >= count
            ? Math.floor(parsed.bestCount)
            : count;
        existing = {
          count,
          bestCount,
          lastVisitDate: parsed.lastVisitDate,
        };
      }
    }
  } catch {
    existing = null;
  }

  let next: DailyCheckInResult;
  if (!existing) {
    next = {
      count: 1,
      bestCount: 1,
      lastVisitDate: today,
      isNewDay: true,
    };
  } else if (existing.lastVisitDate === today) {
    next = {
      count: existing.count,
      bestCount: existing.bestCount,
      lastVisitDate: today,
      isNewDay: false,
    };
  } else {
    const prevUtc = parseLocalDateKey(existing.lastVisitDate);
    const diffDays = prevUtc !== null ? Math.round((todayUtc - prevUtc) / 86_400_000) : 999;
    if (diffDays === 1) {
      const nextCount = existing.count + 1;
      next = {
        count: nextCount,
        bestCount: Math.max(existing.bestCount, nextCount),
        lastVisitDate: today,
        isNewDay: true,
      };
    } else if (diffDays < 0) {
      next = {
        count: existing.count,
        bestCount: existing.bestCount,
        lastVisitDate: existing.lastVisitDate,
        isNewDay: false,
      };
    } else {
      next = {
        count: 1,
        bestCount: Math.max(existing.bestCount, 1),
        lastVisitDate: today,
        isNewDay: true,
      };
    }
  }

  try {
    window.localStorage.setItem(
      getScopedName(DAILY_STREAK_KEY_BASE),
      JSON.stringify({
        count: next.count,
        bestCount: next.bestCount,
        lastVisitDate: next.lastVisitDate,
      }),
    );
  } catch {
    // Ignore storage quota errors
  }

  return next;
}
