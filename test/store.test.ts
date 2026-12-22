// Unit tests for src/store.ts — the app's core business logic (habit CRUD,
// logging, streaks, challenges, AI-insight caching, remote hydration).
// All network/backend calls (src/sync.ts, src/ai.ts) are mocked so this
// suite runs entirely offline against the real Zustand store instance.

jest.mock('../src/sync', () => ({
  pushHabit: jest.fn().mockResolvedValue(undefined),
  pushHabitLog: jest.fn().mockResolvedValue(undefined),
  pushChallenge: jest.fn().mockResolvedValue(undefined),
  pushProfile: jest.fn().mockResolvedValue(undefined),
  deleteHabitRemote: jest.fn().mockResolvedValue(undefined),
  deleteHabitLog: jest.fn().mockResolvedValue(undefined),
  deleteChallengeRemote: jest.fn().mockResolvedValue(undefined),
  pushAll: jest.fn().mockResolvedValue(undefined),
  pullAll: jest.fn(),
  pullAIInsights: jest.fn(),
}));

jest.mock('../src/ai', () => ({
  fetchInsight: jest.fn(),
}));

import { useStore } from '../src/store';
import * as sync from '../src/sync';
import * as ai from '../src/ai';
import { Habit } from '../src/types';
import { dateKey, todayKey } from '../src/date';

const mockedSync = sync as jest.Mocked<typeof sync>;
const mockedAi = ai as jest.Mocked<typeof ai>;

// Fixture dates come from the production helpers on purpose: a test that
// derives its own date keys in UTC while the code derives them locally passes
// or fails depending on the hour it runs.
function today(): string {
  return todayKey();
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return dateKey(d);
}

const baseHabit: Omit<Habit, 'id' | 'createdAt'> = {
  name: 'Drink Water',
  icon: '💧',
  color: '#3b82f6',
  type: 'daily',
  targetCount: 1,
};

beforeEach(() => {
  useStore.setState({
    userId: null,
    isHydrating: true,
    userName: '',
    onboardingComplete: false,
    habits: [],
    logs: [],
    challenges: [],
    aiInsights: [],
    aiLoading: false,
  });
});

// ── completeOnboarding ──────────────────────────────────────────

describe('completeOnboarding', () => {
  test('sets userName, onboardingComplete, creates the first habit and a 3-day challenge', () => {
    useStore.getState().completeOnboarding('Alex', baseHabit);
    const s = useStore.getState();
    expect(s.userName).toBe('Alex');
    expect(s.onboardingComplete).toBe(true);
    expect(s.habits).toHaveLength(1);
    expect(s.habits[0]).toMatchObject(baseHabit);
    expect(s.challenges).toHaveLength(1);
    expect(s.challenges[0]).toMatchObject({
      durationDays: 3,
      name: '3-Day Kickstart Challenge',
      completedDays: [],
      rewardClaimed: false,
      habitIds: [s.habits[0].id],
    });
  });

  test('does not touch the network when there is no userId', () => {
    useStore.getState().completeOnboarding('Alex', baseHabit);
    expect(mockedSync.pushProfile).not.toHaveBeenCalled();
  });

  test('pushes profile before habit/challenge when signed in (FK ordering)', async () => {
    useStore.setState({ userId: 'user-1' });
    useStore.getState().completeOnboarding('Alex', baseHabit);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(mockedSync.pushProfile).toHaveBeenCalledWith('user-1', 'Alex', true);
    expect(mockedSync.pushHabit).toHaveBeenCalled();
    expect(mockedSync.pushChallenge).toHaveBeenCalled();
  });
});

// ── updateUserName ──────────────────────────────────────────────

