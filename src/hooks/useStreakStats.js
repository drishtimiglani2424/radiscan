import { useMemo, useState, useEffect } from 'react';
import { useStudyStore } from '../store/useStudyStore';
import { calculateStreakStats, getLocalDateKey, getWeeklyProgress } from '../utils/streak';

/**
 * Derives currentStreak, longestStreak, and weekly progress using useMemo
 * from persisted Zustand completedDates and dailyProgress.
 */
export function useStreakStats() {
  const completedDates = useStudyStore((s) => s.completedDates);
  const dailyGoal = useStudyStore((s) => s.dailyGoal);
  const dailyProgress = useStudyStore((s) => s.dailyProgress);

  // Keep todayKey fresh if the user keeps the tab open past local midnight
  const [todayKey, setTodayKey] = useState(() => getLocalDateKey());

  useEffect(() => {
    const interval = setInterval(() => {
      const nextKey = getLocalDateKey();
      setTodayKey((prev) => (prev === nextKey ? prev : nextKey));
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  const streakStats = useMemo(
    () => calculateStreakStats(completedDates, todayKey),
    [completedDates, todayKey]
  );

  const weeklyProgress = useMemo(
    () => getWeeklyProgress(dailyProgress, completedDates, dailyGoal, todayKey),
    [dailyProgress, completedDates, dailyGoal, todayKey]
  );

  const todayQuestionsAnswered = Number(dailyProgress?.[todayKey]?.questionsAnswered || 0);
  const todaySetsCompleted = Number(dailyProgress?.[todayKey]?.setsCompleted || 0);

  return {
    ...streakStats,
    todayKey,
    dailyGoal,
    todayQuestionsAnswered,
    todaySetsCompleted,
    weeklyProgress,
  };
}
