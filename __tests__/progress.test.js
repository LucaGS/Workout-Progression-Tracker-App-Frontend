const {
  estimateOneRepMax,
  analyzeExercise,
  recordsForSet,
  volumeRecord,
  nextMilestone,
  nextTarget,
  weekStreak,
  groupSetRows,
  summarizeProgress,
  summarizeWorkout,
  platesPerSide,
} = require('../src/domain/progress');

const session = (workoutId, date, sets) => ({
  workoutId,
  date,
  sets: sets.map(([weight, reps], i) => ({ setNumber: i + 1, weight, reps })),
});

const NOW = new Date('2026-12-18T12:00:00');

describe('estimateOneRepMax', () => {
  it('uses Epley and keeps singles as they are', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(80, 8)).toBe(101.5); // 80 * (1 + 8/30) = 101.33 -> 101.5
    expect(estimateOneRepMax(0, 10)).toBe(0);
  });

  it('caps reps at 12', () => {
    expect(estimateOneRepMax(50, 20)).toBe(estimateOneRepMax(50, 12));
  });
});

describe('analyzeExercise', () => {
  const history = [
    session('w1', '2026-11-01T10:00:00', [[60, 8], [60, 8], [60, 7]]),
    session('w2', '2026-11-08T10:00:00', [[62.5, 8], [62.5, 8], [62.5, 8]]),
    session('w3', '2026-11-15T10:00:00', [[62.5, 9], [62.5, 8], [60, 8]]),
    session('w4', '2026-12-15T10:00:00', [[60, 5]]),
  ];

  it('does not count the first session or sets within it as records', () => {
    const a = analyzeExercise([session('w1', '2026-11-01', [[60, 5], [70, 5]])], { now: NOW });
    expect(a.sessions[0].records).toEqual([]);
    expect(a.bests.weight.value).toBe(70);
  });

  it('marks weight, rep and volume records per session', () => {
    const a = analyzeExercise(history, { now: NOW });
    expect(a.kind).toBe('weighted');
    expect(a.sessions[1].records.map((r) => r.type)).toEqual(['weight', 'volume']);
    expect(a.sessions[1].records[0]).toMatchObject({ value: 62.5, previous: 60 });
    // 62.5 x 9 beats 62.5 x 8: a rep record at a known weight
    expect(a.sessions[2].records.map((r) => r.type)).toContain('reps');
    expect(a.sessions[3].records).toEqual([]);
    expect(a.recordCount).toBe(a.sessions.reduce((s, x) => s + x.records.length, 0));
  });

  it('reports the trend as best now against the first session', () => {
    const a = analyzeExercise(history, { now: NOW });
    expect(a.trend.from).toBe(estimateOneRepMax(60, 8));
    expect(a.trend.to).toBe(estimateOneRepMax(62.5, 9));
    expect(a.trend.percent).toBeGreaterThan(0);
  });

  it('compares each session with the previous one', () => {
    const a = analyzeExercise(history, { now: NOW });
    expect(a.sessions[0].previous).toBeNull();
    expect(a.sessions[1].previous.topWeight).toBe(60);
  });

  it('suggests one more rep or a bit more weight', () => {
    const a = analyzeExercise(history, { now: NOW });
    expect(a.target.options).toEqual([
      { weight: 60, reps: 6 },
      { weight: 62.5, reps: 5 },
    ]);
  });

  it('treats exercises without weight as bodyweight and tracks reps', () => {
    const a = analyzeExercise(
      [session('a', '2026-12-01', [[0, 8], [0, 7]]), session('b', '2026-12-08', [[0, 10], [0, 8]])],
      { now: NOW },
    );
    expect(a.kind).toBe('bodyweight');
    expect(a.metric).toBe('reps');
    expect(a.sessions[1].records.map((r) => r.type)).toEqual(['reps', 'volume']);
    expect(a.milestone).toMatchObject({ unit: 'reps', target: 15, previous: 10 });
    expect(a.target.options).toEqual([{ reps: 11, weight: 0 }]);
  });

  it('handles an empty history', () => {
    const a = analyzeExercise([], { now: NOW });
    expect(a.totalSessions).toBe(0);
    expect(a.trend).toBeNull();
    expect(a.milestone).toBeNull();
    expect(a.target).toBeNull();
  });
});