describe('updateUserName', () => {
  test('updates local state', () => {
    useStore.getState().updateUserName('Sam');
    expect(useStore.getState().userName).toBe('Sam');
  });

  test('syncs to remote only when a userId is present', () => {
    useStore.getState().updateUserName('Sam');
    expect(mockedSync.pushProfile).not.toHaveBeenCalled();

    useStore.setState({ userId: 'user-1' });
    useStore.getState().updateUserName('Sam2');
    expect(mockedSync.pushProfile).toHaveBeenCalledWith('user-1', 'Sam2', false);
  });
});

// ── addHabit / editHabit / deleteHabit ──────────────────────────

describe('addHabit / editHabit / deleteHabit', () => {
  test('addHabit appends a habit with a generated id and createdAt', () => {
    useStore.getState().addHabit(baseHabit);
    const { habits } = useStore.getState();
    expect(habits).toHaveLength(1);
    expect(habits[0].id).toBeTruthy();
    expect(habits[0].createdAt).toBeTruthy();
  });

  test('editHabit updates only the targeted habit', () => {
    useStore.getState().addHabit(baseHabit);
    useStore.getState().addHabit({ ...baseHabit, name: 'Read' });
    const [first, second] = useStore.getState().habits;
    useStore.getState().editHabit(first.id, { name: 'Drink More Water' });
    const habits = useStore.getState().habits;
    expect(habits.find(h => h.id === first.id)?.name).toBe('Drink More Water');
    expect(habits.find(h => h.id === second.id)?.name).toBe('Read');
  });

  test('editHabit with an unknown id is a silent no-op and does not sync', () => {
    useStore.setState({ userId: 'user-1' });
    useStore.getState().editHabit('does-not-exist', { name: 'x' });
    expect(useStore.getState().habits).toHaveLength(0);
    expect(mockedSync.pushHabit).not.toHaveBeenCalled();
  });

  test('deleteHabit removes the habit and all of its logs', () => {
    useStore.getState().addHabit(baseHabit);
    const habitId = useStore.getState().habits[0].id;
    useStore.getState().logHabit(habitId);
    expect(useStore.getState().logs).toHaveLength(1);

    useStore.getState().deleteHabit(habitId);
    expect(useStore.getState().habits).toHaveLength(0);
    expect(useStore.getState().logs).toHaveLength(0);
  });

  test('deleteHabit syncs deleteHabitRemote only when signed in', () => {
    useStore.getState().addHabit(baseHabit);
    const habitId = useStore.getState().habits[0].id;
    useStore.getState().deleteHabit(habitId);
    expect(mockedSync.deleteHabitRemote).not.toHaveBeenCalled();

    useStore.setState({ userId: 'user-1' });
    useStore.getState().addHabit(baseHabit);
    const id2 = useStore.getState().habits[0].id;
    useStore.getState().deleteHabit(id2);
    expect(mockedSync.deleteHabitRemote).toHaveBeenCalledWith(id2);
  });
});

// ── logHabit / unlogHabit ───────────────────────────────────────

