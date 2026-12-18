import { analyzeExercise, groupSetRows, summarizeProgress, summarizeWorkout } from '../progress';

// Progress of one exercise. `excludeWorkoutId` leaves out a running workout,
// so its sets can be compared live against everything before it.
export const makeGetExerciseProgress = (workoutRepo) => ({
  execute: async ({ userId, exerciseId, excludeWorkoutId = null, now = new Date() }) => {
    const rows = await workoutRepo.listSetRows({ userId, exerciseId });
    const group = groupSetRows(rows.filter((r) => r.workoutId !== excludeWorkoutId))[0];
    return analyzeExercise(group ? group.sessions : [], { now });
  },
});

// Progress of every exercise of the user, keyed by exercise id, plus totals.
export const makeGetProgressOverview = (workoutRepo) => ({
  execute: async ({ userId, excludeWorkoutId = null, now = new Date() }) => {
    const rows = await workoutRepo.listSetRows({ userId });
    const summary = summarizeProgress(
      rows.filter((r) => r.workoutId !== excludeWorkoutId),
      { now },
    );
    const byExercise = {};
    summary.exercises.forEach((e) => {
      byExercise[e.exerciseId] = e.analysis;
    });
    return { ...summary, byExercise };
  },
});

export const makeGetWorkoutSummary = (workoutRepo) => ({
  execute: async ({ userId, workoutId, now = new Date() }) => {
    const rows = await workoutRepo.listSetRows({ userId });
    return summarizeWorkout(rows, workoutId, { now });
  },
});

export const makeFinishWorkout = (workoutRepo) => ({
  execute: async (params) => workoutRepo.finish(params),
});
