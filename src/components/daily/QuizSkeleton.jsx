import React from 'react';

/**
 * Loading skeleton displayed while Gemini generates the 15-question practice set.
 */
export const QuizSkeleton = ({ topic }) => {
  return (
    <div
      id="daily-quiz-skeleton"
      aria-busy="true"
      aria-label="Generating 15 practice questions"
      className="bg-[#0F172A] border border-[#1E293B] p-6 sm:p-8 space-y-6 animate-pulse"
    >
      <div className="flex items-center justify-between border-b border-[#1E293B] pb-4">
        <div className="flex items-center gap-3">
          <div className="h-6 w-32 bg-[#162035] border border-[#25334D]" />
          <div className="h-5 w-28 bg-[#131B2E]" />
        </div>
        <div className="text-xs font-mono text-[#60A5FA] flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#60A5FA] animate-ping" />
          <span>Generating 15 MCQs{topic ? ` on "${topic}"` : ''}...</span>
        </div>
      </div>

      <div className="w-full h-2 bg-[#131B2E]" />

      <div className="space-y-2.5 py-2">
        <div className="h-6 w-11/12 bg-[#162035]" />
        <div className="h-6 w-3/4 bg-[#162035]" />
      </div>

      <div className="space-y-3">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-14 w-full bg-[#131B2E] border border-[#25334D] flex items-center px-4 gap-3"
          >
            <div className="w-5 h-4 bg-[#1E293B]" />
            <div className="h-4 flex-1 bg-[#1E293B]" />
          </div>
        ))}
      </div>

      <div className="pt-4 border-t border-[#1E293B] flex justify-end">
        <div className="h-10 w-40 bg-[#162035] border border-[#25334D]" />
      </div>
    </div>
  );
};

export default QuizSkeleton;