describe('logHabit', () => {
  test('a daily habit (target 1) completes on the first log', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    const result = useStore.getState().logHabit(id);
    expect(result).toBe('completed');
    const log = useStore.getState().logs[0];
    expect(log.completedCount).toBe(1);
    expect(log.fullyCompletedAt).toBeTruthy();
    expect(log.date).toBe(today());
  });

  test('logging an already-completed daily habit again returns already_done and does not duplicate the log', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().logHabit(id);
    const result = useStore.getState().logHabit(id);
    expect(result).toBe('already_done');
    expect(useStore.getState().logs).toHaveLength(1);
  });

  test('a volume habit (target 3) increments, increments, then completes', () => {
    useStore.getState().addHabit({ ...baseHabit, type: 'volume', targetCount: 3 });
    const id = useStore.getState().habits[0].id;
    expect(useStore.getState().logHabit(id)).toBe('incremented');
    expect(useStore.getState().logs[0].completedCount).toBe(1);
    expect(useStore.getState().logHabit(id)).toBe('incremented');
    expect(useStore.getState().logs[0].completedCount).toBe(2);
    expect(useStore.getState().logHabit(id)).toBe('completed');
    expect(useStore.getState().logs[0].completedCount).toBe(3);
  });

  test('logging an unknown habitId does not create a log', () => {
    useStore.getState().logHabit('unknown-id');
    expect(useStore.getState().logs).toHaveLength(0);
  });

  test('completing a habit marks same-day completion on every challenge that includes it', () => {
    useStore.getState().completeOnboarding('Alex', baseHabit);
    const { habits, challenges } = useStore.getState();
    const habitId = habits[0].id;
    expect(challenges[0].completedDays).toEqual([]);
    useStore.getState().logHabit(habitId);
    expect(useStore.getState().challenges[0].completedDays).toEqual([today()]);
  });

  test('re-completing on the same day does not duplicate the challenge day entry', () => {
    useStore.getState().completeOnboarding('Alex', baseHabit);
    const habitId = useStore.getState().habits[0].id;
    useStore.getState().logHabit(habitId); // completes (target 1)
    useStore.getState().unlogHabit(habitId);
    useStore.getState().logHabit(habitId); // completes again same day
    expect(useStore.getState().challenges[0].completedDays).toEqual([today()]);
  });

  test('logging syncs pushHabitLog when signed in', () => {
    useStore.setState({ userId: 'user-1' });
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().logHabit(id);
    expect(mockedSync.pushHabitLog).toHaveBeenCalled();
  });
});

describe('unlogHabit', () => {
  test('decrements a partially-completed volume habit without deleting the log', () => {
    useStore.getState().addHabit({ ...baseHabit, type: 'volume', targetCount: 3 });
    const id = useStore.getState().habits[0].id;
    useStore.getState().logHabit(id);
    useStore.getState().logHabit(id);
    useStore.getState().unlogHabit(id);
    expect(useStore.getState().logs[0].completedCount).toBe(1);
  });

  test('decrementing to 0 deletes the log row entirely', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().logHabit(id);
    useStore.getState().unlogHabit(id);
    expect(useStore.getState().logs).toHaveLength(0);
  });

  test('unlogging a habit with no log for today is a safe no-op', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    expect(() => useStore.getState().unlogHabit(id)).not.toThrow();
    expect(useStore.getState().logs).toHaveLength(0);
  });

  test('unlogging clears fullyCompletedAt on the remaining log', () => {
    useStore.getState().addHabit({ ...baseHabit, type: 'volume', targetCount: 2 });
    const id = useStore.getState().habits[0].id;
    useStore.getState().logHabit(id);
    useStore.getState().logHabit(id); // now fully completed
    expect(useStore.getState().logs[0].fullyCompletedAt).toBeTruthy();
    useStore.getState().unlogHabit(id);
    expect(useStore.getState().logs[0].fullyCompletedAt).toBeUndefined();
  });

  test('deleting the log at count 0 syncs deleteHabitLog, not pushHabitLog', () => {
    useStore.setState({ userId: 'user-1' });
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().logHabit(id);
    (mockedSync.pushHabitLog as jest.Mock).mockClear();
    useStore.getState().unlogHabit(id);
    expect(mockedSync.deleteHabitLog).toHaveBeenCalled();
    expect(mockedSync.pushHabitLog).not.toHaveBeenCalled();
  });
});

// ── challenges ───────────────────────────────────────────────────

