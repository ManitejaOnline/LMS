import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../models/api-response.model';
import type {
  LearnerLevelDetail,
  ProgramCertificate,
  ProgramDetail,
  ProgramListItem,
  ProgramProgressView,
  ProgramWorkspaceView,
  WorkspaceLevelItem,
  WorkspaceLessonItem,
} from '../models/program.models';

@Injectable({ providedIn: 'root' })
export class ProgramsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  list(): Observable<ProgramListItem[]> {
    return this.http
      .get<ApiSuccessResponse<ProgramListItem[]>>(`${this.baseUrl}/programs`)
      .pipe(map((r) => r.data));
  }

  get(id: string): Observable<ProgramDetail> {
    return this.http
      .get<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/programs/${id}`)
      .pipe(map((r) => r.data));
  }

  create(body: { name: string; description?: string }): Observable<ProgramDetail> {
    return this.http
      .post<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/programs`, body)
      .pipe(map((r) => r.data));
  }

  update(id: string, body: { name?: string; description?: string | null }): Observable<ProgramDetail> {
    return this.http
      .patch<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/programs/${id}`, body)
      .pipe(map((r) => r.data));
  }

  updateStatus(id: string, status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'): Observable<ProgramDetail> {
    return this.http
      .patch<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/programs/${id}/status`, { status })
      .pipe(map((r) => r.data));
  }

  remove(id: string) {
    return this.http
      .delete<ApiSuccessResponse<{ id: string; deleted: boolean }>>(`${this.baseUrl}/programs/${id}`)
      .pipe(map((r) => r.data));
  }

  createLevel(programId: string, body: { title: string; description?: string; isFinal?: boolean }) {
    return this.http
      .post<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/programs/${programId}/levels`, body)
      .pipe(map((r) => r.data));
  }

  updateLevel(levelId: string, body: { title?: string; description?: string | null; isFinal?: boolean }) {
    return this.http
      .patch<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/levels/${levelId}`, body)
      .pipe(map((r) => r.data));
  }

  deleteLevel(levelId: string) {
    return this.http
      .delete<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/levels/${levelId}`)
      .pipe(map((r) => r.data));
  }

  reorderLevels(programId: string, items: { id: string }[]) {
    return this.http
      .post<ApiSuccessResponse<ProgramDetail>>(
        `${this.baseUrl}/programs/${programId}/levels/reorder`,
        { items },
      )
      .pipe(map((r) => r.data));
  }

  addCourses(levelId: string, courseIds: string[]) {
    return this.http
      .post<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/levels/${levelId}/courses`, {
        courseIds,
      })
      .pipe(map((r) => r.data));
  }

  updateLevelCourse(levelCourseId: string, isRequired: boolean) {
    return this.http
      .patch<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/level-courses/${levelCourseId}`, {
        isRequired,
      })
      .pipe(map((r) => r.data));
  }

  removeLevelCourse(levelCourseId: string) {
    return this.http
      .delete<ApiSuccessResponse<ProgramDetail>>(`${this.baseUrl}/level-courses/${levelCourseId}`)
      .pipe(map((r) => r.data));
  }

  reorderLevelCourses(levelId: string, items: { id: string }[]) {
    return this.http
      .post<ApiSuccessResponse<ProgramDetail>>(
        `${this.baseUrl}/levels/${levelId}/courses/reorder`,
        { items },
      )
      .pipe(map((r) => r.data));
  }

  assign(
    programId: string,
    body: {
      scope: 'ALL_EMPLOYEES' | 'DEPARTMENT' | 'ROLE' | 'EMPLOYEES';
      departmentIds?: string[];
      roles?: string[];
      userIds?: string[];
      sendNotification?: boolean;
    },
  ) {
    return this.http
      .post<ApiSuccessResponse<{ created: number; assigned: number }>>(
        `${this.baseUrl}/programs/${programId}/assignments`,
        body,
      )
      .pipe(map((r) => r.data));
  }

  myPrograms(): Observable<ProgramProgressView[]> {
    return this.http
      .get<ApiSuccessResponse<ProgramProgressView[]>>(`${this.baseUrl}/learner/programs`)
      .pipe(map((r) => r.data));
  }

  myProgram(programId: string): Observable<ProgramProgressView> {
    return this.http
      .get<ApiSuccessResponse<ProgramProgressView>>(`${this.baseUrl}/learner/programs/${programId}`)
      .pipe(map((r) => r.data));
  }

  myWorkspace(programId: string): Observable<ProgramWorkspaceView> {
    return this.http
      .get<ApiSuccessResponse<ProgramWorkspaceView>>(
        `${this.baseUrl}/learner/programs/${programId}/workspace`,
      )
      .pipe(
        map((r) => r.data),
        catchError((err: HttpErrorResponse) => {
          // Prod API may lag web deploy; compose workspace from existing endpoints.
          if (err.status !== 404) return throwError(() => err);
          return this.myWorkspaceFallback(programId);
        }),
      );
  }

  myLevel(programId: string, levelId: string): Observable<LearnerLevelDetail> {
    return this.http
      .get<ApiSuccessResponse<LearnerLevelDetail>>(
        `${this.baseUrl}/learner/programs/${programId}/levels/${levelId}`,
      )
      .pipe(map((r) => r.data));
  }

  private myWorkspaceFallback(programId: string): Observable<ProgramWorkspaceView> {
    return this.myProgram(programId).pipe(
      switchMap((program) => {
        if (!program.levels.length) {
          return of(this.toWorkspaceFromLevels(program, []));
        }
        return forkJoin(
          program.levels.map((level) =>
            this.myLevel(programId, level.id).pipe(catchError(() => of(null))),
          ),
        ).pipe(map((details) => this.toWorkspaceFromLevels(program, details.filter(Boolean) as LearnerLevelDetail[])));
      }),
    );
  }

  private toWorkspaceFromLevels(
    program: ProgramProgressView,
    details: LearnerLevelDetail[],
  ): ProgramWorkspaceView {
    const byId = new Map(details.map((d) => [d.level.id, d]));
    const levels: WorkspaceLevelItem[] = program.levels.map((summary) => {
      const detail = byId.get(summary.id);
      const lessons: WorkspaceLessonItem[] = (detail?.courses ?? []).flatMap((course) =>
        (course.lessons ?? []).map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          type: lesson.type,
          durationSeconds: lesson.durationSeconds,
          sortOrder: lesson.sortOrder,
          courseId: course.id,
          courseTitle: course.title,
          assignmentId: course.assignmentId,
          levelId: summary.id,
          locked: !!detail?.level.locked || !course.assignmentId,
          status: course.completed ? 'COMPLETED' : 'NOT_STARTED',
          watchPercentage: course.completed ? 100 : null,
          resumePositionSec: null,
        })),
      );
      return {
        id: summary.id,
        title: summary.title,
        description: summary.description,
        sortOrder: summary.sortOrder,
        number: summary.number,
        isFinal: summary.isFinal,
        locked: summary.locked,
        available: summary.available,
        completed: summary.completed,
        status: summary.status,
        unlockHint: detail?.unlockHint ?? null,
        lessonCount: lessons.length,
        videoCount: lessons.filter((l) => l.type === 'VIDEO').length,
        completedLessonCount: lessons.filter((l) => l.status === 'COMPLETED').length,
        lessons,
        finalAssessment: summary.finalAssessment,
      };
    });

    const flat = levels.flatMap((level) =>
      level.lessons.filter((lesson) => !lesson.locked && !!lesson.assignmentId),
    );
    const resumeLesson =
      flat.find((lesson) => lesson.status !== 'COMPLETED') ?? flat[0] ?? null;

    return {
      ...program,
      totalVideos:
        program.totalVideos ??
        levels.reduce((sum, level) => sum + level.videoCount, 0),
      totalLessons:
        program.totalLessons ??
        levels.reduce((sum, level) => sum + level.lessonCount, 0),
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

  certificate(programId: string): Observable<ProgramCertificate> {
    return this.http
      .get<ApiSuccessResponse<ProgramCertificate>>(
        `${this.baseUrl}/learner/programs/${programId}/certificate`,
      )
      .pipe(map((r) => r.data));
  }

  certificateHtml(programId: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/learner/programs/${programId}/certificate.html`, {
      responseType: 'blob',
    });
  }
}
