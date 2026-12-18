// Progress analysis for single exercises. Pure functions, no I/O: they take
// logged sets and turn them into the numbers the UI uses to make progress
// visible (records, trends, milestones, the next target to beat).
//
// A "session" is all sets of one exercise in one workout:
//   { workoutId, date, sets: [{ setNumber, reps, weight }] }

export const RECORD_TYPES = ['weight', 'e1rm', 'reps', 'volume'];

const DAY_MS = 24 * 60 * 60 * 1000;

const num = (v) => Number(v) || 0;
const roundHalf = (v) => Math.round(v * 2) / 2;
const round1 = (v) => Math.round(v * 10) / 10;

// Epley formula. Reps are capped at 12 because the estimate gets unreliable
// above that; a single is taken as is.
export const estimateOneRepMax = (weight, reps) => {
  const w = num(weight);
  const r = num(reps);
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return roundHalf(w * (1 + Math.min(r, 12) / 30));
};

const validSets = (sets) => (sets || []).filter((s) => num(s.reps) > 0);

// Heaviest set, more reps wins a tie.
const pickTopSet = (sets) =>
  sets.reduce((best, s) => {
    if (!best) return s;
    if (num(s.weight) > num(best.weight)) return s;
    if (num(s.weight) === num(best.weight) && num(s.reps) > num(best.reps)) return s;
    return best;
  }, null);

export const sessionStats = (session) => {
  const sets = validSets(session.sets);
  const top = pickTopSet(sets);
  return {
    workoutId: session.workoutId,
    date: session.date,
    setCount: sets.length,
    topSet: top ? { weight: num(top.weight), reps: num(top.reps) } : null,
    topWeight: top ? num(top.weight) : 0,
    bestE1rm: sets.reduce((m, s) => Math.max(m, estimateOneRepMax(s.weight, s.reps)), 0),
    volume: round1(sets.reduce((sum, s) => sum + num(s.reps) * num(s.weight), 0)),
    totalReps: sets.reduce((sum, s) => sum + num(s.reps), 0),
    maxReps: sets.reduce((m, s) => Math.max(m, num(s.reps)), 0),
    sets: sets.map((s) => ({ setNumber: num(s.setNumber), reps: num(s.reps), weight: num(s.weight) })),
  };
};

// 'weighted' as soon as any set had weight, otherwise a bodyweight exercise
// where reps are the measure.
export const exerciseKind = (sessions) =>
  sessions.some((s) => (s.sets || []).some((set) => num(set.weight) > 0)) ? 'weighted' : 'bodyweight';

// The metric that best describes "stronger" for this kind of exercise.
export const mainMetric = (kind) => (kind === 'weighted' ? 'e1rm' : 'reps');

export const metricValue = (stats, metric, kind = 'weighted') => {
  switch (metric) {
    case 'weight':
      return stats.topWeight;
    case 'e1rm':
      return stats.bestE1rm;
    case 'volume':
      return kind === 'weighted' ? stats.volume : stats.totalReps;
    case 'reps':
      return stats.maxReps;
    default:
      return 0;
  }
};

