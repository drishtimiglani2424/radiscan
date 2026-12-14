import React from 'react';

/**
 * Renders one MCQ at a time with progress bar, instant right/wrong feedback,
 * and the 2-3 line explanation.
 */
export const QuizQuestionCard = ({
  question,
  currentIndex,
  totalQuestions,
  score,
  selectedOption,
  onSelectOption,
  onNext,
}) => {
  const isAnswered = selectedOption !== null && selectedOption !== undefined;
  const isCorrect = isAnswered && selectedOption === question.correctIndex;
  const progressPct = Math.round(
    ((currentIndex + (isAnswered ? 1 : 0)) / Math.max(1, totalQuestions)) * 100
  );

  return (
    <div className="bg-[#0F172A] border border-[#1E293B] p-6 sm:p-8 space-y-6 animate-fadeIn">
      {/* Progress Bar */}
      <div className="space-y-2 font-mono text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 bg-[#090D16] text-[#60A5FA] border border-[#25334D] uppercase font-bold">
              Question {String(currentIndex + 1).padStart(2, '0')} // {String(totalQuestions).padStart(2, '0')}
            </span>
            {question.topic && (
              <span className="px-2.5 py-1 bg-[#162035] text-[#CBD5E1] border border-[#1E293B] text-[10px] uppercase">
                {question.topic}
              </span>
            )}
          </div>
          <div className="text-[#94A3B8]">
            Score: <span className="text-[#60A5FA] font-bold">{score}</span> / {currentIndex + (isAnswered ? 1 : 0)}
          </div>
        </div>

        <div className="w-full h-2 bg-[#090D16] border border-[#1E293B] overflow-hidden">
          <div
            className="h-full bg-[#60A5FA] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Question Text */}
      <h2 className="text-lg sm:text-2xl font-bold text-white leading-relaxed font-syne">
        {question.question}
      </h2>

      {/* 4 MCQ Options */}
      <div className="space-y-3 font-mono">
        {question.options.map((option, idx) => {
          let btnClass =
            'bg-[#131B2E] border-[#25334D] text-[#CBD5E1] hover:border-[#60A5FA] hover:text-white';

          if (isAnswered) {
            if (idx === question.correctIndex) {
              btnClass = 'bg-emerald-950/80 border-emerald-500 text-emerald-200';
            } else if (selectedOption === idx) {
              btnClass = 'bg-rose-950/80 border-rose-500 text-rose-200';
            } else {
              btnClass = 'bg-[#0B1120] border-[#1E293B] text-[#64748B] opacity-70';
            }
          }

          return (
            <button
              key={`${question.id}-opt-${idx}`}
              type="button"
              disabled={isAnswered}
              onClick={() => onSelectOption(idx)}
              className={`w-full text-left p-4 border transition-all text-xs sm:text-sm flex items-start justify-between gap-3 ${
                isAnswered ? 'cursor-default' : 'cursor-pointer'
              } ${btnClass}`}
            >
              <div className="flex items-start gap-3">
                <span className="font-bold text-xs mt-0.5 shrink-0">
                  {String.fromCharCode(65 + idx)}.
                </span>
                <span className="leading-relaxed font-sans">{option}</span>
              </div>

              {isAnswered && idx === question.correctIndex && (
                <span className="material-symbols-outlined text-base text-emerald-400 shrink-0">
                  check_circle
                </span>
              )}
              {isAnswered && selectedOption === idx && idx !== question.correctIndex && (
                <span className="material-symbols-outlined text-base text-rose-400 shrink-0">
                  cancel
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Instant Right/Wrong Feedback + Explanation */}
      {isAnswered && (
        <div
          id="daily-question-feedback"
          className={`p-4 border text-xs sm:text-sm leading-relaxed animate-fadeIn ${
            isCorrect
              ? 'bg-emerald-950/40 border-emerald-500 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500 text-rose-200'
          }`}
        >
          <div className="font-mono font-bold mb-1.5 flex items-center gap-1.5 uppercase text-xs">
            <span className="material-symbols-outlined text-base">
              {isCorrect ? 'check_circle' : 'cancel'}
            </span>
            <span>{isCorrect ? 'Correct!' : 'Incorrect'}</span>
          </div>
          <p className="text-[#E2E8F0] font-sans text-xs sm:text-sm leading-relaxed">
            {question.explanation}
          </p>
        </div>
      )}

      {/* Footer Next Button */}
      <div className="pt-4 border-t border-[#1E293B] flex items-center justify-between gap-3 font-mono">
        <span className="text-[11px] text-[#64748B]">
          {isAnswered
            ? 'Review the explanation, then continue.'
            : 'Select an option for instant feedback.'}
        </span>

        <button
          type="button"
          disabled={!isAnswered}
          onClick={onNext}
          className="bg-[#60A5FA] text-[#090D16] disabled:opacity-40 hover:bg-white px-6 py-3 text-xs font-bold uppercase tracking-[2px] transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
        >
          <span>{currentIndex + 1 < totalQuestions ? 'Next Question' : 'View Final Score'}</span>
          <span className="material-symbols-outlined text-sm">arrow_forward</span>
        </button>
      </div>
    </div>
  );
};

export default QuizQuestionCard;
