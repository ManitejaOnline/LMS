import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { InputText } from 'primeng/inputtext';
import { LearningApiService } from '../../core/http/learning-api.service';
import { ProgramsApiService } from '../../core/http/programs-api.service';
import { LearningTrackerService } from '../../core/learning/learning-tracker.service';
import { ContentProtectionService } from '../../core/content-protection/content-protection.service';
import { ProtectedMediaService } from '../../core/content-protection/protected-media.service';
import { VideoPlayerComponent } from '../../shared/components/video-player/video-player.component';
import { PdfViewerComponent } from '../../shared/components/pdf-viewer/pdf-viewer.component';
import { LoadingStateComponent } from '../../shared/components/loading-state/loading-state.component';
import { ContentProtectionLayerComponent } from '../../shared/components/content-protection-layer/content-protection-layer.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import type {
  LessonProgressDto,
  PlayerLessonDto,
  PlayerPayload,
} from '../../core/models/domain.models';
import type {
  ProgramWorkspaceView,
  WorkspaceLessonItem,
  WorkspaceLevelItem,
} from '../../core/models/program.models';
import { isLessonSequentiallyLocked } from '../../shared/utils/sequential-lessons.util';
import { videoResumeSeconds } from '../../shared/utils/video-resume.util';
import { levelDisplayTitle } from '../../shared/utils/program-progress.util';

type ContentTab = 'about' | 'resources' | 'notes';

