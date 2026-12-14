import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { getLocalDateKey } from '../utils/streak.js';

/**
 * Custom safe storage adapter:
 * Enables graceful fallback when running in non-browser/testing/SSR environments
 * while fully persisting state to localStorage in the browser.
 */
const safeStorage = {
  getItem: (name) => {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(name, value);
    } catch (e) {
      console.warn('StudyStore: localStorage setItem failed', e);
    }
  },
  removeItem: (name) => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.removeItem(name);
    } catch (e) {
      console.warn('StudyStore: localStorage removeItem failed', e);
    }
  },
};

const withCompletedDate = (completedDates = [], dateKey) =>
  completedDates.includes(dateKey) ? completedDates : [...completedDates, dateKey];

/**
 * Deterministic 64-bit FNV-1a hash of normalized question text for deduplicating mistakes.
 */
export function hashQuestionText(question = '') {
  const normalized = String(question)
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `m_${part1}${part2}`;
}

/**
 * useStudyStore
 * Global Zustand store for shared application state:
 * - bookmarks: list of bookmarked case IDs
 * - toggleBookmark: toggles caseId in bookmarks
 * - quizHistory: historical records of completed quizzes
 * - addQuizResult: appends a completed quiz record
 * - completedDates: local-timezone YYYY-MM-DD strings when daily practice goal/set was met
 * - dailyGoal: target number of daily practice questions (e.g. 5, 10, 15)
 * - dailyProgress: map of YYYY-MM-DD -> { questionsAnswered, setsCompleted }
 *
 * Note: Component-specific local state (such as viewer zoom, contrast, pan,
 * and active inspector tab in Workspace.jsx) remains local component state (useState).
 */
