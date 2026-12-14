import React from 'react';

/**
 * Weekly progress bar chart built strictly with plain divs (no chart library).
 * Renders the last 7 local calendar days with an aligned daily goal line.
 */
export const WeeklyProgressChart = ({ weeklyProgress, dailyGoal }) => {
  const maxQuestions = Math.max(
    dailyGoal,
    ...weeklyProgress.map((d) => d.questionsAnswered),
    1
  );
  const goalLineBottomPct = Math.min(100, Math.round((dailyGoal / maxQuestions) * 100));
  const completedDaysCount = weeklyProgress.filter((d) => d.completed).length;

  return (
    <div className="bg-[#0B1120] border border-[#1E293B] p-6 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[2px] text-[#60A5FA]">
            7-DAY CADENCE
          </div>
          <h2 className="text-base font-bold uppercase text-white font-syne mt-0.5">
            Weekly Progress
          </h2>
        </div>
        <div className="text-right font-mono">
          <div className="text-xs font-bold text-white">{completedDaysCount} / 7 Days</div>
          <div className="text-[10px] text-[#64748B]">Goal: {dailyGoal} Qs/day</div>
        </div>
      </div>

      {/* Plain-div bar chart */}
      <div className="pt-4 pb-1 font-mono">
        {/* Top question counts row */}
        <div className="grid grid-cols-7 gap-2 sm:gap-3 mb-1.5">
          {weeklyProgress.map((day) => (
            <div
              key={`${day.dateKey}-count`}
              className={`text-center text-[10px] tabular-nums ${
                day.completed
                  ? 'text-emerald-400 font-bold'
                  : day.questionsAnswered > 0
                  ? 'text-[#60A5FA]'
                  : 'text-[#475569]'
              }`}
            >
              {day.questionsAnswered}
            </div>
          ))}
        </div>

        {/* Bar tracks + exact goal reference line */}
        <div className="relative h-28">
          <div
            className="absolute left-0 right-0 border-t border-dashed border-[#60A5FA]/50 pointer-events-none z-10"
            style={{ bottom: `${goalLineBottomPct}%` }}
          >
            <span className="absolute -top-4 right-0 text-[9px] text-[#60A5FA] bg-[#0B1120] px-1">
              GOAL {dailyGoal}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 sm:gap-3 h-full items-end">
            {weeklyProgress.map((day) => {
              const heightPct =
                day.questionsAnswered > 0
                  ? Math.max(8, Math.round((day.questionsAnswered / maxQuestions) * 100))
                  : 0;

              const barColor = day.completed
                ? 'bg-emerald-400 border-emerald-300/60'
                : day.questionsAnswered > 0
                ? 'bg-[#60A5FA] border-[#60A5FA]'
                : 'bg-[#131B2E] border-[#1E293B]';

              return (
                <div
                  key={day.dateKey}
                  title={`${day.dateLabel}: ${day.questionsAnswered} question${day.questionsAnswered === 1 ? '' : 's'}${day.completed ? ' (Completed)' : ''}`}
                  className="h-full flex justify-center"
                >
                  <div className="w-full max-w-[34px] h-full bg-[#090D16] border border-[#1E293B] flex items-end p-0.5">
                    <div
                      className={`w-full transition-all duration-500 border ${barColor}`}
                      style={{
                        height: heightPct > 0 ? `${heightPct}%` : '4px',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom day labels row */}
        <div className="grid grid-cols-7 gap-2 sm:gap-3 mt-2">
          {weeklyProgress.map((day) => (
            <div
              key={`${day.dateKey}-label`}
              className={`text-center text-[10px] uppercase tracking-wider ${
                day.isToday ? 'text-[#60A5FA] font-bold' : 'text-[#64748B]'
              }`}
            >
              {day.isToday ? 'Today' : day.shortLabel}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1E293B] text-[10px] font-mono text-[#64748B]">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-emerald-400 inline-block" />
            <span>Completed</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#60A5FA] inline-block" />
            <span>In Progress</span>
          </span>
        </div>
        <span>Local calendar days</span>
      </div>
    </div>
  );
};

export default WeeklyProgressChart;