const sortByDate = (sessions) =>
  [...sessions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

// Running bests -----------------------------------------------------------
//
// Record state used both for history and while a workout is running.

export const emptyBests = () => ({
  weight: null, // { value, reps, date }
  e1rm: null, // { value, weight, reps, date }
  reps: null, // { value, weight, date }
  volume: null, // { value, date }
  repsAtWeight: {}, // weight -> max reps
  sessionCount: 0, // finished earlier sessions; records only count once there is one
});

const cloneBests = (b) => ({ ...b, repsAtWeight: { ...b.repsAtWeight } });

// Which records does one set break? `kind` decides whether reps alone count.
// A rep record for weighted exercises means: more reps at a weight you have
// done before. A heavier weight is already a weight record.
export const recordsForSet = (bests, set, kind, date) => {
  const w = num(set.weight);
  const r = num(set.reps);
  const records = [];
  if (r <= 0) return { records, bests };
  // One record per set, the most concrete one: heavier weight, then more reps
  // at a known weight, then a better estimated max.
  const next = cloneBests(bests);
  const hadHistory = bests.sessionCount > 0;

  if (kind === 'weighted' && w > 0) {
    if (!next.weight || w > next.weight.value) {
      if (hadHistory) records.push({ type: 'weight', value: w, previous: next.weight?.value ?? null, reps: r });
      next.weight = { value: w, reps: r, date };
    } else if (w === next.weight.value && r > next.weight.reps) {
      next.weight = { value: w, reps: r, date };
    }
    const atWeight = next.repsAtWeight[w];
    if (atWeight !== undefined && r > atWeight && !records.length) {
      records.push({ type: 'reps', value: r, previous: atWeight, weight: w });
    }
    if (atWeight === undefined || r > atWeight) next.repsAtWeight[w] = r;
    const e = estimateOneRepMax(w, r);
    if (!next.e1rm || e > next.e1rm.value) {
      if (hadHistory && !records.length) records.push({ type: 'e1rm', value: e, previous: next.e1rm?.value ?? null, weight: w, reps: r });
      next.e1rm = { value: e, weight: w, reps: r, date };
    }
  }

  if (!next.reps || r > next.reps.value) {
    if (kind === 'bodyweight' && hadHistory) records.push({ type: 'reps', value: r, previous: next.reps?.value ?? null, weight: w });
    next.reps = { value: r, weight: w, date };
  }
  return { records, bests: next };
};

// Volume record for a whole session (checked once the session's volume is
// known, or live as it grows).
export const volumeRecord = (bests, volume, kind, date) => {
  const prev = bests.volume?.value ?? null;
  const broken = prev !== null && bests.sessionCount > 0 && volume > prev;
  const next = !bests.volume || volume > bests.volume.value ? { ...bests, volume: { value: volume, date } } : bests;
  return { record: broken ? { type: 'volume', value: volume, previous: prev, kind } : null, bests: next };
};

// Weeks --------------------------------------------------------------------

// Monday of the week, local time, as YYYY-MM-DD.
export const weekKey = (value) => {
  const d = new Date(value);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  const mm = String(monday.getMonth() + 1).padStart(2, '0');
  const dd = String(monday.getDate()).padStart(2, '0');
  return `${monday.getFullYear()}-${mm}-${dd}`;
};

// Weeks in a row with at least one training. The streak stays alive while the
// current week has no training yet.
export const weekStreak = (dates, now = new Date()) => {
  const weeks = new Set(dates.map(weekKey));
  if (weeks.size === 0) return 0;
  const cursor = new Date(now);
  if (!weeks.has(weekKey(cursor))) cursor.setDate(cursor.getDate() - 7);
  let streak = 0;
  while (weeks.has(weekKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 7);
  }
  return streak;
};

// Milestones -----------------------------------------------------------------

const REP_MILESTONES = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100];

const weightStep = (value) => {
  if (value < 20) return 5;
  if (value < 100) return 10;
  if (value < 200) return 20;
  return 25;
};

// 60, 100, 140 ... kg on a 20 kg bar are one, two, three 20 kg plates per side.
export const platesPerSide = (weight) => {
  const n = (weight - 20) / 40;
  return Number.isInteger(n) && n >= 1 ? n : null;
};

export const nextMilestone = (kind, best) => {
  const value = num(best);
  if (kind === 'bodyweight') {
    const next = REP_MILESTONES.find((m) => m > value) ?? (Math.floor(value / 25) + 1) * 25;
    const prevIndex = REP_MILESTONES.indexOf(next) - 1;
    const prev = prevIndex >= 0 ? REP_MILESTONES[prevIndex] : next === REP_MILESTONES[0] ? 0 : next - 25;
    return { unit: 'reps', target: next, previous: prev, remaining: next - value, progress: Math.max(0, Math.min(1, (value - prev) / (next - prev))) };
  }
  const step = weightStep(value);
  const next = (Math.floor(value / step) + 1) * step;
  const prev = next - step;
  return {
    unit: 'kg',
    target: next,
    previous: prev,
    remaining: round1(next - value),
    progress: Math.max(0, Math.min(1, (value - prev) / step)),
    plates: platesPerSide(next),
  };
};

// Next target ------------------------------------------------------------------