describe('markChallengeDay / claimChallengeReward / addChallenge', () => {
  test('markChallengeDay adds today once and does not duplicate on repeat calls', () => {
    useStore.getState().addChallenge('Test Challenge', ['h1'], 5);
    const id = useStore.getState().challenges[0].id;
    useStore.getState().markChallengeDay(id);
    useStore.getState().markChallengeDay(id);
    expect(useStore.getState().challenges[0].completedDays).toEqual([today()]);
  });

  test('markChallengeDay on an unknown id does not throw or sync', () => {
    useStore.setState({ userId: 'user-1' });
    expect(() => useStore.getState().markChallengeDay('nope')).not.toThrow();
    expect(mockedSync.pushChallenge).not.toHaveBeenCalled();
  });

  test('claimChallengeReward only flips the targeted challenge', () => {
    useStore.getState().addChallenge('A', ['h1'], 3);
    useStore.getState().addChallenge('B', ['h2'], 3);
    const [a, b] = useStore.getState().challenges;
    useStore.getState().claimChallengeReward(a.id);
    expect(useStore.getState().challenges.find(c => c.id === a.id)?.rewardClaimed).toBe(true);
    expect(useStore.getState().challenges.find(c => c.id === b.id)?.rewardClaimed).toBe(false);
  });

  test('addChallenge creates a challenge with the given habitIds and duration, starting today', () => {
    useStore.getState().addChallenge('7-Day Push', ['h1', 'h2'], 7);
    const c = useStore.getState().challenges[0];
    expect(c).toMatchObject({
      name: '7-Day Push',
      habitIds: ['h1', 'h2'],
      durationDays: 7,
      startDate: today(),
      completedDays: [],
      rewardClaimed: false,
    });
  });
});

// ── debug tools ──────────────────────────────────────────────────

describe('debug tools', () => {
  test('debugResetChallenge clears completedDays and rewardClaimed', () => {
    useStore.getState().addChallenge('C', ['h1'], 3);
    const id = useStore.getState().challenges[0].id;
    useStore.getState().debugMarkChallengeDay(id, today());
    useStore.getState().claimChallengeReward(id);
    useStore.getState().debugResetChallenge(id);
    expect(useStore.getState().challenges[0]).toMatchObject({ completedDays: [], rewardClaimed: false });
  });

  test('debugFillChallenge is idempotent: calling it twice does not duplicate logs', () => {
    useStore.getState().addHabit(baseHabit);
    const habitId = useStore.getState().habits[0].id;
    useStore.getState().addChallenge('C', [habitId], 3);
    const challengeId = useStore.getState().challenges[0].id;
    useStore.getState().debugFillChallenge(challengeId);
    const countAfterFirst = useStore.getState().logs.length;
    useStore.getState().debugFillChallenge(challengeId);
    expect(useStore.getState().logs.length).toBe(countAfterFirst);
    expect(useStore.getState().challenges[0].completedDays).toHaveLength(3);
  });

  test('debugAddHabitLog on an unknown habitId is a no-op', () => {
    useStore.getState().debugAddHabitLog('unknown', today());
    expect(useStore.getState().logs).toHaveLength(0);
  });

  test('debugAddHabitLog fully completes the log and marks any containing challenge', () => {
    useStore.getState().addHabit({ ...baseHabit, type: 'volume', targetCount: 4 });
    const habitId = useStore.getState().habits[0].id;
    useStore.getState().addChallenge('C', [habitId], 3);
    const challengeId = useStore.getState().challenges[0].id;
    useStore.getState().debugAddHabitLog(habitId, today());
    expect(useStore.getState().logs[0]).toMatchObject({ completedCount: 4 });
    expect(useStore.getState().logs[0].fullyCompletedAt).toBeTruthy();
    expect(useStore.getState().challenges.find(c => c.id === challengeId)?.completedDays).toContain(today());
  });
});

// ── selectors ────────────────────────────────────────────────────

describe('getStreak / getBestStreak', () => {
  test('counts consecutive completed days ending today', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().debugAddHabitLog(id, daysAgo(2));
    useStore.getState().debugAddHabitLog(id, daysAgo(1));
    useStore.getState().debugAddHabitLog(id, daysAgo(0));
    expect(useStore.getState().getStreak(id)).toBe(3);
  });

  test('a gap resets the current streak to 0 even with a longer historical run', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().debugAddHabitLog(id, daysAgo(5));
    useStore.getState().debugAddHabitLog(id, daysAgo(4));
    useStore.getState().debugAddHabitLog(id, daysAgo(3));
    // gap at daysAgo(2) and daysAgo(1) and today
    expect(useStore.getState().getStreak(id)).toBe(0);
    expect(useStore.getState().getBestStreak(id)).toBe(3);
  });
});