describe('live record checks', () => {
  it('detects records against history while a workout runs', () => {
    const a = analyzeExercise([session('w1', '2026-12-01', [[80, 8]])], { now: NOW });
    let bests = a.bests;
    let r = recordsForSet(bests, { weight: 80, reps: 7 }, 'weighted', 'now');
    expect(r.records).toEqual([]);
    bests = r.bests;
    r = recordsForSet(bests, { weight: 80, reps: 10 }, 'weighted', 'now');
    expect(r.records.map((x) => x.type)).toEqual(['reps']);
    r = recordsForSet(r.bests, { weight: 77.5, reps: 12 }, 'weighted', 'now');
    expect(r.records.map((x) => x.type)).toEqual(['e1rm']);
    r = recordsForSet(r.bests, { weight: 85, reps: 3 }, 'weighted', 'now');
    expect(r.records[0]).toMatchObject({ type: 'weight', value: 85, previous: 80 });
  });

  it('flags a volume record once the session passes the best', () => {
    const a = analyzeExercise([session('w1', '2026-12-01', [[80, 8]])], { now: NOW });
    expect(volumeRecord(a.bests, 600, 'weighted').record).toBeNull();
    expect(volumeRecord(a.bests, 700, 'weighted').record).toMatchObject({ type: 'volume', previous: 640 });
  });
});

describe('milestones', () => {
  it('picks the next round weight and its plates', () => {
    expect(nextMilestone('weighted', 92.5)).toMatchObject({ target: 100, previous: 90, remaining: 7.5, plates: 2 });
    expect(nextMilestone('weighted', 100).target).toBe(120);
    expect(nextMilestone('weighted', 12).target).toBe(15);
    expect(platesPerSide(140)).toBe(3);
    expect(platesPerSide(120)).toBeNull();
  });
});

describe('nextTarget', () => {
  it('uses small steps for light weights', () => {
    expect(nextTarget('weighted', { topSet: { weight: 8, reps: 12 }, maxReps: 12 }).options[1]).toEqual({ weight: 9, reps: 12 });
  });
});

describe('weekStreak', () => {
  it('counts weeks in a row and keeps the streak alive in the current week', () => {
    const dates = ['2026-12-08T10:00:00', '2026-12-01T10:00:00', '2026-11-24T10:00:00', '2026-11-03T10:00:00'];
    expect(weekStreak(dates, NOW)).toBe(3); // this week (14.12.) has nothing yet
    expect(weekStreak([...dates, '2026-12-16T10:00:00'], NOW)).toBe(4);
    expect(weekStreak(['2026-11-03T10:00:00'], NOW)).toBe(0);
  });
});

describe('overview and workout summary', () => {
  const rows = [
    ['w1', '2026-12-01T10:00:00', 'bench', 'Bankdrücken', 1, 8, 80],
    ['w1', '2026-12-01T10:00:00', 'bench', 'Bankdrücken', 2, 8, 80],
    ['w1', '2026-12-01T10:00:00', 'dips', 'Dips', 1, 10, 0],
    ['w2', '2026-12-15T10:00:00', 'bench', 'Bankdrücken', 1, 8, 82.5],
    ['w2', '2026-12-15T10:00:00', 'bench', 'Bankdrücken', 2, 7, 82.5],
    ['w2', '2026-12-15T10:00:00', 'dips', 'Dips', 1, 9, 0],
  ].map(([workoutId, startedAt, exerciseId, exerciseName, setNumber, reps, weight]) => ({
    workoutId,
    startedAt,
    exerciseId,
    exerciseName,
    setNumber,
    reps,
    weight,
  }));

  it('groups rows into exercises with sessions', () => {
    const groups = groupSetRows(rows);
    expect(groups.map((g) => g.name)).toEqual(['Bankdrücken', 'Dips']);
    expect(groups[0].sessions).toHaveLength(2);
    expect(groups[0].sessions[1].sets.map((s) => s.reps)).toEqual([8, 7]);
  });

  it('summarizes progress over all exercises', () => {
    const s = summarizeProgress(rows, { now: NOW });
    expect(s.totalWorkouts).toBe(2);
    expect(s.recordsLast7).toBeGreaterThan(0);
    expect(s.recentRecords[0]).toMatchObject({ name: 'Bankdrücken', record: { type: 'weight', value: 82.5 } });
  });

  it('summarizes a finished workout against earlier ones', () => {
    const s = summarizeWorkout(rows, 'w2', { now: NOW });
    expect(s.setCount).toBe(3);
    expect(s.records.map((r) => r.type)).toContain('weight');
    expect(s.volume).toBe(82.5 * 15);
    expect(s.volumeChangePercent).toBe(Math.round(((82.5 * 15 - 1280) / 1280) * 100));
    expect(s.improved).toBe(1);
  });

  it('ignores later workouts when summarizing an earlier one', () => {
    const s = summarizeWorkout(rows, 'w1', { now: NOW });
    expect(s.records).toEqual([]);
  });
});