// Double progression: beat the last top set with one more rep, or the same
// reps with a little more weight.
export const nextTarget = (kind, lastStats) => {
  if (!lastStats || !lastStats.topSet) return null;
  if (kind === 'bodyweight') {
    return { options: [{ reps: lastStats.maxReps + 1, weight: 0 }] };
  }
  const { weight, reps } = lastStats.topSet;
  const increment = weight < 10 ? 1 : 2.5;
  return {
    options: [
      { weight, reps: reps + 1 },
      { weight: round1(weight + increment), reps },
    ],
  };
};

// Analysis -------------------------------------------------------------------

export const analyzeExercise = (rawSessions, { now = new Date() } = {}) => {
  const sessions = sortByDate(rawSessions || []).filter((s) => validSets(s.sets).length > 0);
  const kind = exerciseKind(sessions);
  let bests = emptyBests();
  const history = [];

  sessions.forEach((session) => {
    const stats = sessionStats(session);
    const records = [];
    // Sets in order; only the first record of each type counts for the session.
    for (const set of stats.sets) {
      const result = recordsForSet(bests, set, kind, session.date);
      bests = result.bests;
      result.records.forEach((rec) => {
        const existing = records.find((r) => r.type === rec.type);
        if (!existing) records.push(rec);
        else if (rec.value > existing.value) Object.assign(existing, rec, { previous: existing.previous });
      });
    }
    const vol = volumeRecord(bests, metricValue(stats, 'volume', kind), kind, session.date);
    bests = { ...vol.bests, sessionCount: bests.sessionCount + 1 };
    if (vol.record) records.push(vol.record);
    const previous = history[history.length - 1] || null;
    history.push({ ...stats, records, previous: previous ? summarizeForCompare(previous) : null });
  });

  const latest = history[history.length - 1] || null;
  const first = history[0] || null;
  const metric = mainMetric(kind);
  const bestMain = kind === 'weighted' ? bests.e1rm?.value ?? 0 : bests.reps?.value ?? 0;
  const firstMain = first ? metricValue(first, metric, kind) : 0;
  const cutoff = now.getTime() - 30 * DAY_MS;
  const recordSessions = history.filter((h) => h.records.length > 0);

  return {
    kind,
    metric,
    sessions: history,
    latest,
    bests,
    totalSessions: history.length,
    totalVolume: round1(history.reduce((sum, h) => sum + metricValue(h, 'volume', kind), 0)),
    recordCount: recordSessions.reduce((sum, h) => sum + h.records.length, 0),
    recordsLast30: recordSessions
      .filter((h) => new Date(h.date).getTime() >= cutoff)
      .reduce((sum, h) => sum + h.records.length, 0),
    trend: first
      ? {
          since: first.date,
          from: firstMain,
          to: bestMain,
          delta: round1(bestMain - firstMain),
          percent: firstMain > 0 ? Math.round(((bestMain - firstMain) / firstMain) * 100) : null,
        }
      : null,
    weekStreak: weekStreak(history.map((h) => h.date), now),
    milestone: history.length ? nextMilestone(kind, kind === 'weighted' ? bests.weight?.value : bests.reps?.value) : null,
    target: nextTarget(kind, latest),
  };
};

const summarizeForCompare = (stats) => ({
  date: stats.date,
  topWeight: stats.topWeight,
  bestE1rm: stats.bestE1rm,
  volume: stats.volume,
  totalReps: stats.totalReps,
  maxReps: stats.maxReps,
  sets: stats.sets,
});

// Change from the previous session for one metric, or null without one.
export const changeFromPrevious = (session, metric, kind) => {
  if (!session?.previous) return null;
  return round1(metricValue(session, metric, kind) - metricValue(session.previous, metric, kind));
};

// Grouping -------------------------------------------------------------------

// Flat set rows (one per logged set, with exercise and workout info) to
// exercises with sessions, oldest session first.
export const groupSetRows = (rows) => {
  const exercises = new Map();
  for (const row of rows || []) {
    if (!exercises.has(row.exerciseId)) {
      exercises.set(row.exerciseId, { exerciseId: row.exerciseId, name: row.exerciseName, sessions: new Map() });
    }
    const ex = exercises.get(row.exerciseId);
    if (!ex.sessions.has(row.workoutId)) {
      ex.sessions.set(row.workoutId, { workoutId: row.workoutId, date: row.startedAt, sets: [] });
    }
    ex.sessions.get(row.workoutId).sets.push({ setNumber: row.setNumber, reps: row.reps, weight: row.weight });
  }
  return [...exercises.values()].map((ex) => ({
    exerciseId: ex.exerciseId,
    name: ex.name,
    sessions: sortByDate([...ex.sessions.values()]).map((s) => ({
      ...s,
      sets: [...s.sets].sort((a, b) => num(a.setNumber) - num(b.setNumber)),
    })),
  }));
};