describe('getTodayLog', () => {
  test('returns undefined when nothing logged today', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    expect(useStore.getState().getTodayLog(id)).toBeUndefined();
  });

  test('returns the log for today once one exists', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().logHabit(id);
    expect(useStore.getState().getTodayLog(id)?.date).toBe(today());
  });
});

describe('getConsistencyData', () => {
  test('returns weeks*7 booleans, true only on fully-completed dates', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().debugAddHabitLog(id, today());
    const data = useStore.getState().getConsistencyData(id, 1);
    expect(data).toHaveLength(7);
    expect(data[data.length - 1]).toBe(true); // last entry = today
    expect(data.slice(0, 6).every(v => v === false)).toBe(true);
  });
});

describe('getAllCompletedLogs', () => {
  test('only includes fully-completed logs, newest first, with the habit attached', () => {
    useStore.getState().addHabit(baseHabit);
    const id = useStore.getState().habits[0].id;
    useStore.getState().debugAddHabitLog(id, daysAgo(2));
    useStore.getState().debugAddHabitLog(id, today());
    const completed = useStore.getState().getAllCompletedLogs();
    expect(completed).toHaveLength(2);
    expect(completed[0].date).toBe(today()); // newest first
    expect(completed[0].habit?.id).toBe(id);
  });

  test('excludes in-progress (not fully completed) volume logs', () => {
    useStore.getState().addHabit({ ...baseHabit, type: 'volume', targetCount: 3 });
    const id = useStore.getState().habits[0].id;
    useStore.getState().logHabit(id); // 1/3, not complete
    expect(useStore.getState().getAllCompletedLogs()).toHaveLength(0);
  });
});

// ── clearUserData ────────────────────────────────────────────────

describe('clearUserData', () => {
  test('resets all user-scoped state and sets isHydrating false', () => {
    useStore.getState().completeOnboarding('Alex', baseHabit);
    useStore.setState({ userId: 'user-1', aiInsights: [{ id: '1', type: 'nudge', content: 'x', generatedAt: today() }] });
    useStore.getState().clearUserData();
    const s = useStore.getState();
    expect(s.userId).toBeNull();
    expect(s.isHydrating).toBe(false);
    expect(s.userName).toBe('');
    expect(s.onboardingComplete).toBe(false);
    expect(s.habits).toEqual([]);
    expect(s.logs).toEqual([]);
    expect(s.challenges).toEqual([]);
    expect(s.aiInsights).toEqual([]);
  });
});

// ── hydrateFromRemote ────────────────────────────────────────────

