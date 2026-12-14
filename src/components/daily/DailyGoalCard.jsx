import React from 'react';

const GOAL_PRESETS = [5, 10, 15];

/**
 * Displays Snapchat-style streak stats, "streak at risk" warning,
 * today's completion status, and daily question goal selector.
 */
export const DailyGoalCard = ({
  currentStreak,
  longestStreak,
  todayCompleted,
  isStreakAtRisk,
  dailyGoal,
  todayQuestionsAnswered,
  todaySetsCompleted,
  onSelectGoal,
}) => {
  const goalProgressPct = Math.min(
    100,
    Math.round((todayQuestionsAnswered / Math.max(1, dailyGoal)) * 100)
  );
  const questionsRemaining = Math.max(0, dailyGoal - todayQuestionsAnswered);

  return (
    <div className="bg-[#0B1120] border border-[#1E293B] p-6 flex flex-col justify-between gap-5">
      {/* Top Row: Streak Metrics */}
      <div className="grid grid-cols-2 gap-3 font-mono">
        <div className="p-4 bg-[#0F172A] border border-[#1E293B]">
          <div className="text-[10px] uppercase tracking-wider text-[#64748B] mb-1">
            Current Streak
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl" aria-hidden="true">
              🔥
            </span>
            <span className="text-3xl font-black text-white tabular-nums">
              {currentStreak}
            </span>
            <span className="text-xs text-[#94A3B8]">
              {currentStreak === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div className="p-4 bg-[#0F172A] border border-[#1E293B]">
          <div className="text-[10px] uppercase tracking-wider text-[#64748B] mb-1">
            Longest Streak
          </div>
          <div className="flex items-baseline gap-2">
            <span className="material-symbols-outlined text-xl text-[#60A5FA]">
              military_tech
            </span>
            <span className="text-3xl font-black text-white tabular-nums">
              {longestStreak}
            </span>
            <span className="text-xs text-[#94A3B8]">
              {longestStreak === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>
      </div>

      {/* Streak At Risk Warning OR Completed Banner */}
      {isStreakAtRisk ? (
        <div
          role="status"
          id="streak-at-risk-warning"
          className={`p-3.5 border text-xs flex items-start gap-2.5 ${
            currentStreak > 0
              ? 'bg-amber-950/30 border-amber-500/60 text-amber-200'
              : 'bg-[#0F172A] border-[#25334D] text-[#CBD5E1]'
          }`}
        >
          <span
            className={`material-symbols-outlined text-base shrink-0 mt-0.5 ${
              currentStreak > 0 ? 'text-amber-400' : 'text-[#60A5FA]'
            }`}
          >
            {currentStreak > 0 ? 'warning' : 'local_fire_department'}
          </span>
          <div>
            <div className="font-mono font-bold uppercase tracking-wider text-[11px]">
              {currentStreak > 0 ? 'Streak at Risk Today' : 'Streak at Risk — Today Not Completed'}
            </div>
            <p className="text-[11px] opacity-90 mt-0.5 leading-relaxed">
              {currentStreak > 0
                ? `Complete ${questionsRemaining} more question${questionsRemaining === 1 ? '' : 's'} or finish a 15-question set before midnight to keep your ${currentStreak}-day streak alive.`
                : `Answer ${questionsRemaining} question${questionsRemaining === 1 ? '' : 's'} (or finish a 15-question set) today to start your streak.`}
            </p>
          </div>
        </div>
      ) : (
        <div
          role="status"
          id="streak-completed-banner"
          className="p-3.5 bg-emerald-950/30 border border-emerald-500/50 text-emerald-200 text-xs flex items-start gap-2.5"
        >
          <span className="material-symbols-outlined text-base text-emerald-400 shrink-0 mt-0.5">
            verified
          </span>
          <div>
            <div className="font-mono font-bold uppercase tracking-wider text-[11px]">
              Daily Practice Secured
            </div>
            <p className="text-[11px] opacity-90 mt-0.5">
              Today&apos;s practice is logged ({todayQuestionsAnswered} questions answered
              {todaySetsCompleted > 0 ? `, ${todaySetsCompleted} full set completed` : ''}).
            </p>
          </div>
        </div>
      )}

      {/* Daily Goal Setting + Today Progress Bar */}
      <div className="space-y-3 pt-1 border-t border-[#1E293B]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
              Daily Question Goal
            </div>
            <div className="text-xs font-mono text-white mt-0.5">
              <span className="text-[#60A5FA] font-bold">{todayQuestionsAnswered}</span> / {dailyGoal} questions today
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono" role="group" aria-label="Daily goal preset">
            {GOAL_PRESETS.map((preset) => {
              const active = dailyGoal === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectGoal(preset)}
                  className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#60A5FA] border-[#60A5FA] text-[#090D16] font-bold'
                      : 'bg-[#0F172A] border-[#25334D] text-[#94A3B8] hover:border-[#60A5FA] hover:text-white'
                  }`}
                >
                  {preset} Qs
                </button>
              );
            })}
          </div>
        </div>

        <div className="w-full h-2 bg-[#090D16] border border-[#1E293B] overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              todayCompleted ? 'bg-emerald-400' : 'bg-[#60A5FA]'
            }`}
            style={{ width: `${goalProgressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export default DailyGoalCard;
