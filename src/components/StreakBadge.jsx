import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStreakStats } from '../hooks/useStreakStats';

/**
 * Compact 🔥 navbar streak counter derived from Zustand completedDates via useMemo.
 * Triggers a pop animation whenever currentStreak increases.
 */
export const StreakBadge = ({ compact = false, onClick }) => {
  const { currentStreak, longestStreak, todayCompleted, isStreakAtRisk } = useStreakStats();
  const prevStreakRef = useRef(currentStreak);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    let timer;
    if (currentStreak > prevStreakRef.current) {
      setAnimating(true);
      timer = setTimeout(() => setAnimating(false), 950);
    }
    prevStreakRef.current = currentStreak;
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [currentStreak]);

  const titleText = todayCompleted
    ? `Daily goal complete! Current streak: ${currentStreak}d (Best: ${longestStreak}d)`
    : currentStreak > 0
    ? `Streak at risk! Finish today's practice to keep your ${currentStreak}-day streak (Best: ${longestStreak}d)`
    : `Start a daily practice streak today (Best: ${longestStreak}d)`;

  const borderClasses = animating
    ? 'border-orange-400 bg-orange-500/20 text-orange-200 animate-streak-pop'
    : todayCompleted
    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300 hover:border-emerald-400'
    : isStreakAtRisk && currentStreak > 0
    ? 'border-amber-500/60 bg-amber-950/30 text-amber-300 hover:border-amber-400'
    : 'border-[#25334D] bg-[#0F172A] text-[#94A3B8] hover:border-[#60A5FA] hover:text-white';

  return (
    <Link
      to="/daily-practice"
      id={compact ? 'mobile-streak-badge' : 'navbar-streak-badge'}
      onClick={onClick}
      title={titleText}
      className={`relative inline-flex items-center gap-1.5 border font-mono transition-colors cursor-pointer ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
      } ${borderClasses}`}
    >
      <span aria-hidden="true" className={animating ? 'scale-125 transition-transform' : ''}>
        🔥
      </span>
      <span className="font-bold tabular-nums">{currentStreak}</span>
      {!compact && (
        <span className="text-[10px] uppercase tracking-wider opacity-80 hidden xl:inline">
          {currentStreak === 1 ? 'Day' : 'Days'}
        </span>
      )}
      {isStreakAtRisk && currentStreak > 0 && !todayCompleted && (
        <span
          className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"
          aria-label="Streak at risk"
        />
      )}
      {animating && (
        <span className="absolute -top-3 right-1 text-[10px] font-bold text-orange-300 pointer-events-none animate-streak-delta">
          +1
        </span>
      )}
    </Link>
  );
};

export default StreakBadge;