@Component({
  selector: 'app-learning-workspace-page',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    Button,
    Message,
    InputText,
    VideoPlayerComponent,
    PdfViewerComponent,
    LoadingStateComponent,
    ContentProtectionLayerComponent,
    StatusBadgeComponent,
  ],
  template: `
    @if (bootLoading()) {
      <app-loading-state message="Opening learning workspace…" />
    } @else if (workspace(); as ws) {
      <div class="workspace" [class.nav-open]="navOpen()">
        <a routerLink="/app/learning" class="back">← My Learning</a>

        <section class="course-banner">
          <div class="banner-main">
            <div class="banner-icon" aria-hidden="true"><i class="pi pi-sitemap"></i></div>
            <div>
              <div class="banner-title-row">
                <h1>{{ ws.programName }}</h1>
                <app-status-badge [status]="ws.status" />
              </div>
              <p class="muted">
                {{ ws.levels.length }} levels
                · {{ ws.totalVideos ?? 0 }} videos
                · {{ ws.progressPercent }}% complete
              </p>
              @if (ws.programDescription) {
                <p class="desc">{{ ws.programDescription }}</p>
              }
            </div>
          </div>
          <div class="banner-progress">
            <span>{{ ws.completedCourses }} / {{ ws.totalCourses }} courses</span>
            <div class="bar"><span [style.width.%]="ws.progressPercent"></span></div>
          </div>
        </section>

        @if (error()) {
          <p-message severity="error" [text]="error()!" styleClass="w-full mb-2" />
        }

        <div class="layout">
          <main class="main">
            @if (playerLoading()) {
              <div class="player-pane loading-pane">
                <app-loading-state message="Loading lesson…" />
              </div>
            } @else if (activeTreeLesson(); as treeLesson) {
              <div class="player-pane">
                <div class="player-head">
                  <div>
                    <p class="crumb">
                      {{ activeLevelTitle() }}
                      @if (treeLesson.courseTitle) {
                        <span> › {{ treeLesson.courseTitle }}</span>
                      }
                    </p>
                    <h2>{{ treeLesson.title }}</h2>
                    <p class="muted">
                      Video {{ activeIndex() + 1 }} of {{ flatPlayable().length }}
                      @if (durationLabel(treeLesson); as dur) {
                        · {{ dur }}
                      }
                    </p>
                  </div>
                  <div class="nav-btns">
                    <p-button
                      label="Previous"
                      [outlined]="true"
                      size="small"
                      [disabled]="!canPrev()"
                      (onClick)="goPrev()"
                    />
                    <p-button
                      label="Next"
                      size="small"
                      [disabled]="!canNext()"
                      (onClick)="goNext()"
                    />
                  </div>
                </div>

                <div class="viewer">
                  <app-content-protection-layer [lessonId]="treeLesson.id">
                    @if (activePlayerLesson(); as lesson) {
                      @if (lesson.type === 'VIDEO' && mediaUrl(lesson)) {
                        <app-video-player
                          [src]="mediaUrl(lesson)!"
                          [startAt]="videoStartAt()"
                          [learningPageLabel]="lesson.title"
                          [learningTimerLabel]="videoWatchLabel()"
                          [learningPaused]="false"
                          [learningComplete]="
                            (currentProgress()?.watchPercentage ?? 0) >=
                            (payload()?.videoCompletionPercent ?? 90)
                          "
                          (play)="onVideoPlay($event)"
                          (pause)="onVideoPause($event)"
                          (seek)="onVideoSeek($event)"
                          (speed)="onVideoSpeed($event)"
                          (progress)="onVideoProgress($event)"
                        />
                      } @else if (lesson.type === 'PDF' && mediaUrl(lesson)) {
                        <app-pdf-viewer
                          chrome="minimal"
                          [src]="mediaUrl(lesson)!"
                          [forwardLocked]="false"
                          [lockTooltip]="''"
                          [learningPageLabel]="lesson.title"
                          [learningTimerLabel]="''"
                          [learningPaused]="false"
                          [learningComplete]="true"
                        />
                      } @else {
                        <div class="placeholder">
                          <h3>Content unavailable</h3>
                          <p>This lesson is not ready yet. Contact your administrator.</p>
                        </div>
                      }
                    } @else {
                      <div class="placeholder">
                        <h3>Select a video</h3>
                        <p>Choose a lesson from All Levels &amp; Videos.</p>
                      </div>
                    }
                  </app-content-protection-layer>
                </div>

                <div class="tabs">
                  <button type="button" [class.active]="tab() === 'about'" (click)="tab.set('about')">
                    About
                  </button>
                  <button
                    type="button"
                    [class.active]="tab() === 'resources'"
                    (click)="tab.set('resources')"
                  >
                    Resources
                  </button>
                  <button type="button" [class.active]="tab() === 'notes'" (click)="tab.set('notes')">
                    Notes
                  </button>
                </div>
                <div class="tab-body">
                  @if (tab() === 'about') {
                    <p>
                      {{
                        activeLevel()?.description ||
                          ws.programDescription ||
                          'Complete this lesson to continue your learning path.'
                      }}
                    </p>
                    <div class="meta-chips">
                      @if (durationLabel(treeLesson); as dur) {
                        <span>{{ dur }}</span>
                      }
                      <span>{{ activeLevelTitle() }}</span>
                      <span>{{ treeLesson.title }}</span>
                    </div>
                  } @else if (tab() === 'resources') {
                    <p class="muted">No resources attached to this lesson.</p>
                  } @else {
                    <p class="muted">Notes are coming soon.</p>
                  }
                </div>
              </div>
            } @else {
              <div class="player-pane placeholder-pane">
                <h3>No playable lessons yet</h3>
                <p class="muted">Ask your admin to add videos to this course.</p>
              </div>
            }
          </main>

          <aside class="nav-panel" aria-label="All levels and videos">
            <div class="nav-head">
              <h3>All Levels &amp; Videos</h3>
              <button
                type="button"
                class="nav-close"
                aria-label="Close navigation"
                (click)="navOpen.set(false)"
              >
                <i class="pi pi-times"></i>
              </button>
            </div>

            <div class="search">
              <i class="pi pi-search" aria-hidden="true"></i>
              <input
                pInputText
                type="search"
                placeholder="Search levels or videos…"
                [ngModel]="search()"
                (ngModelChange)="onSearch($event)"
                aria-label="Search levels or videos"
              />
            </div>

            <div class="tree" role="tree">
              @for (level of filteredLevels(); track level.id) {
                <div class="level-block" role="treeitem" [attr.aria-expanded]="isExpanded(level.id)">
                  <button
                    type="button"
                    class="level-row"
                    [class.locked]="level.locked"
                    (click)="toggleLevel(level.id)"
                  >
                    <i
                      class="pi"
                      [class.pi-chevron-down]="isExpanded(level.id)"
                      [class.pi-chevron-right]="!isExpanded(level.id)"
                      aria-hidden="true"
                    ></i>
                    <span class="level-title">{{ levelDisplayTitle(level) }}</span>
                    <span class="level-count">
                      {{ level.completedLessonCount }}/{{ level.lessonCount }}
                    </span>
                  </button>

                  @if (isExpanded(level.id)) {
                    <div class="lesson-list">
                      @for (lesson of level.lessons; track lesson.id) {
                        <button
                          type="button"
                          class="lesson-row"
                          [class.active]="lesson.id === activeLessonId()"
                          [class.done]="lesson.status === 'COMPLETED'"
                          [class.locked]="lesson.locked"
                          [disabled]="lesson.locked"
                          (click)="selectLesson(lesson)"
                        >
                          <span class="lesson-icon" aria-hidden="true">
                            @if (lesson.status === 'COMPLETED') {
                              <i class="pi pi-check-circle"></i>
                            } @else if (lesson.locked) {
                              <i class="pi pi-lock"></i>
                            } @else if (lesson.id === activeLessonId()) {
                              <i class="pi pi-play"></i>
                            } @else {
                              <i class="pi pi-circle"></i>
                            }
                          </span>
                          <span class="lesson-title">{{ lesson.title }}</span>
                          @if (durationLabel(lesson); as dur) {
                            <span class="lesson-dur">{{ dur }}</span>
                          }
                        </button>
                      } @empty {
                        <p class="empty-level muted">No lessons in this level.</p>
                      }
                    </div>
                  }
                </div>
              } @empty {
                <p class="muted empty-search">No levels or videos match your search.</p>
              }
            </div>

            <footer class="nav-foot">
              <i class="pi pi-video" aria-hidden="true"></i>
              {{ ws.levels.length }} levels · {{ ws.totalVideos ?? 0 }} videos
            </footer>
          </aside>
        </div>

        <button type="button" class="nav-fab" (click)="navOpen.set(true)">
          <i class="pi pi-list" aria-hidden="true"></i>
          Levels
        </button>
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: calc(100vh - 120px);
      }
      .back {
        display: inline-flex;
        align-items: center;
        min-height: 40px;
        margin-bottom: 10px;
        color: var(--ctp-primary);
        text-decoration: none;
        font-weight: 600;
        font-size: 13px;
      }
      .course-banner {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        padding: 16px 18px;
        margin-bottom: 14px;
        border: 1px solid var(--ctp-border);
        border-radius: 14px;
        background: #fff;
      }
      .banner-main {
        display: flex;
        gap: 14px;
        min-width: 0;
      }
      .banner-icon {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        display: grid;
        place-items: center;
        background: var(--ctp-primary-soft);
        color: var(--ctp-primary);
        flex-shrink: 0;
      }
      .banner-title-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      h1 {
        margin: 0;
        font-size: 20px;
        font-weight: 700;
      }
      .muted {
        margin: 4px 0 0;
        color: var(--ctp-muted);
        font-size: 13px;
      }
      .desc {
        margin: 6px 0 0;
        font-size: 13px;
        color: #475569;
        max-width: 52rem;
      }
      .banner-progress {
        min-width: 180px;
        text-align: right;
        font-size: 12px;
        font-weight: 600;
        color: var(--ctp-muted);
      }
      .bar {
        margin-top: 8px;
        height: 6px;
        border-radius: 999px;
        background: #e8edf3;
        overflow: hidden;
      }
      .bar span {
        display: block;
        height: 100%;
        background: var(--ctp-primary);
      }
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 340px;
        gap: 14px;
        align-items: start;
      }
      .main,
      .nav-panel,
      .player-pane {
        min-width: 0;
      }
      .player-pane {
        border: 1px solid var(--ctp-border);
        border-radius: 14px;
        background: #fff;
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .loading-pane,
      .placeholder-pane {
        min-height: 420px;
        display: grid;
        place-items: center;
        text-align: center;
      }
      .player-head {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: flex-start;
      }
      .crumb {
        margin: 0;
        font-size: 12px;
        color: var(--ctp-muted);
        font-weight: 600;
      }
      h2 {
        margin: 4px 0 0;
        font-size: 18px;
      }
      .nav-btns {
        display: flex;
        gap: 8px;
        flex-shrink: 0;
      }
      .viewer {
        min-height: 360px;
        height: min(56vh, 560px);
        border-radius: 12px;
        overflow: hidden;
        background: #0b181d;
      }
      .placeholder {
        height: 100%;
        display: grid;
        place-content: center;
        gap: 6px;
        color: #e2e8f0;
        text-align: center;
        padding: 24px;
      }
      .tabs {
        display: flex;
        gap: 4px;
        border-bottom: 1px solid var(--ctp-border);
      }
      .tabs button {
        border: 0;
        background: transparent;
        padding: 10px 12px;
        font-weight: 600;
        font-size: 13px;
        color: var(--ctp-muted);
        cursor: pointer;
        border-bottom: 2px solid transparent;
      }
      .tabs button.active {
        color: var(--ctp-primary);
        border-bottom-color: var(--ctp-primary);
      }
      .tab-body {
        font-size: 14px;
        line-height: 1.5;
        color: #334155;
      }
      .meta-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 12px;
      }
      .meta-chips span {
        font-size: 12px;
        font-weight: 600;
        color: #475569;
        background: #f1f5f9;
        border-radius: 999px;
        padding: 6px 10px;
      }
      .nav-panel {
        border: 1px solid var(--ctp-border);
        border-radius: 14px;
        background: #fff;
        display: flex;
        flex-direction: column;
        max-height: calc(100vh - 220px);
        position: sticky;
        top: 12px;
      }
      .nav-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 14px 14px 8px;
      }
      .nav-head h3 {
        margin: 0;
        font-size: 14px;
        font-weight: 700;
      }
      .nav-close {
        display: none;
        border: 0;
        background: transparent;
        cursor: pointer;
      }
      .search {
        position: relative;
        margin: 0 14px 10px;
      }
      .search i {
        position: absolute;
        left: 10px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--ctp-muted);
        font-size: 12px;
      }
      .search input {
        width: 100%;
        padding-left: 30px;
        box-sizing: border-box;
      }
      .tree {
        overflow: auto;
        padding: 0 8px 8px;
        flex: 1;
        min-height: 0;
      }
      .level-row {
        width: 100%;
        display: grid;
        grid-template-columns: 16px 1fr auto;
        gap: 8px;
        align-items: center;
        border: 0;
        background: transparent;
        padding: 10px 8px;
        border-radius: 8px;
        cursor: pointer;
        text-align: left;
        font: inherit;
      }
      .level-row:hover {
        background: #f8fafc;
      }
      .level-row.locked {
        opacity: 0.7;
      }
      .level-title {
        font-size: 13px;
        font-weight: 700;
      }
      .level-count {
        font-size: 11px;
        font-weight: 700;
        color: var(--ctp-muted);
      }
      .lesson-list {
        display: grid;
        gap: 2px;
        padding: 0 0 8px 8px;
      }
      .lesson-row {
        width: 100%;
        display: grid;
        grid-template-columns: 18px 1fr auto;
        gap: 8px;
        align-items: center;
        border: 0;
        background: transparent;
        padding: 8px 10px;
        border-radius: 8px;
        cursor: pointer;
        text-align: left;
        font: inherit;
        color: inherit;
      }
      .lesson-row:hover:not(:disabled) {
        background: #f1f5f9;
      }
      .lesson-row.active {
        background: color-mix(in srgb, var(--ctp-primary) 12%, #fff);
        color: var(--ctp-primary);
      }
      .lesson-row.done .lesson-icon {
        color: #157347;
      }
      .lesson-row.locked {
        opacity: 0.55;
        cursor: not-allowed;
      }
      .lesson-title {
        font-size: 13px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .lesson-dur {
        font-size: 11px;
        color: var(--ctp-muted);
        white-space: nowrap;
      }
      .empty-level,
      .empty-search {
        padding: 8px 12px;
      }
      .nav-foot {
        border-top: 1px solid var(--ctp-border);
        padding: 10px 14px;
        font-size: 12px;
        font-weight: 600;
        color: var(--ctp-muted);
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .nav-fab {
        display: none;
      }
      @media (max-width: 1100px) {
        .layout {
          grid-template-columns: 1fr;
        }
        .nav-panel {
          position: fixed;
          top: 0;
          right: 0;
          bottom: 0;
          width: min(360px, 92vw);
          max-height: none;
          z-index: 40;
          border-radius: 0;
          transform: translateX(105%);
          transition: transform 180ms ease;
        }
        .workspace.nav-open .nav-panel {
          transform: translateX(0);
          box-shadow: -12px 0 32px rgba(15, 23, 42, 0.18);
        }
        .nav-close {
          display: inline-grid;
          place-items: center;
          width: 36px;
          height: 36px;
        }
        .nav-fab {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          position: fixed;
          right: 16px;
          bottom: 20px;
          z-index: 30;
          border: 0;
          border-radius: 999px;
          background: var(--ctp-primary);
          color: #fff;
          font-weight: 700;
          padding: 12px 16px;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.2);
          cursor: pointer;
        }
        .course-banner {
          flex-direction: column;
        }
        .banner-progress {
          text-align: left;
          min-width: 0;
        }
        .player-head {
          flex-direction: column;
        }
      }
    `,
  ],
})
export class LearningWorkspacePageComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly programsApi = inject(ProgramsApiService);
  private readonly learningApi = inject(LearningApiService);
  private readonly tracker = inject(LearningTrackerService);
  readonly protection = inject(ContentProtectionService);
  private readonly protectedMedia = inject(ProtectedMediaService);

  readonly bootLoading = signal(true);
  readonly playerLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly workspace = signal<ProgramWorkspaceView | null>(null);
  readonly payload = signal<PlayerPayload | null>(null);
  readonly progressMap = signal<Record<string, LessonProgressDto>>({});
  readonly activeLessonId = signal<string | null>(null);
  readonly activeAssignmentId = signal<string | null>(null);
  readonly expanded = signal<Record<string, boolean>>({});
  readonly search = signal('');
  readonly tab = signal<ContentTab>('about');
  readonly navOpen = signal(false);
  readonly videoStartAt = signal(0);

  private completingLesson = false;

  levelDisplayTitle = levelDisplayTitle;

  readonly flatPlayable = computed(() => {
    const ws = this.workspace();
    if (!ws) return [] as WorkspaceLessonItem[];
    return ws.levels.flatMap((level) =>
      level.lessons.filter((lesson) => !lesson.locked && !!lesson.assignmentId),
    );
  });

  readonly activeTreeLesson = computed(() => {
    const id = this.activeLessonId();
    return this.flatPlayable().find((lesson) => lesson.id === id) ?? null;
  });

  readonly activePlayerLesson = computed(() => {
    const id = this.activeLessonId();
    return this.payload()?.lessons.find((lesson) => lesson.id === id) ?? null;
  });

  readonly activeIndex = computed(() => {
    const id = this.activeLessonId();
    return this.flatPlayable().findIndex((lesson) => lesson.id === id);
  });

  readonly activeLevel = computed(() => {
    const lesson = this.activeTreeLesson();
    const ws = this.workspace();
    if (!lesson || !ws) return null;
    return ws.levels.find((level) => level.id === lesson.levelId) ?? null;
  });

  readonly filteredLevels = computed(() => {
    const ws = this.workspace();
    if (!ws) return [] as WorkspaceLevelItem[];
    const q = this.search().trim().toLowerCase();
    if (!q) return ws.levels;
    return ws.levels
      .map((level) => {
        const levelHit =
          level.title.toLowerCase().includes(q) ||
          `level ${level.number}`.includes(q) ||
          String(level.number) === q;
        const lessons = level.lessons.filter(
          (lesson) => levelHit || lesson.title.toLowerCase().includes(q),
        );
        if (!levelHit && !lessons.length) return null;
        return { ...level, lessons: levelHit ? level.lessons : lessons };
      })
      .filter((level): level is WorkspaceLevelItem => !!level);
  });

  readonly currentProgress = computed(() => {
    const id = this.activeLessonId();
    return id ? this.progressMap()[id] ?? null : null;
  });

  constructor() {
    effect(() => {
      if (!this.canMarkComplete()) return;
      queueMicrotask(() => this.completeLesson());
    });
  }

  ngOnInit(): void {
    const programId = this.route.snapshot.paramMap.get('programId') ?? '';
    this.programsApi.myWorkspace(programId).subscribe({
      next: (ws) => {
        this.workspace.set(ws);
        const expand: Record<string, boolean> = {};
        const resumeLevelId = ws.resume?.levelId ?? ws.levels.find((l) => !l.locked)?.id;
        for (const level of ws.levels) {
          expand[level.id] = level.id === resumeLevelId || (!level.locked && !level.completed);
        }
        // Keep first current expanded; collapse distant completed levels by default.
        if (ws.levels.length > 8) {
          for (const level of ws.levels) {
            expand[level.id] = level.id === resumeLevelId;
          }
        }
        this.expanded.set(expand);
        this.bootLoading.set(false);

        const levelIdParam = this.route.snapshot.paramMap.get('levelId');
        if (levelIdParam) {
          this.expanded.update((map) => ({ ...map, [levelIdParam]: true }));
        }

        const requestedLesson = this.route.snapshot.queryParamMap.get('lessonId');
        const requestedAssignment = this.route.snapshot.queryParamMap.get('assignmentId');
        const allLessons = ws.levels.flatMap((l) => l.lessons);
        const fromQuery =
          requestedLesson &&
          allLessons.find(
            (lesson) =>
              lesson.id === requestedLesson &&
              (!requestedAssignment || lesson.assignmentId === requestedAssignment),
          );
        const fromLevel =
          levelIdParam &&
          allLessons.find(
            (lesson) =>
              lesson.levelId === levelIdParam && !lesson.locked && !!lesson.assignmentId,
          );
        const start =
          fromQuery && !fromQuery.locked && fromQuery.assignmentId
            ? fromQuery
            : fromLevel
              ? fromLevel
              : ws.resume
                ? allLessons.find((lesson) => lesson.id === ws.resume!.lessonId)
                : this.flatPlayable()[0];

        if (start?.assignmentId) {
          this.openLesson(start);
        }
      },
      error: (err) => {
        this.bootLoading.set(false);
        this.error.set(err?.error?.error?.message ?? 'Unable to open learning workspace');
      },
    });
  }

  ngOnDestroy(): void {
    this.tracker.flush();
  }

  @HostListener('document:visibilitychange')
  onVisibility(): void {
    // Tracker / protection already observe focus; keep hook for future pause rules.
    if (document.hidden) {
      this.tracker.flush();
    }
  }

  activeLevelTitle(): string {
    const level = this.activeLevel();
    return level ? levelDisplayTitle(level) : '';
  }

  isExpanded(levelId: string): boolean {
    return !!this.expanded()[levelId];
  }

  toggleLevel(levelId: string): void {
    this.expanded.update((map) => ({ ...map, [levelId]: !map[levelId] }));
  }

  onSearch(value: string): void {
    this.search.set(value);
    const q = value.trim().toLowerCase();
    if (!q) return;
    const expand: Record<string, boolean> = { ...this.expanded() };
    for (const level of this.filteredLevels()) {
      expand[level.id] = true;
    }
    this.expanded.set(expand);
  }

  durationLabel(lesson: Pick<WorkspaceLessonItem, 'durationSeconds'>): string | null {
    if (!lesson.durationSeconds || lesson.durationSeconds < 1) return null;
    const minutes = Math.max(1, Math.round(lesson.durationSeconds / 60));
    return `${minutes} min`;
  }

  selectLesson(lesson: WorkspaceLessonItem): void {
    if (lesson.locked || !lesson.assignmentId) return;
    this.navOpen.set(false);
    this.openLesson(lesson);
  }

  canPrev(): boolean {
    return this.activeIndex() > 0;
  }

  canNext(): boolean {
    const idx = this.activeIndex();
    return idx >= 0 && idx < this.flatPlayable().length - 1;
  }

  goPrev(): void {
    const idx = this.activeIndex();
    if (idx <= 0) return;
    this.openLesson(this.flatPlayable()[idx - 1]);
  }

  goNext(): void {
    const idx = this.activeIndex();
    const next = this.flatPlayable()[idx + 1];
    if (!next) return;
    this.openLesson(next);
  }

  mediaUrl(lesson: PlayerLessonDto): string | null {
    return this.protectedMedia.resolveMediaUrl(lesson.contentMedia);
  }

  videoWatchLabel(): string {
    const progress = this.currentProgress();
    if (progress?.status === 'COMPLETED' || (progress?.watchPercentage ?? 0) >= 100) {
      return 'Completed';
    }
    return `${Math.round(progress?.watchPercentage ?? 0)}% watched`;
  }

  onVideoPlay(event: { currentTime: number; playbackSpeed: number }): void {
    const lessonId = this.activeLessonId();
    if (!lessonId) return;
    this.tracker.track('VIDEO_PLAY', lessonId, event);
  }

  onVideoPause(event: {
    currentTime: number;
    watchPercentage: number;
    playbackSpeed: number;
  }): void {
    const lessonId = this.activeLessonId();
    if (!lessonId) return;
    this.tracker.track('VIDEO_PAUSE', lessonId, event);
  }

  onVideoSeek(event: { currentTime: number; watchPercentage: number }): void {
    const lessonId = this.activeLessonId();
    if (!lessonId) return;
    this.tracker.track('VIDEO_SEEK', lessonId, event);
  }

  onVideoSpeed(event: { playbackSpeed: number }): void {
    const lessonId = this.activeLessonId();
    if (!lessonId) return;
    this.tracker.track('VIDEO_SPEED', lessonId, event);
  }

  onVideoProgress(event: {
    currentTime: number;
    watchPercentage: number;
    playbackSpeed: number;
  }): void {
    const lessonId = this.activeLessonId();
    if (!lessonId) return;
    this.tracker.track('VIDEO_PROGRESS', lessonId, event);
    this.progressMap.update((map) => {
      const current = map[lessonId];
      if (!current) return map;
      return {
        ...map,
        [lessonId]: {
          ...current,
          watchPercentage: Math.max(current.watchPercentage ?? 0, event.watchPercentage),
          resumePositionSec: event.currentTime,
        },
      };
    });
    this.patchTreeLessonProgress(lessonId, {
      watchPercentage: event.watchPercentage,
      status: event.watchPercentage >= 100 ? 'COMPLETED' : 'IN_PROGRESS',
    });
    if (this.canMarkComplete()) this.completeLesson();
  }

  private openLesson(lesson: WorkspaceLessonItem): void {
    if (!lesson.assignmentId) return;
    this.error.set(null);
    this.tab.set('about');
    this.expanded.update((map) => ({ ...map, [lesson.levelId]: true }));

    const sameAssignment = this.activeAssignmentId() === lesson.assignmentId && this.payload();
    this.activeLessonId.set(lesson.id);

    if (sameAssignment) {
      if (this.isLessonLockedById(lesson.id)) {
        this.error.set('Complete the previous lesson before opening this one.');
        return;
      }
      this.captureVideoStartAt(lesson.id);
      this.tracker.track('LESSON_OPENED', lesson.id);
      return;
    }

    this.playerLoading.set(true);
    this.tracker.flush();
    this.tracker.bind(lesson.assignmentId);
    this.activeAssignmentId.set(lesson.assignmentId);
    this.learningApi.player(lesson.assignmentId).subscribe({
      next: (data) => {
        this.payload.set(data);
        this.syncProgress(data.progress);
        if (this.isLessonLockedById(lesson.id)) {
          const fallback = data.resumeLessonId || data.lessons.find((l) => !l.locked)?.id || null;
          this.activeLessonId.set(fallback);
          this.error.set('Complete the previous lesson before opening this one.');
        }
        this.captureVideoStartAt(this.activeLessonId()!);
        if (this.activeLessonId()) {
          this.tracker.track('LESSON_OPENED', this.activeLessonId()!);
        }
        this.playerLoading.set(false);
      },
      error: (err) => {
        this.playerLoading.set(false);
        this.error.set(err?.error?.error?.message ?? 'Unable to load lesson');
      },
    });
  }

  private canMarkComplete(): boolean {
    const lesson = this.activePlayerLesson();
    if (!lesson || lesson.type !== 'VIDEO') return false;
    if (this.lessonStatus(lesson.id) === 'COMPLETED') return false;
    const threshold = this.payload()?.videoCompletionPercent ?? 90;
    return (this.currentProgress()?.watchPercentage ?? 0) >= threshold;
  }

  private lessonStatus(lessonId: string): string {
    return this.progressMap()[lessonId]?.status ?? 'NOT_STARTED';
  }

  private completeLesson(): void {
    const assignmentId = this.activeAssignmentId();
    const lessonId = this.activeLessonId();
    if (!assignmentId || !lessonId || this.completingLesson) return;
    if (this.lessonStatus(lessonId) === 'COMPLETED') return;
    this.completingLesson = true;
    this.learningApi.completeLesson(assignmentId, lessonId).subscribe({
      next: (res) => {
        this.completingLesson = false;
        this.progressMap.update((map) => ({ ...map, [lessonId]: res.progress }));
        this.patchTreeLessonProgress(lessonId, {
          status: 'COMPLETED',
          watchPercentage: 100,
        });
        this.payload.update((p) =>
          p ? { ...p, assignment: { ...p.assignment, ...res.assignment } } : p,
        );
        this.refreshWorkspaceSoft();
      },
      error: () => {
        this.completingLesson = false;
      },
    });
  }

  private refreshWorkspaceSoft(): void {
    const programId = this.route.snapshot.paramMap.get('programId') ?? '';
    this.programsApi.myWorkspace(programId).subscribe({
      next: (ws) => {
        const expanded = this.expanded();
        this.workspace.set(ws);
        this.expanded.set(expanded);
      },
    });
  }

  private patchTreeLessonProgress(
    lessonId: string,
    patch: Partial<Pick<WorkspaceLessonItem, 'status' | 'watchPercentage'>>,
  ): void {
    this.workspace.update((ws) => {
      if (!ws) return ws;
      return {
        ...ws,
        levels: ws.levels.map((level) => ({
          ...level,
          lessons: level.lessons.map((lesson) =>
            lesson.id === lessonId ? { ...lesson, ...patch } : lesson,
          ),
          completedLessonCount: level.lessons.filter((lesson) =>
            lesson.id === lessonId
              ? (patch.status ?? lesson.status) === 'COMPLETED'
              : lesson.status === 'COMPLETED',
          ).length,
        })),
      };
    });
  }

  private captureVideoStartAt(lessonId: string): void {
    const progress = this.progressMap()[lessonId];
    this.videoStartAt.set(
      videoResumeSeconds({
        resumePositionSec: progress?.resumePositionSec,
        watchPercentage: progress?.watchPercentage,
        completed: progress?.status === 'COMPLETED',
      }),
    );
  }

  private syncProgress(progress: LessonProgressDto[]): void {
    const map: Record<string, LessonProgressDto> = { ...this.progressMap() };
    for (const row of progress) {
      map[row.lessonId] = row;
    }
    this.progressMap.set(map);
  }

  private isLessonLockedById(lessonId: string): boolean {
    const lessons = this.payload()?.lessons ?? [];
    const completed = new Set(
      lessons
        .filter((lesson) => this.lessonStatus(lesson.id) === 'COMPLETED')
        .map((lesson) => lesson.id),
    );
    const passed = new Set(
      lessons.filter((lesson) => lesson.assessment?.passed).map((lesson) => lesson.id),
    );
    return isLessonSequentiallyLocked(
      lessons.map((lesson) => ({
        id: lesson.id,
        hasAssessment: !!lesson.assessment,
        type: lesson.type,
      })),
      lessonId,
      completed,
      passed,
    );
  }
}
