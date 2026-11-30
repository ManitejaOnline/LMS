export type EvaluatedLearnerCourse = {
  id: string;
  courseId: string;
  title: string;
  code: string;
  description?: string | null;
  isRequired: boolean;
  sortOrder: number;
  assignmentId: string | null;
  status: string;
  progressPercent: number;
  completed: boolean;
  lessons?: Array<{
    id: string;
    title: string;
    type: string;
    durationSeconds: number | null;
    sortOrder: number;
  }>;
  lessonCount?: number;
  videoCount?: number;
};

export type EvaluatedLearnerLevel = {
  id: string;
  title: string;
  description: string | null;
  sortOrder: number;
  number: number;
  isFinal: boolean;
  locked: boolean;
  available: boolean;
  completed: boolean;
  requiredCount: number;
  completedRequiredCount: number;
  courseCount?: number;
  completedCourseCount?: number;
  courses: EvaluatedLearnerCourse[];
  finalAssessment: {
    id: string;
    title: string | null;
    passingScore: number;
    maxAttempts: number;
    questionCount: number;
    passed: boolean;
    available: boolean;
    locked: boolean;
  } | null;
};

export type EvaluatedProgramView = {
  enrollmentId: string;
  programId: string;
  programName: string;
  programDescription: string | null;
  status: string;
  levels: EvaluatedLearnerLevel[];
  totalCourses: number;
  completedCourses: number;
  progressPercent: number;
  certificate: unknown;
  programCompleted: boolean;
};

export function levelStatus(
  level: Pick<EvaluatedLearnerLevel, 'locked' | 'completed' | 'available'>,
): 'LOCKED' | 'COMPLETED' | 'CURRENT' | 'AVAILABLE' {
  if (level.locked) return 'LOCKED';
  if (level.completed) return 'COMPLETED';
  if (level.available) return 'CURRENT';
  return 'AVAILABLE';
}

function countVideos(view: EvaluatedProgramView): number {
  return view.levels.reduce(
    (sum, level) =>
      sum +
      level.courses.reduce(
        (inner, course) =>
          inner +
          (course.videoCount ??
            course.lessons?.filter((lesson) => lesson.type === 'VIDEO').length ??
            0),
        0,
      ),
    0,
  );
}

function countLessons(view: EvaluatedProgramView): number {
  return view.levels.reduce(
    (sum, level) =>
      sum +
      level.courses.reduce(
        (inner, course) => inner + (course.lessonCount ?? course.lessons?.length ?? 0),
        0,
      ),
    0,
  );
}

export function toProgramSummary(view: EvaluatedProgramView) {
  return {
    enrollmentId: view.enrollmentId,
    programId: view.programId,
    programName: view.programName,
    programDescription: view.programDescription,
    status: view.status,
    totalCourses: view.totalCourses,
    completedCourses: view.completedCourses,
    progressPercent: view.progressPercent,
    totalVideos: countVideos(view),
    totalLessons: countLessons(view),
    certificate: view.certificate,
    programCompleted: view.programCompleted,
    courseIds: [
      ...new Set(view.levels.flatMap((level) => level.courses.map((course) => course.courseId))),
    ],
    levels: view.levels.map((level) => {
      const courseCount = level.courseCount ?? level.courses.length;
      const completedCourseCount =
        level.completedCourseCount ?? level.courses.filter((course) => course.completed).length;
      const lessonCount = level.courses.reduce(
        (sum, course) => sum + (course.lessonCount ?? course.lessons?.length ?? 0),
        0,
      );
      const videoCount = level.courses.reduce(
        (sum, course) =>
          sum +
          (course.videoCount ??
            course.lessons?.filter((lesson) => lesson.type === 'VIDEO').length ??
            0),
        0,
      );
      return {
        id: level.id,
        title: level.title,
        description: level.description,
        sortOrder: level.sortOrder,
        number: level.number,
        isFinal: level.isFinal,
        locked: level.locked,
        available: level.available,
        completed: level.completed,
        status: levelStatus(level),
        requiredCount: level.requiredCount,
        completedRequiredCount: level.completedRequiredCount,
        courseCount,
        completedCourseCount,
        lessonCount,
        videoCount,
        progress: {
          completedCourses: completedCourseCount,
          totalCourses: courseCount,
          completedRequired: level.completedRequiredCount,
          requiredCount: level.requiredCount,
        },
        finalAssessment: level.finalAssessment,
      };
    }),
  };
}