export const useStudyStore = create(
  persist(
    (set, get) => ({
      // Shared state
      bookmarks: [],
      quizHistory: [],
      completedDates: [],
      dailyGoal: 10,
      dailyProgress: {},
      mistakes: [],

      // Actions
      toggleBookmark: (caseId) => {
        const id = typeof caseId === 'object' && caseId?.id ? caseId.id : caseId;
        if (!id) return;
        set((state) => {
          const exists = state.bookmarks.includes(id);
          return {
            bookmarks: exists
              ? state.bookmarks.filter((bId) => bId !== id)
              : [...state.bookmarks, id],
          };
        });
      },

      addQuizResult: (result) => {
        const score = Number(result?.score ?? 0);
        const totalQuestions = Number(result?.totalQuestions ?? 0);
        const percentage =
          result?.percentage !== undefined
            ? Number(result.percentage)
            : totalQuestions > 0
            ? Math.round((score / totalQuestions) * 100)
            : 0;

        const newEntry = {
          id: result?.id || `quiz-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          score,
          totalQuestions,
          percentage,
          title: result?.title || 'Diagnostic Assessment Laboratory',
          category: result?.category || 'General Radiology',
          timestamp: result?.timestamp || new Date().toISOString(),
          dateFormatted:
            result?.dateFormatted ||
            new Date().toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }),
          details: result?.details || null,
        };

        set((state) => ({
          quizHistory: [newEntry, ...state.quizHistory],
        }));
      },

      // Helper getters/methods
      isBookmarked: (caseId) => {
        const id = typeof caseId === 'object' && caseId?.id ? caseId.id : caseId;
        return get().bookmarks.includes(id);
      },

      clearBookmarks: () => set({ bookmarks: [] }),
      clearQuizHistory: () => set({ quizHistory: [] }),

      // Daily Practice & Streak actions
      setDailyGoal: (goal) => {
        const nextGoal = Math.max(1, Math.min(50, Math.round(Number(goal) || 10)));
        const todayKey = getLocalDateKey();
        set((state) => {
          const todayStats = state.dailyProgress?.[todayKey] || {
            questionsAnswered: 0,
            setsCompleted: 0,
          };
          const reachedToday =
            todayStats.questionsAnswered >= nextGoal || todayStats.setsCompleted > 0;
          return {
            dailyGoal: nextGoal,
            completedDates: reachedToday
              ? withCompletedDate(state.completedDates, todayKey)
              : state.completedDates,
          };
        });
      },

      recordDailyQuestionAnswered: (count = 1) => {
        const increment = Math.max(1, Number(count) || 1);
        const todayKey = getLocalDateKey();
        set((state) => {
          const prevDay = state.dailyProgress?.[todayKey] || {
            questionsAnswered: 0,
            setsCompleted: 0,
          };
          const nextQuestions = prevDay.questionsAnswered + increment;
          const nextProgress = {
            ...state.dailyProgress,
            [todayKey]: {
              ...prevDay,
              questionsAnswered: nextQuestions,
            },
          };
          const goalMet = nextQuestions >= state.dailyGoal;
          return {
            dailyProgress: nextProgress,
            completedDates: goalMet
              ? withCompletedDate(state.completedDates, todayKey)
              : state.completedDates,
          };
        });
      },

      completeDailyQuizSet: ({ topic, score, totalQuestions = 15 } = {}) => {
        const todayKey = getLocalDateKey();
        set((state) => {
          const prevDay = state.dailyProgress?.[todayKey] || {
            questionsAnswered: 0,
            setsCompleted: 0,
          };
          return {
            dailyProgress: {
              ...state.dailyProgress,
              [todayKey]: {
                ...prevDay,
                setsCompleted: prevDay.setsCompleted + 1,
              },
            },
            completedDates: withCompletedDate(state.completedDates, todayKey),
          };
        });

        get().addQuizResult({
          id: `daily-${Date.now()}`,
          score: Number(score ?? 0),
          totalQuestions: Number(totalQuestions ?? 15),
          title: topic ? `Daily Practice: ${topic}` : 'Daily Practice Quiz',
          category: 'Daily Practice (AI)',
          timestamp: new Date().toISOString(),
        });
      },

      // Mistake Notebook actions
      recordAnswer: ({
        question,
        options,
        chosenIndex,
        correctIndex,
        explanation = '',
        topic = 'General Radiology',
        source = 'Quiz',
      } = {}) => {
        const cleanQuestion = String(question || '').trim();
        if (!cleanQuestion || !Array.isArray(options) || options.length === 0) {
          return;
        }

        const safeChosenIndex = Number(chosenIndex);
        const safeCorrectIndex = Number(correctIndex);
        if (
          !Number.isInteger(safeChosenIndex) ||
          !Number.isInteger(safeCorrectIndex) ||
          safeChosenIndex < 0 ||
          safeChosenIndex >= options.length ||
          safeCorrectIndex < 0 ||
          safeCorrectIndex >= options.length
        ) {
          return;
        }

        const id = hashQuestionText(cleanQuestion);
        const isCorrect = safeChosenIndex === safeCorrectIndex;
        const chosenAnswer = String(options[safeChosenIndex] ?? '');
        const correctAnswer = String(options[safeCorrectIndex] ?? '');
        const cleanExplanation = typeof explanation === 'string' ? explanation.trim() : '';
        const cleanTopic =
          typeof topic === 'string' && topic.trim() ? topic.trim() : 'General Radiology';
        const cleanSource =
          typeof source === 'string' && source.trim() ? source.trim() : 'Quiz';
        const nowIso = new Date().toISOString();

        set((state) => {
          const existingList = Array.isArray(state.mistakes) ? state.mistakes : [];
          const existingIndex = existingList.findIndex((m) => m.id === id);

          if (!isCorrect) {
            if (existingIndex !== -1) {
              const existing = existingList[existingIndex];
              const updated = {
                ...existing,
                question: cleanQuestion,
                options: [...options],
                chosenIndex: safeChosenIndex,
                chosenAnswer,
                correctIndex: safeCorrectIndex,
                correctAnswer,
                explanation: cleanExplanation || existing.explanation || '',
                topic: cleanTopic || existing.topic,
                source: cleanSource || existing.source,
                timestamp: nowIso,
                wrongCount: (existing.wrongCount || 1) + 1,
                correctStreakInRetry: 0,
                status: 'needs practice',
              };
              const remaining = existingList.filter((m) => m.id !== id);
              return { mistakes: [updated, ...remaining] };
            }

            const newMistake = {
              id,
              question: cleanQuestion,
              options: [...options],
              chosenIndex: safeChosenIndex,
              chosenAnswer,
              correctIndex: safeCorrectIndex,
              correctAnswer,
              explanation: cleanExplanation,
              topic: cleanTopic,
              source: cleanSource,
              timestamp: nowIso,
              wrongCount: 1,
              correctStreakInRetry: 0,
              status: 'needs practice',
            };
            return { mistakes: [newMistake, ...existingList] };
          }

          // Correct answer: if already tracked as a mistake, advance its retry mastery streak
          if (existingIndex === -1) {
            return state;
          }

          const existing = existingList[existingIndex];
          const nextStreak = (existing.correctStreakInRetry || 0) + 1;
          const nextStatus = nextStreak >= 2 ? 'mastered' : 'needs practice';
          const updatedList = existingList.map((m) =>
            m.id === id
              ? {
                  ...m,
                  correctStreakInRetry: nextStreak,
                  status: nextStatus,
                  timestamp: nowIso,
                }
              : m
          );
          return { mistakes: updatedList };
        });
      },

      cacheMistakeExplanation: (mistakeId, explanationText) => {
        const cleanText = String(explanationText || '').trim();
        if (!mistakeId || !cleanText) return;
        set((state) => ({
          mistakes: (state.mistakes || []).map((m) =>
            m.id === mistakeId ? { ...m, explanation: cleanText } : m
          ),
        }));
      },

      deleteMistake: (mistakeId) => {
        if (!mistakeId) return;
        set((state) => ({
          mistakes: (state.mistakes || []).filter((m) => m.id !== mistakeId),
        }));
      },

      clearMistakes: () => set({ mistakes: [] }),
    }),
    {
      name: 'radiscan_study_store',
      storage: createJSONStorage(() => safeStorage),
    }
  )
);

export default useStudyStore;
