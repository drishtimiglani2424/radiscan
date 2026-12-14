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
    }),
    {
      name: 'radiscan_study_store',
      storage: createJSONStorage(() => safeStorage),
    }
  )
);

export default useStudyStore;
