import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BookMarked,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Play,
  RotateCcw,
  Sparkles,
  Filter,
  Loader2,
  ArrowLeft,
  Trophy,
  X,
} from 'lucide-react';
import { useStudyStore } from '../store/useStudyStore';
import { generateMistakeExplanation } from '../services/gemini';
import { QuizQuestionCard } from './daily/QuizQuestionCard';

// Prevents duplicate in-flight Gemini explanation requests across re-renders / StrictMode
const inFlightExplanationIds = new Set();

function formatMistakeDate(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md bg-[#0F172A] border border-[#25334D] p-6 space-y-5 shadow-2xl animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] pb-3">
          <div className="flex items-center gap-2 text-rose-400">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <h3
              id="confirm-dialog-title"
              className="text-sm font-mono font-bold uppercase tracking-wider text-white"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="text-[#94A3B8] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[#CBD5E1] font-sans leading-relaxed">
          {description}
        </p>

        <div className="flex items-center justify-end gap-3 pt-2 font-mono">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-[#131B2E] border border-[#25334D] hover:border-[#60A5FA] text-[#94A3B8] hover:text-white text-xs uppercase tracking-wider transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function MistakeSummaryCard({ mistake, onRequestDelete, onCacheExplanation }) {
  const cardRef = useRef(null);
  const [hasBeenViewed, setHasBeenViewed] = useState(false);
  const [isGeneratingWhy, setIsGeneratingWhy] = useState(false);
  const [whyError, setWhyError] = useState('');
  const [expanded, setExpanded] = useState(false);

  const isMastered = mistake.status === 'mastered';

  const triggerLazyExplanation = useCallback(async () => {
    if (mistake.explanation || inFlightExplanationIds.has(mistake.id)) {
      return;
    }

    inFlightExplanationIds.add(mistake.id);
    setIsGeneratingWhy(true);
    setWhyError('');

    try {
      const generated = await generateMistakeExplanation({
        question: mistake.question,
        options: mistake.options,
        chosenAnswer: mistake.chosenAnswer,
        correctAnswer: mistake.correctAnswer,
        topic: mistake.topic,
      });
      onCacheExplanation(mistake.id, generated);
    } catch (err) {
      setWhyError(err?.message || 'Unable to generate explanation right now.');
    } finally {
      inFlightExplanationIds.delete(mistake.id);
      setIsGeneratingWhy(false);
    }
  }, [mistake, onCacheExplanation]);

  // Observe first view in viewport so missing explanations are generated lazily once
  useEffect(() => {
    if (mistake.explanation || hasBeenViewed) return undefined;

    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setHasBeenViewed(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setHasBeenViewed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [mistake.explanation, hasBeenViewed]);

  useEffect(() => {
    if (hasBeenViewed && !mistake.explanation && !whyError) {
      triggerLazyExplanation();
    }
  }, [hasBeenViewed, mistake.explanation, whyError, triggerLazyExplanation]);

  return (
    <article
      ref={cardRef}
      className={`bg-[#0F172A] border p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors ${
        isMastered
          ? 'border-emerald-500/40 hover:border-emerald-400'
          : 'border-[#1E293B] hover:border-[#60A5FA]'
      }`}
    >
      <div className="space-y-3">
        {/* Card Meta Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2 py-0.5 border font-bold inline-flex items-center gap-1 ${
                isMastered
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              }`}
            >
              {isMastered ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <AlertCircle className="w-3 h-3" />
              )}
              <span>{mistake.status}</span>
            </span>

            <span className="px-2 py-0.5 bg-[#162035] border border-[#25334D] text-[#94A3B8]">
              Retry Streak: {mistake.correctStreakInRetry || 0}/2
            </span>

            <span className="px-2 py-0.5 bg-[#090D16] border border-[#1E293B] text-rose-300">
              Missed {mistake.wrongCount || 1}×
            </span>
          </div>

          <button
            type="button"
            onClick={() => onRequestDelete(mistake)}
            title="Delete this mistake"
            aria-label={`Delete mistake: ${mistake.question}`}
            className="p-1.5 text-[#64748B] hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Question */}
        <h3 className="text-base sm:text-lg font-bold text-white font-syne leading-snug">
          {mistake.question}
        </h3>

        {/* Chosen vs Correct Comparison */}
        <div className="bg-[#090D16] border border-[#1E293B] p-3.5 text-xs sm:text-sm font-sans leading-relaxed">
          <p className="text-[#CBD5E1]">
            You chose{' '}
            <span className="text-rose-300 font-semibold">
              {mistake.chosenAnswer || '—'}
            </span>
            , correct answer is{' '}
            <span className="text-emerald-300 font-semibold">
              {mistake.correctAnswer || '—'}
            </span>
            .
          </p>
        </div>

        {/* 2-3 Line Why Explanation (or Lazy Gemini Generation) */}
        <div className="bg-[#0B1120] border border-[#1E293B] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#60A5FA]">
            <span className="inline-flex items-center gap-1 font-bold">
              <Sparkles className="w-3 h-3" />
              <span>Why</span>
            </span>
            {mistake.explanation && mistake.explanation.length > 180 && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="text-[#94A3B8] hover:text-white cursor-pointer"
              >
                {expanded ? 'Show less' : 'Show more'}
              </button>
            )}
          </div>

          {mistake.explanation ? (
            <p
              className={`text-xs sm:text-sm text-[#94A3B8] font-sans leading-relaxed ${
                expanded ? '' : 'line-clamp-3'
              }`}
            >
              {mistake.explanation}
            </p>
          ) : isGeneratingWhy ? (
            <div className="flex items-center gap-2 text-xs font-mono text-[#60A5FA] py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>Generating 2-line explanation via Gemini...</span>
            </div>
          ) : whyError ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-rose-300 font-sans">{whyError}</span>
              <button
                type="button"
                onClick={() => {
                  setWhyError('');
                  triggerLazyExplanation();
                }}
                className="text-[11px] font-mono uppercase text-[#60A5FA] hover:underline cursor-pointer"
              >
                Retry AI summary
              </button>
            </div>
          ) : (
            <p className="text-xs font-mono text-[#64748B]">
              Preparing concise explanation...
            </p>
          )}
        </div>
      </div>

      {/* Card Footer */}
      <div className="pt-3 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#64748B] uppercase">
        <span>Source: {mistake.source || 'Quiz'}</span>
        <span>{formatMistakeDate(mistake.timestamp)}</span>
      </div>
    </article>
  );
}

export const MistakeNotebook = () => {
  const mistakes = useStudyStore((s) => s.mistakes) || [];
  const recordAnswer = useStudyStore((s) => s.recordAnswer);
  const cacheMistakeExplanation = useStudyStore((s) => s.cacheMistakeExplanation);
  const deleteMistake = useStudyStore((s) => s.deleteMistake);
  const clearMistakes = useStudyStore((s) => s.clearMistakes);

  // Filters
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('all'); // 'all' | 'needs practice' | 'mastered'

  // Confirm Dialog state
  const [confirmState, setConfirmState] = useState(null);
  // { type: 'clear_all' } | { type: 'delete_one', mistake }

  // Practice Mistakes Quiz Mode state
  const [practiceMode, setPracticeMode] = useState('idle'); // 'idle' | 'active' | 'completed'
  const [practiceQueue, setPracticeQueue] = useState([]);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [practiceAnswers, setPracticeAnswers] = useState({});
  const [practiceScore, setPracticeScore] = useState(0);
  const [newlyMasteredIds, setNewlyMasteredIds] = useState([]);

  const totalCount = mistakes.length;
  const masteredCount = useMemo(
    () => mistakes.filter((m) => m.status === 'mastered').length,
    [mistakes]
  );
  const needsPracticeCount = totalCount - masteredCount;

  const uniqueTopics = useMemo(() => {
    const topics = new Set(
      mistakes.map((m) => (m.topic && m.topic.trim()) || 'General Radiology')
    );
    return ['All', ...Array.from(topics).sort((a, b) => a.localeCompare(b))];
  }, [mistakes]);

  // Reset topic filter if deleted items remove the active topic
  useEffect(() => {
    if (selectedTopic !== 'All' && !uniqueTopics.includes(selectedTopic)) {
      setSelectedTopic('All');
    }
  }, [selectedTopic, uniqueTopics]);

  const filteredMistakes = useMemo(() => {
    return mistakes.filter((m) => {
      const mTopic = (m.topic && m.topic.trim()) || 'General Radiology';
      const matchesTopic = selectedTopic === 'All' || mTopic === selectedTopic;
      const matchesStatus =
        selectedStatus === 'all' || m.status === selectedStatus;
      return matchesTopic && matchesStatus;
    });
  }, [mistakes, selectedTopic, selectedStatus]);

  const groupedByTopic = useMemo(() => {
    const groups = new Map();
    filteredMistakes.forEach((m) => {
      const topicName = (m.topic && m.topic.trim()) || 'General Radiology';
      if (!groups.has(topicName)) {
        groups.set(topicName, []);
      }
      groups.get(topicName).push(m);
    });
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredMistakes]);

  // Start a Practice Mistakes quiz using saved mistakes (prioritizing "needs practice")
  const startPracticeSession = (onlyNeedsPractice = true) => {
    if (mistakes.length === 0) return;

    const needsPracticeItems = mistakes.filter((m) => m.status !== 'mastered');
    const sourcePool =
      onlyNeedsPractice && needsPracticeItems.length > 0
        ? needsPracticeItems
        : mistakes;

    const queue = sourcePool.map((m) => ({
      id: m.id,
      question: m.question,
      options: m.options,
      correctIndex:
        typeof m.correctIndex === 'number'
          ? m.correctIndex
          : Math.max(0, m.options.indexOf(m.correctAnswer)),
      explanation:
        m.explanation ||
        `The correct answer is "${m.correctAnswer}". Review this concept in your Mistake Notebook.`,
      topic: m.topic,
      source: m.source,
    }));

    setPracticeQueue(queue);
    setPracticeIndex(0);
    setPracticeAnswers({});
    setPracticeScore(0);
    setNewlyMasteredIds([]);
    setPracticeMode('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePracticeSelectOption = (optionIndex) => {
    if (practiceAnswers[practiceIndex] !== undefined) return;
    const currentQ = practiceQueue[practiceIndex];
    if (!currentQ) return;

    const wasMastered =
      mistakes.find((m) => m.id === currentQ.id)?.status === 'mastered';

    setPracticeAnswers((prev) => ({ ...prev, [practiceIndex]: optionIndex }));
    const isCorrect = optionIndex === currentQ.correctIndex;
    if (isCorrect) {
      setPracticeScore((prev) => prev + 1);
    }

    recordAnswer({
      question: currentQ.question,
      options: currentQ.options,
      chosenIndex: optionIndex,
      correctIndex: currentQ.correctIndex,
      explanation: currentQ.explanation,
      topic: currentQ.topic,
      source: currentQ.source || 'Mistake Practice',
    });

    if (isCorrect && !wasMastered) {
      const updated = useStudyStore
        .getState()
        .mistakes.find((m) => m.id === currentQ.id);
      if (updated?.status === 'mastered') {
        setNewlyMasteredIds((prev) =>
          prev.includes(currentQ.id) ? prev : [...prev, currentQ.id]
        );
      }
    }
  };

  const handlePracticeNext = () => {
    if (practiceIndex + 1 < practiceQueue.length) {
      setPracticeIndex((prev) => prev + 1);
    } else {
      setPracticeMode('completed');
    }
  };

  const handleConfirmAction = () => {
    if (!confirmState) return;
    if (confirmState.type === 'clear_all') {
      clearMistakes();
    } else if (confirmState.type === 'delete_one' && confirmState.mistake) {
      deleteMistake(confirmState.mistake.id);
    }
    setConfirmState(null);
  };

  const currentPracticeQ = practiceQueue[practiceIndex];
  const liveCurrentMistake = currentPracticeQ
    ? mistakes.find((m) => m.id === currentPracticeQ.id)
    : null;

  // =========================================================================
  // PRACTICE MISTAKES QUIZ VIEW
  // =========================================================================
  if (practiceMode === 'active' && currentPracticeQ) {
    const liveStreak = liveCurrentMistake?.correctStreakInRetry ?? 0;
    const liveStatus = liveCurrentMistake?.status ?? 'needs practice';

    return (
      <main className="pt-24 pb-28 min-h-screen bg-[#090D16] text-[#F8FAFC]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
            <button
              type="button"
              onClick={() => setPracticeMode('idle')}
              className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#94A3B8] hover:text-[#60A5FA] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Mistake Notebook</span>
            </button>

            <div className="flex items-center gap-2 font-mono text-xs">
              <span
                className={`px-2.5 py-1 border uppercase font-bold ${
                  liveStatus === 'mastered'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                }`}
              >
                {liveStatus === 'mastered'
                  ? 'Mastered (2/2)'
                  : `Retry Streak: ${liveStreak}/2`}
              </span>
            </div>
          </div>

          <QuizQuestionCard
            question={currentPracticeQ}
            currentIndex={practiceIndex}
            totalQuestions={practiceQueue.length}
            score={practiceScore}
            selectedOption={practiceAnswers[practiceIndex] ?? null}
            onSelectOption={handlePracticeSelectOption}
            onNext={handlePracticeNext}
          />
        </div>
      </main>
    );
  }

  if (practiceMode === 'completed') {
    const pct =
      practiceQueue.length > 0
        ? Math.round((practiceScore / practiceQueue.length) * 100)
        : 0;

    return (
      <main className="pt-24 pb-28 min-h-screen bg-[#090D16] text-[#F8FAFC]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <div className="bg-[#0F172A] border border-[#1E293B] p-8 sm:p-10 text-center space-y-6 animate-fadeIn">
            <div className="w-16 h-16 bg-[#162035] border border-[#60A5FA] flex items-center justify-center mx-auto text-[#60A5FA]">
              <Trophy className="w-8 h-8" />
            </div>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-[3px] text-[#60A5FA] mb-1">
                MISTAKE PRACTICE COMPLETE
              </div>
              <h1 className="text-3xl sm:text-4xl font-black uppercase text-white font-syne">
                Review Session Complete
              </h1>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
              <div className="p-4 bg-[#090D16] border border-[#25334D]">
                <div className="text-[10px] text-[#64748B] uppercase">Score</div>
                <div className="text-3xl font-black text-[#60A5FA] mt-1">{pct}%</div>
                <div className="text-xs text-[#94A3B8] mt-1">
                  {practiceScore} / {practiceQueue.length} correct
                </div>
              </div>

              <div className="p-4 bg-[#090D16] border border-emerald-500/40">
                <div className="text-[10px] text-emerald-400 uppercase">
                  Newly Mastered
                </div>
                <div className="text-3xl font-black text-white mt-1">
                  {newlyMasteredIds.length}
                </div>
                <div className="text-xs text-[#94A3B8] mt-1">2 correct in a row</div>
              </div>

              <div className="p-4 bg-[#090D16] border border-[#25334D]">
                <div className="text-[10px] text-[#64748B] uppercase">
                  Still Needs Practice
                </div>
                <div className="text-3xl font-black text-amber-300 mt-1">
                  {needsPracticeCount}
                </div>
                <div className="text-xs text-[#94A3B8] mt-1">Remaining in notebook</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 font-mono">
              {needsPracticeCount > 0 && (
                <button
                  type="button"
                  onClick={() => startPracticeSession(true)}
                  className="px-6 py-3 bg-[#60A5FA] text-[#090D16] hover:bg-white font-bold text-xs uppercase tracking-[1.5px] transition-colors cursor-pointer inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Practice Remaining ({needsPracticeCount})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPracticeMode('idle')}
                className="px-6 py-3 bg-[#131B2E] text-white border border-[#25334D] hover:border-[#60A5FA] font-bold text-xs uppercase tracking-[1.5px] transition-colors cursor-pointer"
              >
                Back to Mistake Notebook
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // =========================================================================
  // MAIN MISTAKE NOTEBOOK VIEW
  // =========================================================================
  return (
    <main className="pt-24 pb-28 min-h-screen bg-[#090D16] text-[#F8FAFC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Page Header */}
        <div className="pb-8 border-b border-[#1E293B] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#60A5FA] uppercase tracking-[3px] mb-3">
              <BookMarked className="w-4 h-4" />
              <span>ADAPTIVE REVIEW // MISTAKE NOTEBOOK</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tight text-white font-syne">
              Mistake Notebook
            </h1>
            <p className="text-[#94A3B8] text-sm mt-2 max-w-2xl font-sans leading-relaxed">
              Every missed MCQ across Daily Practice, Diagnostic Quizzes, and Workspace Case Quizzes is captured here automatically. Answer a saved mistake correctly twice in a row during practice to mark it mastered.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono">
            <button
              type="button"
              id="btn-practice-mistakes"
              disabled={totalCount === 0}
              onClick={() => startPracticeSession(true)}
              className="px-5 py-3 bg-[#60A5FA] hover:bg-white text-[#090D16] disabled:opacity-40 disabled:cursor-not-allowed font-bold text-xs uppercase tracking-[1.5px] transition-colors cursor-pointer inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>Practice mistakes</span>
            </button>

            {totalCount > 0 && (
              <button
                type="button"
                id="btn-clear-mistakes"
                onClick={() => setConfirmState({ type: 'clear_all' })}
                className="px-4 py-3 bg-[#0F172A] hover:bg-rose-500/10 text-rose-400 border border-rose-500/40 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear all</span>
              </button>
            )}
          </div>
        </div>

        {/* Counters Row */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
          <div className="bg-[#0B1120] border border-[#1E293B] p-5">
            <div className="text-[10px] uppercase tracking-[2px] text-[#64748B]">
              Total Mistakes
            </div>
            <div className="text-3xl font-black text-white mt-1">{totalCount}</div>
            <div className="text-[11px] text-[#94A3B8] mt-1">
              Deduplicated by question
            </div>
          </div>

          <div className="bg-[#0B1120] border border-amber-500/30 p-5">
            <div className="text-[10px] uppercase tracking-[2px] text-amber-300">
              Needs Practice
            </div>
            <div className="text-3xl font-black text-amber-300 mt-1">
              {needsPracticeCount}
            </div>
            <div className="text-[11px] text-[#94A3B8] mt-1">
              2 consecutive right answers to master
            </div>
          </div>

          <div className="bg-[#0B1120] border border-emerald-500/30 p-5">
            <div className="text-[10px] uppercase tracking-[2px] text-emerald-300">
              Mastered
            </div>
            <div className="text-3xl font-black text-emerald-300 mt-1">
              {masteredCount}
            </div>
            <div className="text-[11px] text-[#94A3B8] mt-1">
              {totalCount > 0
                ? `${Math.round((masteredCount / totalCount) * 100)}% mastery rate`
                : 'Ready when you practice'}
            </div>
          </div>
        </section>

        {/* Empty State (no saved mistakes at all) */}
        {totalCount === 0 ? (
          <section className="bg-[#0B1120] border border-dashed border-[#25334D] p-10 sm:p-14 text-center space-y-5">
            <div className="w-14 h-14 bg-[#162035] border border-[#60A5FA]/50 flex items-center justify-center mx-auto text-[#60A5FA]">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black uppercase text-white font-syne">
                Your Mistake Notebook is Clear!
              </h2>
              <p className="text-sm text-[#94A3B8] max-w-lg mx-auto font-sans leading-relaxed">
                Keep pushing your clinical accuracy. Whenever you miss a question in Daily Practice, Diagnostic Quizzes, or Workspace Case Quizzes, it will automatically be saved here with a focused explanation for targeted review.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 font-mono">
              <Link
                to="/daily-practice"
                className="px-5 py-2.5 bg-[#60A5FA] text-[#090D16] hover:bg-white font-bold text-xs uppercase tracking-wider transition-colors"
              >
                Start Daily Practice
              </Link>
              <Link
                to="/quizzes"
                className="px-5 py-2.5 bg-[#0F172A] text-white border border-[#25334D] hover:border-[#60A5FA] font-bold text-xs uppercase tracking-wider transition-colors"
              >
                Open Quiz Lab
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Filter Controls */}
            <section className="bg-[#0B1120] border border-[#1E293B] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 font-mono">
              {/* Status Filter Pills */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] uppercase tracking-[2px] text-[#64748B] mr-1 inline-flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5" />
                  <span>Status:</span>
                </span>
                {[
                  { key: 'all', label: `All (${totalCount})` },
                  { key: 'needs practice', label: `Needs Practice (${needsPracticeCount})` },
                  { key: 'mastered', label: `Mastered (${masteredCount})` },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSelectedStatus(opt.key)}
                    className={`px-3 py-1.5 text-xs uppercase tracking-wider border transition-colors cursor-pointer ${
                      selectedStatus === opt.key
                        ? 'bg-[#60A5FA] text-[#090D16] border-[#60A5FA] font-bold'
                        : 'bg-[#0F172A] text-[#94A3B8] border-[#1E293B] hover:border-[#60A5FA] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Topic Filter Select */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="mistake-topic-filter"
                  className="text-[10px] uppercase tracking-[2px] text-[#64748B] shrink-0"
                >
                  Topic:
                </label>
                <select
                  id="mistake-topic-filter"
                  value={selectedTopic}
                  onChange={(e) => setSelectedTopic(e.target.value)}
                  className="bg-[#0F172A] border border-[#25334D] focus:border-[#60A5FA] text-xs text-white px-3 py-2 focus:outline-none cursor-pointer"
                >
                  {uniqueTopics.map((topic) => (
                    <option key={topic} value={topic}>
                      {topic}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* Filtered Empty State */}
            {groupedByTopic.length === 0 ? (
              <div className="bg-[#0B1120] border border-[#1E293B] p-10 text-center space-y-3">
                <p className="text-sm font-mono text-[#94A3B8]">
                  No mistakes match the selected topic and status filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTopic('All');
                    setSelectedStatus('all');
                  }}
                  className="px-4 py-2 bg-[#162035] border border-[#25334D] hover:border-[#60A5FA] text-xs font-mono uppercase text-[#60A5FA] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              /* Mistakes Grouped by Topic */
              <div className="space-y-10">
                {groupedByTopic.map(([topicName, items]) => {
                  const topicMastered = items.filter(
                    (i) => i.status === 'mastered'
                  ).length;

                  return (
                    <section key={topicName} className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1E293B]">
                        <h2 className="text-xl font-bold uppercase tracking-tight text-white font-syne">
                          {topicName}
                        </h2>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-[#94A3B8]">
                          <span className="px-2 py-0.5 bg-[#0F172A] border border-[#1E293B]">
                            {items.length} {items.length === 1 ? 'item' : 'items'}
                          </span>
                          <span className="px-2 py-0.5 bg-[#0F172A] border border-emerald-500/30 text-emerald-300">
                            {topicMastered} mastered
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {items.map((mistake) => (
                          <MistakeSummaryCard
                            key={mistake.id}
                            mistake={mistake}
                            onRequestDelete={(m) =>
                              setConfirmState({ type: 'delete_one', mistake: m })
                            }
                            onCacheExplanation={cacheMistakeExplanation}
                          />
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Confirm Dialog for Single Delete & Clear All */}
      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={
          confirmState?.type === 'clear_all'
            ? 'Clear All Saved Mistakes?'
            : 'Delete Mistake?'
        }
        description={
          confirmState?.type === 'clear_all'
            ? `This will permanently remove all ${totalCount} saved mistake(s) and their retry mastery progress from your Mistake Notebook.`
            : 'Remove this question from your Mistake Notebook? If you miss it again in a future quiz, it will be re-captured automatically.'
        }
        confirmLabel={confirmState?.type === 'clear_all' ? 'Clear All' : 'Delete'}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />
    </main>
  );
};

export default MistakeNotebook;
