import React, { useState } from 'react';
import { Link } from 'react-router-dom';

/**
 * Final score screen after completing all 15 Daily Practice questions.
 * Includes accuracy summary, streak confirmation, and full question review.
 */
export const QuizSummary = ({
  topic,
  questions,
  answers,
  score,
  currentStreak,
  longestStreak,
  onRegenerateSameTopic,
  onNewTopic,
}) => {
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'missed'
  const total = questions.length;
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

  const reviewItems = questions
    .map((q, idx) => ({
      ...q,
      index: idx,
      chosenIndex: answers[idx],
      isCorrect: answers[idx] === q.correctIndex,
    }))
    .filter((item) => (filterMode === 'missed' ? !item.isCorrect : true));

  const missedCount = questions.length - score;

  return (
    <div id="daily-quiz-summary" className="bg-[#0F172A] border border-[#1E293B] p-6 sm:p-10 space-y-8 animate-fadeIn">
      <div className="text-center space-y-4">
        <div className="w-16 h-16 bg-[#162035] border border-[#60A5FA] flex items-center justify-center mx-auto text-[#60A5FA]">
          <span className="material-symbols-outlined text-3xl">emoji_events</span>
        </div>

        <div>
          <div className="text-[10px] font-mono uppercase tracking-[3px] text-[#60A5FA] mb-1">
            DAILY PRACTICE COMPLETE // {topic}
          </div>
          <h2 className="text-3xl sm:text-4xl font-black uppercase text-white font-syne">
            Session Score Summary
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto pt-2 font-mono">
          <div className="p-5 bg-[#090D16] border border-[#25334D]">
            <div className="text-[10px] text-[#64748B] uppercase">Accuracy</div>
            <div className="text-4xl font-black text-[#60A5FA] mt-1">{percentage}%</div>
            <div className="text-xs text-[#94A3B8] mt-1">
              {score} / {total} correct
            </div>
          </div>

          <div className="p-5 bg-[#090D16] border border-emerald-500/40">
            <div className="text-[10px] text-emerald-400 uppercase">Current Streak</div>
            <div className="text-4xl font-black text-white mt-1">🔥 {currentStreak}</div>
            <div className="text-xs text-[#94A3B8] mt-1">Today marked complete</div>
          </div>

          <div className="p-5 bg-[#090D16] border border-[#25334D]">
            <div className="text-[10px] text-[#64748B] uppercase">Longest Streak</div>
            <div className="text-4xl font-black text-white mt-1">{longestStreak}d</div>
            <div className="text-xs text-[#94A3B8] mt-1">Personal record</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2 font-mono">
          <button
            type="button"
            onClick={onRegenerateSameTopic}
            className="px-6 py-3 bg-[#60A5FA] text-[#090D16] hover:bg-white font-bold text-xs uppercase tracking-[1.5px] transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-sm">refresh</span>
            <span>New 15 on &ldquo;{topic}&rdquo;</span>
          </button>

          <button
            type="button"
            onClick={onNewTopic}
            className="px-6 py-3 bg-[#131B2E] text-white border border-[#25334D] hover:border-[#60A5FA] font-bold text-xs uppercase tracking-[1.5px] transition-colors cursor-pointer"
          >
            Try Different Topic
          </button>

          {missedCount > 0 && (
            <Link
              to="/mistake-notebook"
              className="px-6 py-3 bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25 font-bold text-xs uppercase tracking-[1.5px] transition-colors"
            >
              Review {missedCount} in Mistake Notebook
            </Link>
          )}
        </div>
      </div>

      {/* Answer Breakdown */}
      <div className="border-t border-[#1E293B] pt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono">
          <h3 className="text-xs uppercase tracking-[2px] text-[#60A5FA] font-bold">
            Question Breakdown
          </h3>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1 border cursor-pointer transition-colors ${
                filterMode === 'all'
                  ? 'bg-[#60A5FA] text-[#090D16] border-[#60A5FA] font-bold'
                  : 'bg-[#090D16] text-[#94A3B8] border-[#1E293B] hover:text-white'
              }`}
            >
              All ({total})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('missed')}
              className={`px-3 py-1 border cursor-pointer transition-colors ${
                filterMode === 'missed'
                  ? 'bg-rose-500 text-white border-rose-500 font-bold'
                  : 'bg-[#090D16] text-[#94A3B8] border-[#1E293B] hover:text-white'
              }`}
            >
              Missed ({missedCount})
            </button>
          </div>
        </div>

        {reviewItems.length === 0 ? (
          <div className="p-6 bg-[#090D16] border border-emerald-500/40 text-center text-xs font-mono text-emerald-300">
            Perfect score — zero missed questions in this set!
          </div>
        ) : (
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {reviewItems.map((item) => (
              <div
                key={item.id}
                className={`p-4 bg-[#090D16] border space-y-2 ${
                  item.isCorrect ? 'border-emerald-500/30' : 'border-rose-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="text-[#64748B] uppercase">
                    Q{item.index + 1} // {item.topic}
                  </span>
                  <span
                    className={`font-bold uppercase ${
                      item.isCorrect ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {item.isCorrect ? 'Correct' : 'Incorrect'}
                  </span>
                </div>
                <div className="text-sm font-semibold text-white">{item.question}</div>
                <div className="text-xs font-mono space-y-1">
                  {!item.isCorrect && item.chosenIndex !== undefined && (
                    <div className="text-rose-300">
                      Your answer: {String.fromCharCode(65 + item.chosenIndex)}.{' '}
                      {item.options[item.chosenIndex]}
                    </div>
                  )}
                  <div className="text-emerald-300">
                    Correct answer: {String.fromCharCode(65 + item.correctIndex)}.{' '}
                    {item.options[item.correctIndex]}
                  </div>
                </div>
                <p className="text-xs text-[#94A3B8] leading-relaxed">{item.explanation}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default QuizSummary;