export type LessonProgressSnapshot = {
  lessonId: string;
  status: string;
  watchPercentage: number | null;
  resumePositionSec: number | null;
};

export function toProgramWorkspace(
  view: EvaluatedProgramView,
  progressByLesson: Map<string, LessonProgressSnapshot> = new Map(),
) {
  const summary = toProgramSummary(view);
  const levels = view.levels.map((level) => {
    const detail = toLearnerLevelDetail(view, level.id)!;
    const lessons = detail.courses.flatMap((course) =>
      (course.lessons ?? []).map((lesson) => {
        const progress = progressByLesson.get(lesson.id);
        return {
          ...lesson,
          courseId: course.id,
          courseTitle: course.title,
          assignmentId: course.assignmentId,
          levelId: level.id,
          locked: detail.level.locked || !course.assignmentId,
          status: progress?.status ?? 'NOT_STARTED',
          watchPercentage: progress?.watchPercentage ?? null,
          resumePositionSec: progress?.resumePositionSec ?? null,
        };
      }),
    );
    const completedLessonCount = lessons.filter((lesson) => lesson.status === 'COMPLETED').length;
    return {
      ...detail.level,
      unlockHint: detail.unlockHint,
      lessonCount: lessons.length,
      videoCount: lessons.filter((lesson) => lesson.type === 'VIDEO').length,
      completedLessonCount,
      courses: detail.courses,
      lessons,
    };
  });

  const flatPlayable = levels.flatMap((level) =>
    level.lessons.filter((lesson) => !lesson.locked && lesson.assignmentId),
  );
  const resumeLesson =
    flatPlayable.find((lesson) => lesson.status !== 'COMPLETED') ?? flatPlayable[0] ?? null;

  return {
    ...summary,
    levels,
    resume: resumeLesson
      ? {
          levelId: resumeLesson.levelId,
          courseId: resumeLesson.courseId,
          assignmentId: resumeLesson.assignmentId!,
          lessonId: resumeLesson.id,
        }
      : null,
  };
}

export function toLearnerLevelDetail(view: EvaluatedProgramView, levelId: string) {
  const index = view.levels.findIndex((level) => level.id === levelId);
  if (index < 0) return null;
  const level = view.levels[index];
  const previous = index > 0 ? view.levels[index - 1] : null;
  const locked = level.locked;
  const courseCount = level.courseCount ?? level.courses.length;
  const completedCourseCount =
    level.completedCourseCount ?? level.courses.filter((course) => course.completed).length;
  return {
    programId: view.programId,
    programName: view.programName,
    unlockHint: locked
      ? previous
        ? `Complete Level ${previous.number} to unlock Level ${level.number}.`
        : 'This level is locked.'
      : null,
    level: {
      id: level.id,
      title: level.title,
      description: level.description,
      sortOrder: level.sortOrder,
      number: level.number,
      isFinal: level.isFinal,
      locked,
      available: level.available,
      completed: level.completed,
      status: levelStatus(level),
      progress: {
        completedCourses: completedCourseCount,
        totalCourses: courseCount,
        completedRequired: level.completedRequiredCount,
        requiredCount: level.requiredCount,
      },
      finalAssessment: level.finalAssessment,
    },
    courses: level.courses.map((course) => ({
      id: course.courseId,
      levelCourseId: course.id,
      title: course.title,
      description: course.description ?? null,
      code: course.code,
      status: course.status,
      progress: course.progressPercent,
      isLocked: locked,
      isRequired: course.isRequired,
      assignmentId: locked ? null : course.assignmentId,
      completed: course.completed,
      sortOrder: course.sortOrder,
      lessons: course.lessons ?? [],
      lessonCount: course.lessonCount ?? course.lessons?.length ?? 0,
      videoCount: course.videoCount ?? 0,
    })),
  };
}