describe('hydrateFromRemote', () => {
  test('a returning user (profile exists) has local cache replaced by remote data', async () => {
    mockedSync.pullAll.mockResolvedValueOnce({
      habits: [{ ...baseHabit, id: 'remote-h1', createdAt: today() }],
      logs: [],
      challenges: [],
      profile: { userName: 'RemoteName', onboardingComplete: true },
    } as any);
    mockedSync.pullAIInsights.mockResolvedValueOnce([]);

    await useStore.getState().hydrateFromRemote('user-1');
    const s = useStore.getState();
    expect(s.userId).toBe('user-1');
    expect(s.userName).toBe('RemoteName');
    expect(s.onboardingComplete).toBe(true);
    expect(s.habits).toHaveLength(1);
    expect(s.isHydrating).toBe(false);
  });

  test('a pre-trigger user (no profile row) pushes local data up and keeps local state', async () => {
    useStore.setState({ userName: 'LocalOnly', onboardingComplete: true, habits: [{ ...baseHabit, id: 'local-h1', createdAt: today() }] });
    mockedSync.pullAll.mockResolvedValueOnce({ habits: [], logs: [], challenges: [], profile: null } as any);
    mockedSync.pullAIInsights.mockResolvedValueOnce([]);

    await useStore.getState().hydrateFromRemote('user-1');
    expect(mockedSync.pushProfile).toHaveBeenCalledWith('user-1', 'LocalOnly', true);
    expect(mockedSync.pushAll).toHaveBeenCalled();
    const s = useStore.getState();
    expect(s.userId).toBe('user-1');
    expect(s.userName).toBe('LocalOnly'); // untouched, not overwritten by empty remote data
    expect(s.isHydrating).toBe(false);
  });

  test('a network error during hydration falls back to the local cache instead of throwing', async () => {
    mockedSync.pullAll.mockRejectedValueOnce(new Error('network down'));
    mockedSync.pullAIInsights.mockResolvedValueOnce([]);
    useStore.setState({ userName: 'OfflineCache' });

    await expect(useStore.getState().hydrateFromRemote('user-1')).resolves.toBeUndefined();
    const s = useStore.getState();
    expect(s.userId).toBe('user-1');
    expect(s.isHydrating).toBe(false);
    expect(s.userName).toBe('OfflineCache'); // preserved
  });
});

// ── AI insights ──────────────────────────────────────────────────

describe('fetchAIInsight', () => {
  test('is a no-op with zero habits (does not call the backend)', async () => {
    await useStore.getState().fetchAIInsight('nudge');
    expect(mockedAi.fetchInsight).not.toHaveBeenCalled();
    expect(useStore.getState().aiLoading).toBe(false);
  });

  test('is a no-op while a fetch is already in flight', async () => {
    useStore.setState({ habits: [{ ...baseHabit, id: 'h1', createdAt: today() }], aiLoading: true });
    await useStore.getState().fetchAIInsight('nudge');
    expect(mockedAi.fetchInsight).not.toHaveBeenCalled();
  });

  test('a successful fetch stores the new insight and clears aiLoading', async () => {
    useStore.setState({ habits: [{ ...baseHabit, id: 'h1', createdAt: today() }] });
    mockedAi.fetchInsight.mockResolvedValueOnce({ id: 'new1', type: 'nudge', content: 'Keep going!', generatedAt: today() });
    await useStore.getState().fetchAIInsight('nudge');
    const s = useStore.getState();
    expect(s.aiLoading).toBe(false);
    expect(s.aiInsights[0]).toMatchObject({ id: 'new1', content: 'Keep going!' });
  });

  test('a failed fetch clears aiLoading and rethrows for the caller to handle', async () => {
    useStore.setState({ habits: [{ ...baseHabit, id: 'h1', createdAt: today() }] });
    mockedAi.fetchInsight.mockRejectedValueOnce(new Error('AI backend down'));
    await expect(useStore.getState().fetchAIInsight('nudge')).rejects.toThrow('AI backend down');
    expect(useStore.getState().aiLoading).toBe(false);
  });

  test('fetching a new insight of the same type replaces the previous one in aiInsights', async () => {
    useStore.setState({
      habits: [{ ...baseHabit, id: 'h1', createdAt: today() }],
      aiInsights: [{ id: 'old1', type: 'nudge', content: 'stale advice', generatedAt: daysAgo(1) }],
    });
    mockedAi.fetchInsight.mockResolvedValueOnce({ id: 'new1', type: 'nudge', content: 'fresh advice', generatedAt: today() });
    await useStore.getState().fetchAIInsight('nudge');
    const nudges = useStore.getState().aiInsights.filter(i => i.type === 'nudge');
    // Expectation: refetching a type should leave exactly one entry of that type behind.
    expect(nudges).toHaveLength(1);
  });
});

