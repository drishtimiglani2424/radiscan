import React, { useState, useRef, useEffect } from 'react';
import { generateDailyPracticeQuiz } from '../services/gemini';
import { useStudyStore } from '../store/useStudyStore';
import { useStreakStats } from '../hooks/useStreakStats';
import { DailyGoalCard } from './daily/DailyGoalCard';
import { WeeklyProgressChart } from './daily/WeeklyProgressChart';
import { QuizSkeleton } from './daily/QuizSkeleton';
import { QuizQuestionCard } from './daily/QuizQuestionCard';
import { QuizSummary } from './daily/QuizSummary';

const SUGGESTED_TOPICS = [
  'Distal Radius Fractures',
  'Scaphoid & Carpal Instability',
  'Proximal Femur & Hip Trauma',
  'Pediatric Elbow Ossification',
  'Ankle Mortise & Weber Classification',
];

export const DailyPractice = () => {
  const setDailyGoal = useStudyStore((s) => s.setDailyGoal);
  const recordDailyQuestionAnswered = useStudyStore((s) => s.recordDailyQuestionAnswered);
  const completeDailyQuizSet = useStudyStore((s) => s.completeDailyQuizSet);
  const recordAnswer = useStudyStore((s) => s.recordAnswer);

  const {
    currentStreak,
    longestStreak,
    todayCompleted,
    isStreakAtRisk,
    dailyGoal,
    todayQuestionsAnswered,
    todaySetsCompleted,
    weeklyProgress,
  } = useStreakStats();

  const [topicInput, setTopicInput] = useState('');
  const [activeTopic, setActiveTopic] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'error' | 'active' | 'completed'
  const [errorMessage, setErrorMessage] = useState('');
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [score, setScore] = useState(0);

  const abortControllerRef = useRef(null);
  const topicInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const startQuizGeneration = async (requestedTopic) => {
    const cleanTopic = String(requestedTopic ?? topicInput).trim();
    if (!cleanTopic) {
      setStatus('error');
      setErrorMessage('Enter a study topic first (for example: "Distal Radius Fractures").');
      topicInputRef.current?.focus();
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setActiveTopic(cleanTopic);
    setStatus('loading');
    setErrorMessage('');
    setQuestions([]);
    setCurrentIndex(0);
    setAnswers({});
    setScore(0);

    try {
      const generated = await generateDailyPracticeQuiz(cleanTopic, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;

      setQuestions(generated);
      setStatus('active');
    } catch (err) {
      if (controller.signal.aborted || err?.code === 'ABORTED') return;
      setErrorMessage(
        err?.message || 'Unable to generate quiz questions right now. Please try again.'
      );
      setStatus('error');
    }
  };

  const handleSubmitTopic = (e) => {
    e.preventDefault();
    startQuizGeneration(topicInput);
  };

  const handleSelectOption = (optionIndex) => {
    if (answers[currentIndex] !== undefined) return;
    const currentQ = questions[currentIndex];
    if (!currentQ) return;

    setAnswers((prev) => ({ ...prev, [currentIndex]: optionIndex }));
    if (optionIndex === currentQ.correctIndex) {
      setScore((prev) => prev + 1);
    }

    // Track question answered toward daily goal & streak in persisted Zustand store
    recordDailyQuestionAnswered(1);

    // Auto-capture wrong answers (or advance retry mastery) in Mistake Notebook
    recordAnswer({
      question: currentQ.question,
      options: currentQ.options,
      chosenIndex: optionIndex,
      correctIndex: currentQ.correctIndex,
      explanation: currentQ.explanation,
      topic: currentQ.topic || activeTopic,
      source: 'Daily Practice',
    });
  };

  const handleNextQuestion = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      completeDailyQuizSet({
        topic: activeTopic,
        score,
        totalQuestions: questions.length,
      });
      setStatus('completed');
    }
  };

  const handleTryNewTopic = () => {
    setStatus('idle');
    setQuestions([]);
    setCurrentIndex(0);
    setAnswers({});
    setScore(0);
    setTopicInput('');
    setTimeout(() => topicInputRef.current?.focus(), 0);
  };

  const currentQuestion = questions[currentIndex];

  return (
    <main className="pt-24 pb-28 min-h-screen bg-[#090D16] text-[#F8FAFC]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Page Header */}
        <div className="pb-6 border-b border-[#1E293B] flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#60A5FA] uppercase tracking-[3px] mb-2">
              <span className="material-symbols-outlined text-sm">local_fire_department</span>
              <span>DAILY PRACTICE // AI QUIZ &amp; STREAK LAB</span>
            </div>
            <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tight text-white font-syne">
              Daily Practice
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-2 font-sans max-w-2xl">
              Generate a fresh 15-question MCQ set on any topic, get instant explanations, and protect your daily study streak.
            </p>
          </div>

          <div className="font-mono text-xs bg-[#0B1120] border border-[#1E293B] px-4 py-3 shrink-0">
            <div className="text-[10px] uppercase text-[#64748B]">Completion Rule</div>
            <div className="text-white font-bold mt-0.5">
              {dailyGoal} Qs or 1 full 15-Q set / day
            </div>
          </div>
        </div>

        {/* Streak & Weekly Progress Overview */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <DailyGoalCard
            currentStreak={currentStreak}
            longestStreak={longestStreak}
            todayCompleted={todayCompleted}
            isStreakAtRisk={isStreakAtRisk}
            dailyGoal={dailyGoal}
            todayQuestionsAnswered={todayQuestionsAnswered}
            todaySetsCompleted={todaySetsCompleted}
            onSelectGoal={setDailyGoal}
          />
          <WeeklyProgressChart weeklyProgress={weeklyProgress} dailyGoal={dailyGoal} />
        </section>

        {/* Topic Generator Panel */}
        <section className="bg-[#0B1120] border border-[#1E293B] p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[2px] text-[#60A5FA]">
                GEMINI STRUCTURED GENERATOR // 15 MCQS
              </div>
              <h2 className="text-lg font-bold uppercase text-white font-syne mt-0.5">
                Choose a Practice Topic
              </h2>
            </div>
            {status === 'active' && (
              <span className="font-mono text-[11px] text-[#94A3B8] bg-[#0F172A] border border-[#1E293B] px-3 py-1">
                Active: <strong className="text-white">{activeTopic}</strong>
              </span>
            )}
          </div>

          <form onSubmit={handleSubmitTopic} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 font-mono">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-base text-[#64748B]">
                auto_awesome
              </span>
              <input
                ref={topicInputRef}
                id="daily-topic-input"
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                disabled={status === 'loading'}
                placeholder="Enter any topic (e.g. Distal radius fractures, Chest X-ray signs, Brachial plexus...)"
                className="w-full bg-[#090D16] border border-[#25334D] pl-10 pr-4 py-3 text-xs sm:text-sm text-white placeholder-[#64748B] focus:outline-none focus:border-[#60A5FA] disabled:opacity-60 transition-colors"
              />
            </div>

            <button
              id="btn-generate-daily-quiz"
              type="submit"
              disabled={status === 'loading'}
              className="px-6 py-3 bg-[#60A5FA] hover:bg-white text-[#090D16] disabled:opacity-60 font-mono font-bold text-xs uppercase tracking-[1.5px] transition-colors cursor-pointer disabled:cursor-wait flex items-center justify-center gap-2 shrink-0"
            >
              <span className="material-symbols-outlined text-base">bolt</span>
              <span>{status === 'loading' ? 'Generating...' : 'Generate 15 questions'}</span>
            </button>
          </form>

          {/* Quick topic chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1 font-mono">
            <span className="text-[10px] uppercase tracking-wider text-[#64748B]">
              Quick topics:
            </span>
            {SUGGESTED_TOPICS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={status === 'loading'}
                onClick={() => setTopicInput(suggestion)}
                className="text-[11px] px-2.5 py-1 bg-[#0F172A] border border-[#1E293B] hover:border-[#60A5FA] text-[#94A3B8] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </section>

        {/* Main Quiz Area */}
        {status === 'loading' && <QuizSkeleton topic={activeTopic} />}

        {status === 'error' && (
          <div
            id="daily-quiz-error"
            role="alert"
            className="bg-rose-950/20 border border-rose-500/60 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-2xl text-rose-400 shrink-0 mt-0.5">
                error_outline
              </span>
              <div>
                <h3 className="font-mono text-sm font-bold uppercase text-rose-200">
                  Could Not Generate Practice Set
                </h3>
                <p className="text-xs sm:text-sm text-rose-100/90 mt-1 leading-relaxed">
                  {errorMessage}
                </p>
              </div>
            </div>

            <button
              id="btn-retry-daily-quiz"
              type="button"
              onClick={() => startQuizGeneration(activeTopic || topicInput)}
              className="px-5 py-2.5 bg-rose-500 hover:bg-rose-400 text-white font-mono font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <span className="material-symbols-outlined text-sm">refresh</span>
              <span>Retry</span>
            </button>
          </div>
        )}

        {status === 'active' && currentQuestion && (
          <QuizQuestionCard
            question={currentQuestion}
            currentIndex={currentIndex}
            totalQuestions={questions.length}
            score={score}
            selectedOption={answers[currentIndex] ?? null}
            onSelectOption={handleSelectOption}
            onNext={handleNextQuestion}
          />
        )}

        {status === 'completed' && (
          <QuizSummary
            topic={activeTopic}
            questions={questions}
            answers={answers}
            score={score}
            currentStreak={currentStreak}
            longestStreak={longestStreak}
            onRegenerateSameTopic={() => startQuizGeneration(activeTopic)}
            onNewTopic={handleTryNewTopic}
          />
        )}
      </div>
    </main>
  );
};

export default DailyPractice;
