import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Habit,
  HabitLog,
  Challenge,
  AIInsight,
  HabitCategory,
  HabitSchedule,
  TimeOfDay,
  MoodValue,
  DailyReflection,
  FocusSession,
} from './types';
import { ThemeMode } from './theme';
import { normalizeSchedule } from './schedules';
import {
  pushHabit,
  pushHabitLog,
  pushChallenge,
  pushProfile,
  deleteHabitRemote,
  deleteHabitLog,
  deleteChallengeRemote,
  pushAll,
  pullAll,
  pullAIInsights,
} from './sync';
import { fetchInsight } from './ai';
import { dateKey, todayKey, parseDateKey } from './date';
import {
  computeBestStreak,
  computeConsistencyFromSet,
  computeStreak,
} from './stats';

function today(): string {
  return todayKey();
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

interface StoreState {
  // Auth (not persisted)
  userId: string | null;
  isHydrating: boolean;
  /** True between a PASSWORD_RECOVERY auth event and the new password being set. */
  passwordRecovery: boolean;
  setPasswordRecovery: (value: boolean) => void;

  // User data (persisted as local cache)
  userName: string;
  onboardingComplete: boolean;
  habits: Habit[];
  logs: HabitLog[];
  challenges: Challenge[];

  // Local-first wellness features (persisted locally, Supabase schema untouched)
  themeMode: ThemeMode;
  habitCategories: Record<string, HabitCategory>;
  habitRoutines: Record<string, TimeOfDay>;
  habitSchedules: Record<string, HabitSchedule>;
  dailyReflections: Record<string, DailyReflection>;
  focusSessions: FocusSession[];
  streakFreezes: number;
  frozenDates: string[];

  // AI insights (in-memory, pulled from remote on hydration)
  aiInsights: AIInsight[];
  aiLoading: boolean;

  // Local wellness actions
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setHabitCategory: (habitId: string, category: HabitCategory) => void;
  setHabitRoutine: (habitId: string, routine: TimeOfDay) => void;
  setHabitSchedule: (habitId: string, days: HabitSchedule) => void;
  setDailyMood: (date: string, mood: MoodValue) => void;
  setDailyNote: (date: string, note: string) => void;
  logFocusSession: (minutes: number, habitId?: string) => void;
  useStreakFreeze: (date: string) => boolean;

  // Auth actions
  hydrateFromRemote: (userId: string) => Promise<void>;
  clearUserData: () => void;

  // AI actions
  fetchAIInsight: (type: AIInsight['type']) => Promise<void>;
  getLatestInsight: (type: AIInsight['type']) => AIInsight | undefined;
  clearAIInsights: () => void;

  // Data actions
  completeOnboarding: (userName: string, firstHabit: Omit<Habit, 'id' | 'createdAt'>) => void;
  updateUserName: (name: string) => void;
  addHabit: (habit: Omit<Habit, 'id' | 'createdAt'>) => void;
  editHabit: (id: string, updates: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  /** Returns 'completed' when habit reaches its target for the day */
  logHabit: (habitId: string) => 'incremented' | 'completed' | 'already_done';
  logHabitForDate: (habitId: string, date: string) => 'incremented' | 'completed' | 'already_done';
  unlogHabit: (habitId: string) => void;
  unlogHabitForDate: (habitId: string, date: string) => void;
  markChallengeDay: (challengeId: string) => void;
  claimChallengeReward: (challengeId: string) => void;
  addChallenge: (name: string, habitIds: string[], durationDays: number) => void;
  deleteChallenge: (challengeId: string) => void;

  // Debug / dev tools
  debugMarkChallengeDay: (challengeId: string, date: string) => void;
  debugResetChallenge: (challengeId: string) => void;
  debugAddHabitLog: (habitId: string, date: string) => void;
  debugFillChallenge: (challengeId: string) => void;

  // Selectors
  getStreak: (habitId: string) => number;
  getBestStreak: (habitId: string) => number;
  getTodayLog: (habitId: string) => HabitLog | undefined;
  getConsistencyData: (habitId: string, weeks: number) => boolean[];
  getAllCompletedLogs: () => (HabitLog & { habit: Habit | undefined })[];
}

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      // ── Initial state ───────────────────────────────────────
      userId: null,
      isHydrating: true,
      passwordRecovery: false,
      userName: '',
      onboardingComplete: false,
      habits: [],
      logs: [],
      challenges: [],
      themeMode: 'light',
      habitCategories: {},
      habitRoutines: {},
      habitSchedules: {},
      dailyReflections: {},
      focusSessions: [],
      streakFreezes: 2,
      frozenDates: [],
      aiInsights: [],
      aiLoading: false,

      // ── Auth actions ────────────────────────────────────────

      async hydrateFromRemote(userId) {
        try {
          const [remote, aiInsights] = await Promise.all([
            pullAll(userId),
            pullAIInsights(userId),
          ]);

          if (remote.profile) {
            // Returning user: load their remote data into the local cache
            set({
              userId,
              userName: remote.profile.userName,
              onboardingComplete: remote.profile.onboardingComplete,
              habits: remote.habits,
              logs: remote.logs,
              challenges: remote.challenges,
              aiInsights,
              isHydrating: false,
            });
          } else {
            // No profile row — user signed up before the schema/trigger existed.
            // Create the profile first (habits/challenges FK depend on it).
            const { habits, logs, challenges, userName, onboardingComplete } = get();
            await pushProfile(userId, userName, onboardingComplete);
            if (habits.length > 0 || onboardingComplete) {
              await pushAll(userId, { habits, logs, challenges, userName, onboardingComplete });
            }
            set({ userId, isHydrating: false });
          }
        } catch (e) {
          console.error('[hydrateFromRemote]', e);
          // Offline or network error: keep using local cache
          set({ userId, isHydrating: false });
        }
      },

      setPasswordRecovery(value) {
        set({ passwordRecovery: value });
      },

      clearUserData() {
        set({
          userId: null,
          isHydrating: false,
          passwordRecovery: false,
          userName: '',
          onboardingComplete: false,
          habits: [],
          logs: [],
          challenges: [],
          habitCategories: {},
          habitRoutines: {},
          habitSchedules: {},
          dailyReflections: {},
          focusSessions: [],
          streakFreezes: 2,
          frozenDates: [],
          aiInsights: [],
          aiLoading: false,
        });
      },

      // ── Data actions ────────────────────────────────────────

      completeOnboarding(userName, firstHabitData) {
        const habitId = uid();
        const habit: Habit = {
          id: habitId,
          createdAt: new Date().toISOString(),
          ...firstHabitData,
        };
        const challenge: Challenge = {
          id: uid(),
          habitIds: [habitId],
          durationDays: 3,
          startDate: today(),
          name: '3-Day Kickstart Challenge',
          completedDays: [],
          rewardClaimed: false,
        };
        set({ userName, onboardingComplete: true, habits: [habit], challenges: [challenge] });

        const { userId } = get();
        if (userId) {
          // Profile must exist before habits/challenges (FK constraint) — chain, don't race
          pushProfile(userId, userName, true)
            .then(() => Promise.all([
              pushHabit(userId, habit),
              pushChallenge(userId, challenge),
            ]))
            .catch(e => console.error('[sync:completeOnboarding]', e));
        }
      },

      updateUserName(name) {
        set({ userName: name });
        const { userId, onboardingComplete } = get();
        if (userId) pushProfile(userId, name, onboardingComplete).catch(e => console.error('[sync:updateUserName]', e));
      },

      addHabit(habitData) {
        const habit: Habit = {
          id: uid(),
          createdAt: new Date().toISOString(),
          ...habitData,
        };
        set(s => ({ habits: [...s.habits, habit] }));

        const { userId } = get();
        if (userId) pushHabit(userId, habit).catch(console.error);
      },

      editHabit(id, updates) {
        set(s => ({
          habits: s.habits.map(h => (h.id === id ? { ...h, ...updates } : h)),
        }));

        const { userId, habits } = get();
        const habit = habits.find(h => h.id === id);
        if (userId && habit) pushHabit(userId, habit).catch(console.error);
      },

      deleteHabit(id) {
        const changedChallenges: Challenge[] = [];
        set(s => {
          const nextChallenges = s.challenges.map(c => {
            if (!c.habitIds.includes(id)) return c;
            const updated = { ...c, habitIds: c.habitIds.filter(hId => hId !== id) };
            changedChallenges.push(updated);
            return updated;
          });
          const nextCategories = { ...s.habitCategories };
          const nextRoutines = { ...s.habitRoutines };
          const nextSchedules = { ...s.habitSchedules };
          delete nextCategories[id];
          delete nextRoutines[id];
          delete nextSchedules[id];
          return {
            habits: s.habits.filter(h => h.id !== id),
            logs: s.logs.filter(l => l.habitId !== id),
            challenges: nextChallenges,
            habitCategories: nextCategories,
            habitRoutines: nextRoutines,
            habitSchedules: nextSchedules,
          };
        });

        const { userId } = get();
        if (userId) {
          deleteHabitRemote(id).catch(console.error);
          changedChallenges.forEach(c => pushChallenge(userId, c).catch(console.error));
        }
      },

      logHabit(habitId) {
        return get().logHabitForDate(habitId, today());
      },

      logHabitForDate(habitId, date) {
        const { habits, logs } = get();
        const habit = habits.find(h => h.id === habitId);
        if (!habit) return 'incremented';

        const existing = logs.find(l => l.habitId === habitId && l.date === date);

        if (existing && existing.completedCount >= habit.targetCount) {
          return 'already_done';
        }

        const newCount = (existing?.completedCount ?? 0) + 1;
        const isComplete = newCount >= habit.targetCount;

        if (existing) {
          set(s => ({
            logs: s.logs.map(l =>
              l.id === existing.id
                ? {
                    ...l,
                    completedCount: newCount,
                    fullyCompletedAt: isComplete ? new Date().toISOString() : l.fullyCompletedAt,
                  }
                : l
            ),
          }));
        } else {
          const log: HabitLog = {
            id: uid(),
            habitId,
            date,
            completedCount: newCount,
            fullyCompletedAt: isComplete ? new Date().toISOString() : undefined,
          };
          set(s => ({ logs: [...s.logs, log] }));
        }

        if (isComplete) {
          const { challenges } = get();
          const updatedChallenges = challenges.map(c => {
            if (c.habitIds.includes(habitId) && !c.completedDays.includes(date)) {
              return { ...c, completedDays: [...c.completedDays, date] };
            }
            return c;
          });
          set({ challenges: updatedChallenges });
        }

        // Background sync
        const { userId } = get();
        if (userId) {
          const log = get().logs.find(l => l.habitId === habitId && l.date === date);
          if (log) pushHabitLog(userId, log).catch(console.error);
          if (isComplete) {
            get().challenges
              .filter(c => c.habitIds.includes(habitId))
              .forEach(c => pushChallenge(userId, c).catch(console.error));
          }
        }

        return isComplete ? 'completed' : 'incremented';
      },

      unlogHabit(habitId) {
        get().unlogHabitForDate(habitId, today());
      },

      unlogHabitForDate(habitId, date) {
        const { logs } = get();
        const existing = logs.find(l => l.habitId === habitId && l.date === date);
        if (!existing || existing.completedCount === 0) return;

        const wasComplete = Boolean(existing.fullyCompletedAt);
        const newCount = existing.completedCount - 1;

        if (newCount === 0) {
          set(s => ({ logs: s.logs.filter(l => l.id !== existing.id) }));
        } else {
          set(s => ({
            logs: s.logs.map(l =>
              l.id === existing.id
                ? { ...l, completedCount: newCount, fullyCompletedAt: undefined }
                : l
            ),
          }));
        }

        const changedChallenges: Challenge[] = [];
        if (wasComplete) {
          const remainingLogs = get().logs;
          set(s => ({
            challenges: s.challenges.map(c => {
              if (!c.habitIds.includes(habitId) || !c.completedDays.includes(date)) {
                return c;
              }
              const anyOtherComplete = c.habitIds.some(otherId =>
                remainingLogs.some(
                  l => l.habitId === otherId && l.date === date && Boolean(l.fullyCompletedAt),
                ),
              );
              if (anyOtherComplete) return c;
              const updated = {
                ...c,
                completedDays: c.completedDays.filter(d => d !== date),
              };
              changedChallenges.push(updated);
              return updated;
            }),
          }));
        }

        const { userId } = get();
        if (userId) {
          if (newCount === 0) {
            deleteHabitLog(existing.id).catch(e => console.error('[sync:unlogHabit]', e));
          } else {
            const updated = get().logs.find(l => l.habitId === habitId && l.date === date);
            if (updated) pushHabitLog(userId, updated).catch(e => console.error('[sync:unlogHabit]', e));
          }
          changedChallenges.forEach(c => pushChallenge(userId, c).catch(console.error));
        }
      },

      markChallengeDay(challengeId) {
        const date = today();
        set(s => ({
          challenges: s.challenges.map(c =>
            c.id === challengeId && !c.completedDays.includes(date)
              ? { ...c, completedDays: [...c.completedDays, date] }
              : c
          ),
        }));

        const { userId, challenges } = get();
        const challenge = challenges.find(c => c.id === challengeId);
        if (userId && challenge) pushChallenge(userId, challenge).catch(console.error);
      },

      claimChallengeReward(challengeId) {
        set(s => ({
          challenges: s.challenges.map(c =>
            c.id === challengeId ? { ...c, rewardClaimed: true } : c
          ),
        }));

        const { userId, challenges } = get();
        const challenge = challenges.find(c => c.id === challengeId);
        if (userId && challenge) pushChallenge(userId, challenge).catch(console.error);
      },

      addChallenge(name, habitIds, durationDays) {
        const challenge: Challenge = {
          id: uid(),
          habitIds,
          durationDays,
          startDate: today(),
          name,
          completedDays: [],
          rewardClaimed: false,
        };
        set(s => ({ challenges: [...s.challenges, challenge] }));

        const { userId } = get();
        if (userId) pushChallenge(userId, challenge).catch(console.error);
      },

      deleteChallenge(challengeId) {
        set(s => ({
          challenges: s.challenges.filter(c => c.id !== challengeId),
        }));

        const { userId } = get();
        if (userId) deleteChallengeRemote(challengeId).catch(console.error);
      },

      // ── AI actions ──────────────────────────────────────────

      async fetchAIInsight(type) {
        const { habits, logs, userName, aiLoading } = get();
        if (aiLoading || habits.length === 0) return;
        set({ aiLoading: true });
        try {
          const insight = await fetchInsight(type, habits, logs, userName);
          set(s => ({
            // Keep only the newest insight per type: drop every existing entry of
            // this type before prepending.
            aiInsights: [insight, ...s.aiInsights.filter(i => i.type !== type)],
            aiLoading: false,
          }));
        } catch (e) {
          console.error('[store:fetchAIInsight]', e);
          set({ aiLoading: false });
          throw e;
        }
      },

      getLatestInsight(type) {
        return get().aiInsights.find(i => i.type === type);
      },

      clearAIInsights() {
        set({ aiInsights: [] });
      },

      // ── Local-first wellness actions ────────────────────────

      setThemeMode(mode) {
        set({ themeMode: mode });
      },

      toggleThemeMode() {
        set(s => ({
          themeMode:
            s.themeMode === 'light'
              ? 'dark'
              : s.themeMode === 'dark'
                ? 'system'
                : 'light',
        }));
      },

      setHabitCategory(habitId, category) {
        set(s => ({
          habitCategories: { ...s.habitCategories, [habitId]: category },
        }));
      },

      setHabitRoutine(habitId, routine) {
        set(s => ({
          habitRoutines: { ...s.habitRoutines, [habitId]: routine },
        }));
      },

      setHabitSchedule(habitId, days) {
        set(s => ({
          habitSchedules: { ...s.habitSchedules, [habitId]: normalizeSchedule(days) },
        }));
      },

      setDailyMood(date, mood) {
        set(s => ({
          dailyReflections: {
            ...s.dailyReflections,
            [date]: {
              ...s.dailyReflections[date],
              mood,
              updatedAt: new Date().toISOString(),
            },
          },
        }));
      },

      setDailyNote(date, note) {
        set(s => ({
          dailyReflections: {
            ...s.dailyReflections,
            [date]: {
              ...s.dailyReflections[date],
              note,
              updatedAt: new Date().toISOString(),
            },
          },
        }));
      },

      logFocusSession(minutes, habitId) {
        if (minutes <= 0) return;
        const session: FocusSession = {
          id: uid(),
          date: today(),
          minutes,
          habitId,
          completedAt: new Date().toISOString(),
        };
        set(s => ({
          focusSessions: [session, ...s.focusSessions],
        }));
      },

      useStreakFreeze(date) {
        const { streakFreezes, frozenDates } = get();
        if (streakFreezes <= 0 || frozenDates.includes(date)) return false;
        set({
          streakFreezes: streakFreezes - 1,
          frozenDates: [...frozenDates, date],
        });
        return true;
      },

      // ── Debug / dev tools (no remote sync intentionally) ────

      debugMarkChallengeDay(challengeId, date) {
        set(s => ({
          challenges: s.challenges.map(c =>
            c.id === challengeId && !c.completedDays.includes(date)
              ? { ...c, completedDays: [...c.completedDays, date] }
              : c
          ),
        }));
      },

      debugResetChallenge(challengeId) {
        set(s => ({
          challenges: s.challenges.map(c =>
            c.id === challengeId ? { ...c, completedDays: [], rewardClaimed: false } : c
          ),
        }));
      },

      debugFillChallenge(challengeId) {
        const { challenges, habits, logs } = get();
        const challenge = challenges.find(c => c.id === challengeId);
        if (!challenge) return;

        const dates: string[] = [];
        for (let i = 0; i < challenge.durationDays; i++) {
          const d = parseDateKey(challenge.startDate);
          d.setDate(d.getDate() + i);
          dates.push(dateKey(d));
        }

        const newCompletedDays = [...new Set([...challenge.completedDays, ...dates])];

        // Clone objects instead of mutating existing log entries in place.
        const newLogs = logs.map(l => ({ ...l }));
        for (const date of dates) {
          for (const habitId of challenge.habitIds) {
            const habit = habits.find(h => h.id === habitId);
            if (!habit) continue;
            const existingIndex = newLogs.findIndex(l => l.habitId === habitId && l.date === date);
            if (existingIndex >= 0 && newLogs[existingIndex].fullyCompletedAt) continue;
            const completedAt = new Date(date + 'T12:00:00').toISOString();
            if (existingIndex >= 0) {
              newLogs[existingIndex] = {
                ...newLogs[existingIndex],
                completedCount: habit.targetCount,
                fullyCompletedAt: completedAt,
              };
            } else {
              newLogs.push({
                id: uid(),
                habitId,
                date,
                completedCount: habit.targetCount,
                fullyCompletedAt: completedAt,
              });
            }
          }
        }

        set(s => ({
          logs: newLogs,
          challenges: s.challenges.map(c =>
            c.id === challengeId ? { ...c, completedDays: newCompletedDays } : c
          ),
        }));
      },

      debugAddHabitLog(habitId, date) {
        const { habits, logs } = get();
        const habit = habits.find(h => h.id === habitId);
        if (!habit) return;
        const existing = logs.find(l => l.habitId === habitId && l.date === date);
        if (existing?.fullyCompletedAt) return;
        if (existing) {
          set(s => ({
            logs: s.logs.map(l =>
              l.id === existing.id
                ? { ...l, completedCount: habit.targetCount, fullyCompletedAt: new Date(date + 'T12:00:00').toISOString() }
                : l
            ),
          }));
        } else {
          const log: HabitLog = {
            id: uid(),
            habitId,
            date,
            completedCount: habit.targetCount,
            fullyCompletedAt: new Date(date + 'T12:00:00').toISOString(),
          };
          set(s => ({ logs: [...s.logs, log] }));
        }
        const { challenges } = get();
        set({
          challenges: challenges.map(c => {
            if (c.habitIds.includes(habitId) && !c.completedDays.includes(date)) {
              return { ...c, completedDays: [...c.completedDays, date] };
            }
            return c;
          }),
        });
      },

      // ── Selectors ───────────────────────────────────────────

      getStreak(habitId) {
        return computeStreak(get().logs, habitId);
      },

      getBestStreak(habitId) {
        return computeBestStreak(get().logs, habitId);
      },

      getTodayLog(habitId) {
        const date = today();
        return get().logs.find(l => l.habitId === habitId && l.date === date);
      },

      getConsistencyData(habitId, weeks) {
        const completedDates = new Set(
          get()
            .logs.filter(l => l.habitId === habitId && l.fullyCompletedAt)
            .map(l => l.date),
        );
        return computeConsistencyFromSet(completedDates, weeks);
      },

      getAllCompletedLogs() {
        const { logs, habits } = get();
        const habitMap = new Map(habits.map(h => [h.id, h]));
        return logs
          .filter(l => l.fullyCompletedAt)
          .sort((a, b) => (b.fullyCompletedAt! > a.fullyCompletedAt! ? 1 : -1))
          .map(l => ({ ...l, habit: habitMap.get(l.habitId) }));
      },
    }),
    {
      name: 'habit-tracker-store',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      migrate: (persistedState: unknown, version: number) => {
        const state = (persistedState ?? {}) as Record<string, unknown>;
        if (version < 2) {
          // Reset legacy dark default to the new Warm Minimal Light default.
          return { ...state, themeMode: 'light' };
        }
        return state;
      },
      // userId and isHydrating come from the live Supabase session — never persist them
      partialize: state => ({
        userName: state.userName,
        onboardingComplete: state.onboardingComplete,
        habits: state.habits,
        logs: state.logs,
        challenges: state.challenges,
        themeMode: state.themeMode,
        habitCategories: state.habitCategories,
        habitRoutines: state.habitRoutines,
        habitSchedules: state.habitSchedules,
        dailyReflections: state.dailyReflections,
        focusSessions: state.focusSessions,
        streakFreezes: state.streakFreezes,
        frozenDates: state.frozenDates,
      }),
    }
  )
);
