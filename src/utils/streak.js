/**
 * Local-timezone date and Snapchat-style streak utilities.
 * All date keys use local calendar YYYY-MM-DD strings (never UTC).
 */

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

/**
 * Formats a Date into a local-timezone YYYY-MM-DD string.
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into numeric calendar components.
 * @param {string} dateKey
 * @returns {{ year: number, month: number, day: number } | null}
 */
export function parseDateKey(dateKey) {
  if (typeof dateKey !== 'string' || !DATE_KEY_REGEX.test(dateKey)) {
    return null;
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Shifts a local YYYY-MM-DD key by deltaDays in local calendar time.
 * @param {string} dateKey
 * @param {number} deltaDays
 * @returns {string}
 */
export function addDaysToDateKey(dateKey, deltaDays) {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return getLocalDateKey();
  const shifted = new Date(parsed.year, parsed.month - 1, parsed.day + deltaDays);
  return getLocalDateKey(shifted);
}

/**
 * Exact calendar day difference between two YYYY-MM-DD strings (DST-safe).
 * @param {string} earlierKey
 * @param {string} laterKey
 * @returns {number}
 */
export function diffCalendarDays(earlierKey, laterKey) {
  const a = parseDateKey(earlierKey);
  const b = parseDateKey(laterKey);
  if (!a || !b) return NaN;
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / MS_PER_DAY);
}

/**
 * Derives Snapchat-style currentStreak and longestStreak from completed YYYY-MM-DD dates.
 * Missing a full calendar day resets currentStreak to 0.
 *
 * @param {string[]} completedDates
 * @param {string} [todayKey=getLocalDateKey()]
 * @returns {{
 *   currentStreak: number,
 *   longestStreak: number,
 *   todayCompleted: boolean,
 *   isStreakAtRisk: boolean,
 *   sortedDates: string[]
 * }}
 */
export function calculateStreakStats(completedDates = [], todayKey = getLocalDateKey()) {
  const uniqueValid = Array.from(
    new Set((completedDates || []).filter((d) => parseDateKey(d) !== null))
  ).sort();

  const completedSet = new Set(uniqueValid);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  const todayCompleted = completedSet.has(todayKey);

  // Current streak: must include today or yesterday; otherwise a full day was missed -> 0
  let currentStreak = 0;
  let cursor = todayCompleted
    ? todayKey
    : completedSet.has(yesterdayKey)
    ? yesterdayKey
    : null;

  while (cursor && completedSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  // Longest streak across all historical completed dates
  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < uniqueValid.length; i += 1) {
    if (i === 0) {
      run = 1;
    } else if (diffCalendarDays(uniqueValid[i - 1], uniqueValid[i]) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) {
      longestStreak = run;
    }
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    todayCompleted,
    isStreakAtRisk: !todayCompleted,
    sortedDates: uniqueValid,
  };
}

/**
 * Builds the last 7 local days (oldest -> today) for the weekly progress bar chart.
 *
 * @param {Record<string, { questionsAnswered?: number, setsCompleted?: number }>} dailyProgress
 * @param {string[]} completedDates
 * @param {number} dailyGoal
 * @param {string} [todayKey=getLocalDateKey()]
 */
export function getWeeklyProgress(
  dailyProgress = {},
  completedDates = [],
  dailyGoal = 10,
  todayKey = getLocalDateKey()
) {
  const completedSet = new Set(completedDates || []);
  const days = [];

  for (let offset = -6; offset <= 0; offset += 1) {
    const dateKey = addDaysToDateKey(todayKey, offset);
    const parsed = parseDateKey(dateKey);
    const localDate = parsed
      ? new Date(parsed.year, parsed.month - 1, parsed.day)
      : new Date();
    const entry = dailyProgress?.[dateKey] || {};
    const questionsAnswered = Number(entry.questionsAnswered || 0);
    const setsCompleted = Number(entry.setsCompleted || 0);
    const completed = completedSet.has(dateKey) || questionsAnswered >= dailyGoal || setsCompleted > 0;

    days.push({
      dateKey,
      shortLabel: localDate.toLocaleDateString(undefined, { weekday: 'short' }),
      dateLabel: localDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      questionsAnswered,
      setsCompleted,
      completed,
      isToday: dateKey === todayKey,
    });
  }

  return days;
}