// Overview over all exercises: what improved, recent records, consistency.
export const summarizeProgress = (rows, { now = new Date() } = {}) => {
  const groups = groupSetRows(rows);
  const exercises = groups
    .map((g) => ({ exerciseId: g.exerciseId, name: g.name, analysis: analyzeExercise(g.sessions, { now }) }))
    .filter((e) => e.analysis.totalSessions > 0)
    .sort((a, b) => new Date(b.analysis.latest.date).getTime() - new Date(a.analysis.latest.date).getTime());

  const workouts = new Map();
  (rows || []).forEach((r) => workouts.set(r.workoutId, r.startedAt));
  const dates = [...workouts.values()];
  const weekAgo = now.getTime() - 7 * DAY_MS;
  const monthAgo = now.getTime() - 30 * DAY_MS;

  const recentRecords = exercises
    .flatMap((e) =>
      e.analysis.sessions
        .filter((s) => s.records.length > 0)
        .map((s) => ({ exerciseId: e.exerciseId, name: e.name, kind: e.analysis.kind, date: s.date, record: s.records[0], count: s.records.length })),
    )
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    exercises,
    totalWorkouts: workouts.size,
    workoutsLast30: dates.filter((d) => new Date(d).getTime() >= monthAgo).length,
    weekStreak: weekStreak(dates, now),
    recordsLast7: recentRecords.filter((r) => new Date(r.date).getTime() >= weekAgo).reduce((s, r) => s + r.count, 0),
    recordsLast30: recentRecords.filter((r) => new Date(r.date).getTime() >= monthAgo).reduce((s, r) => s + r.count, 0),
    recentRecords: recentRecords.slice(0, 5),
  };
};

// Summary of one finished workout, compared with each exercise's history.
export const summarizeWorkout = (rows, workoutId, { now = new Date() } = {}) => {
  const groups = groupSetRows(rows).filter((g) => g.sessions.some((s) => s.workoutId === workoutId));
  const workoutDate = groups[0]?.sessions.find((s) => s.workoutId === workoutId)?.date ?? null;
  const exercises = groups.map((g) => {
    const idx = g.sessions.findIndex((s) => s.workoutId === workoutId);
    // History up to and including this workout, so later sessions do not
    // change what counted as a record back then.
    const analysis = analyzeExercise(g.sessions.slice(0, idx + 1), { now });
    const session = analysis.sessions.find((s) => s.workoutId === workoutId) || analysis.latest;
    return { exerciseId: g.exerciseId, name: g.name, kind: analysis.kind, session, analysis };
  });
  const records = exercises.flatMap((e) => e.session.records.map((r) => ({ ...r, name: e.name, kind: e.kind })));
  const volume = round1(exercises.reduce((sum, e) => sum + (e.kind === 'weighted' ? e.session.volume : 0), 0));
  const previousVolume = exercises.reduce(
    (sum, e) => sum + (e.kind === 'weighted' && e.session.previous ? e.session.previous.volume : 0),
    0,
  );
  const comparable = exercises.filter((e) => e.kind === 'weighted' && e.session.previous);
  const comparableVolume = comparable.reduce((sum, e) => sum + e.session.volume, 0);
  return {
    workoutId,
    date: workoutDate,
    exercises,
    records,
    setCount: exercises.reduce((sum, e) => sum + e.session.setCount, 0),
    totalReps: exercises.reduce((sum, e) => sum + e.session.totalReps, 0),
    volume,
    volumeChangePercent:
      comparable.length && previousVolume > 0 ? Math.round(((comparableVolume - previousVolume) / previousVolume) * 100) : null,
    improved: exercises.filter((e) => {
      const p = e.session.previous;
      if (!p) return false;
      return e.kind === 'weighted' ? e.session.bestE1rm > p.bestE1rm || e.session.volume > p.volume : e.session.totalReps > p.totalReps;
    }).length,
  };
};