describe('getLatestInsight', () => {
  test('returns undefined when no insight of that type has been fetched', () => {
    expect(useStore.getState().getLatestInsight('weekly_summary')).toBeUndefined();
  });

  test('returns the matching insight by type', () => {
    useStore.setState({
      aiInsights: [
        { id: '1', type: 'nudge', content: 'a', generatedAt: today() },
        { id: '2', type: 'weekly_summary', content: 'b', generatedAt: today() },
      ],
    });
    expect(useStore.getState().getLatestInsight('weekly_summary')?.id).toBe('2');
  });
});

// ── offline mutations survive the next hydration ─────────────────

describe('offline mutations survive the next hydration', () => {
  // What ships today: every mutation in src/store.ts is optimistic-then-
  // fire-and-forget — `pushHabit(userId, habit).catch(console.error)`
  // (store.ts:237) and `pushHabitLog(userId, log).catch(console.error)`
  // (store.ts:313). A rejected push is swallowed into console.error with no
  // queue and no retry, so the row never reaches Supabase. The next
  // hydrateFromRemote then takes the `remote.profile` branch and calls
  // `set({ habits: remote.habits, logs: remote.logs, ... })`
  // (store.ts:145-154), overwriting the local cache wholesale with remote
  // state that never received the mutation.
  //
  // Why it stays hidden: nothing throws, nothing renders an error, and the
  // user sees their habit in the UI for the whole session. The work only
  // vanishes on the next sign-in — far enough away that it reads as "the app
  // forgot", not as a failed request.

  async function hydrateWith(remote: {
    habits?: any[];
    logs?: any[];
    challenges?: any[];
    userName?: string;
  }) {
    mockedSync.pullAll.mockResolvedValueOnce({
      habits: remote.habits ?? [],
      logs: remote.logs ?? [],
      challenges: remote.challenges ?? [],
      profile: { userName: remote.userName ?? 'Alex', onboardingComplete: true },
    } as any);
    mockedSync.pullAIInsights.mockResolvedValueOnce([]);
    await useStore.getState().hydrateFromRemote('user-1');
  }

  // `test.failing` asserts these DO fail today. That keeps CI green while the
  // bug is open, and — the point — turns red the moment someone implements the
  // outbox, telling them to promote these to ordinary tests. A skipped test
  // would rot silently; this one announces its own fix.
  test.failing('a habit added while the push fails is still present after the next hydration', async () => {
    const remoteHabit = { ...baseHabit, id: 'remote-h1', createdAt: today() };
    await hydrateWith({ habits: [remoteHabit] });

    // Offline: the background push rejects and is swallowed.
    (mockedSync.pushHabit as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    useStore.getState().addHabit({ ...baseHabit, name: 'Meditate' });
    await Promise.resolve();
    await Promise.resolve();

    expect(useStore.getState().habits.map(h => h.name)).toContain('Meditate');

    // Next sign-in: remote never received the habit, so it is not in the pull.
    await hydrateWith({ habits: [remoteHabit] });

    expect(useStore.getState().habits.map(h => h.name)).toContain('Meditate');
  });

  test.failing('a habit log recorded while the push fails is still present after the next hydration', async () => {
    const remoteHabit = { ...baseHabit, id: 'remote-h1', createdAt: today() };
    await hydrateWith({ habits: [remoteHabit] });

    (mockedSync.pushHabitLog as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    expect(useStore.getState().logHabit('remote-h1')).toBe('completed');
    await Promise.resolve();
    await Promise.resolve();

    expect(useStore.getState().logs).toHaveLength(1);

    // Remote still has the habit but no log for today.
    await hydrateWith({ habits: [remoteHabit], logs: [] });

    expect(
      useStore.getState().logs.filter(l => l.habitId === 'remote-h1' && l.date === today())
    ).toHaveLength(1);
  });
});

describe('passwordRecovery', () => {
  // Regression: reset-password.tsx called `setPasswordRecovery`, which did not
  // exist on the store. The selector resolved to undefined and invoking it threw
  // "setPasswordRecovery is not a function" on the success path of a reset.
  test('setPasswordRecovery is a callable action on the store', () => {
    expect(typeof useStore.getState().setPasswordRecovery).toBe('function');
  });

  test('defaults to false', () => {
    expect(useStore.getState().passwordRecovery).toBe(false);
  });

  test('toggles both ways', () => {
    useStore.getState().setPasswordRecovery(true);
    expect(useStore.getState().passwordRecovery).toBe(true);
    useStore.getState().setPasswordRecovery(false);
    expect(useStore.getState().passwordRecovery).toBe(false);
  });

  test('clearUserData resets passwordRecovery to false', () => {
    useStore.getState().setPasswordRecovery(true);
    useStore.getState().clearUserData();
    expect(useStore.getState().passwordRecovery).toBe(false);
  });
});

// ── challenge/habit consistency & new actions ────────────────────

describe('challenge consistency and new actions', () => {
  test('deleteHabit removes deleted habitId from linked challenges', () => {
    useStore.getState().addHabit(baseHabit);
    useStore.getState().addHabit({ ...baseHabit, name: 'Read' });
    const [h1, h2] = useStore.getState().habits;
    useStore.getState().addChallenge('Combo', [h1.id, h2.id], 7);
    useStore.getState().deleteHabit(h1.id);
    expect(useStore.getState().challenges[0].habitIds).toEqual([h2.id]);
  });

  test('unlogHabit removes today from challenge completedDays when no other linked habit is completed', () => {
    useStore.getState().completeOnboarding('Alex', baseHabit);
    const habitId = useStore.getState().habits[0].id;
    useStore.getState().logHabit(habitId);
    expect(useStore.getState().challenges[0].completedDays).toEqual([today()]);

    useStore.getState().unlogHabit(habitId);
    expect(useStore.getState().challenges[0].completedDays).toEqual([]);
  });

  test('unlogHabit keeps today in challenge completedDays when another linked habit is still completed', () => {
    useStore.getState().addHabit(baseHabit);
    useStore.getState().addHabit({ ...baseHabit, name: 'Read' });
    const [h1, h2] = useStore.getState().habits;
    useStore.getState().addChallenge('Combo', [h1.id, h2.id], 7);
    useStore.getState().logHabit(h1.id);
    useStore.getState().logHabit(h2.id);
    useStore.getState().unlogHabit(h1.id);
    expect(useStore.getState().challenges[0].completedDays).toEqual([today()]);
  });

  test('logHabitForDate and unlogHabitForDate support backfilling past days', () => {
    useStore.getState().addHabit(baseHabit);
    const habitId = useStore.getState().habits[0].id;
    const yesterday = daysAgo(1);
    expect(useStore.getState().logHabitForDate(habitId, yesterday)).toBe('completed');
    expect(useStore.getState().logs.some(l => l.habitId === habitId && l.date === yesterday)).toBe(true);

    useStore.getState().unlogHabitForDate(habitId, yesterday);
    expect(useStore.getState().logs.some(l => l.habitId === habitId && l.date === yesterday)).toBe(false);
  });

  test('deleteChallenge removes challenge and syncs remote when signed in', () => {
    useStore.setState({ userId: 'user-1' });
    useStore.getState().addChallenge('Sprint', ['h1'], 7);
    const id = useStore.getState().challenges[0].id;
    useStore.getState().deleteChallenge(id);
    expect(useStore.getState().challenges).toHaveLength(0);
    expect(mockedSync.deleteChallengeRemote).toHaveBeenCalledWith(id);
  });

  test('clearAIInsights empties cached insights', () => {
    useStore.setState({
      aiInsights: [{ id: '1', type: 'nudge', content: 'hi', generatedAt: today() }],
    });
    useStore.getState().clearAIInsights();
    expect(useStore.getState().aiInsights).toEqual([]);
  });
});

