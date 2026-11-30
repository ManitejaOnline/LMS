import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Dialog } from 'primeng/dialog';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { LoadingStateComponent } from '../../shared/components/loading-state/loading-state.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { LearningApiService } from '../../core/http/learning-api.service';
import { ProgramsApiService } from '../../core/http/programs-api.service';
import type { CourseAssignmentDto, LearningDashboardDto } from '../../core/models/domain.models';
import type { ProgramProgressView } from '../../core/models/program.models';
import {
  programRoute,
  standaloneAssignments,
} from '../../shared/utils/program-progress.util';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-progress-page',
  standalone: true,
  imports: [
    PageHeaderComponent,
    LoadingStateComponent,
    StatusBadgeComponent,
    StatCardComponent,
    RouterLink,
    Button,
    Message,
    Dialog,
    DatePipe,
  ],
  template: `
    <app-page-header title="My Learning" subtitle="Your assigned courses." />

    @if (error()) {
      <p-message severity="error" [text]="error()!" styleClass="w-full mb-3" />
    }

    @if (loading()) {
      <app-loading-state message="Loading learning…" />
    } @else {
      <div class="ctp-kpi-grid mb">
        <app-stat-card label="Overall %" [value]="overall()" icon="pi pi-chart-pie" />
        <app-stat-card label="Completed" [value]="dash().completed" icon="pi pi-check-circle" tone="success" />
        <app-stat-card label="In progress" [value]="dash().inProgress" icon="pi pi-clock" tone="warning" />
        <app-stat-card label="Overdue" [value]="dash().overdue" icon="pi pi-exclamation-triangle" tone="danger" />
      </div>

      @if (!programs().length && !assignments().length) {
        <p class="muted empty">No training assigned yet. Contact your administrator.</p>
      } @else {
        <div class="stack">
          @for (program of programs(); track program.enrollmentId) {
            <a [routerLink]="programRoute(program.programId)" class="course-card link-card">
              <div class="card-top">
                <div class="thumb program-thumb" aria-hidden="true">
                  <i class="pi pi-sitemap"></i>
                </div>
                <div class="card-copy">
                  <div class="title-row">
                    <h2>{{ program.programName }}</h2>
                    <app-status-badge [status]="program.status" />
                  </div>
                  @if (program.programDescription) {
                    <p class="desc">{{ program.programDescription }}</p>
                  }
                  <p class="muted">
                    {{ program.levels.length }}
                    {{ program.levels.length === 1 ? 'level' : 'levels' }}
                    · {{ program.totalVideos ?? 0 }}
                    {{ (program.totalVideos ?? 0) === 1 ? 'video' : 'videos' }}
                    · {{ program.progressPercent }}% complete
                  </p>
                </div>
              </div>
              <div class="bar"><span [style.width.%]="program.progressPercent"></span></div>
              <span class="cta">
                {{ programCta(program) }}
                <i class="pi pi-arrow-right" aria-hidden="true"></i>
              </span>
            </a>
          }

          @for (item of assignments(); track item.id) {
            @if (item.isLocked) {
              <article class="course-card locked">
                <div class="card-top">
                  @if (item.course.thumbnailMedia?.publicUrl) {
                    <img class="thumb" [src]="mediaUrl(item.course.thumbnailMedia!.publicUrl)" alt="" />
                  } @else {
                    <div class="thumb letter-thumb">{{ item.course.title[0] }}</div>
                  }
                  <div class="card-copy">
                    <div class="title-row">
                      <h2>{{ item.course.title }}</h2>
                      <app-status-badge status="LOCKED" />
                    </div>
                    @if (item.course.description) {
                      <p class="desc">{{ item.course.description }}</p>
                    }
                    <p class="muted">
                      Course
                      @if (item.dueAt) {
                        · Due {{ item.dueAt | date: 'mediumDate' }}
                      }
                      · {{ item.progressPercent }}% complete
                    </p>
                  </div>
                </div>
                <div class="bar"><span [style.width.%]="item.progressPercent"></span></div>
                <span class="cta disabled">
                  Locked
                  <i class="pi pi-lock" aria-hidden="true"></i>
                </span>
              </article>
            } @else {
              <a [routerLink]="['/app/learn', item.id]" class="course-card link-card">
                <div class="card-top">
                  @if (item.course.thumbnailMedia?.publicUrl) {
                    <img class="thumb" [src]="mediaUrl(item.course.thumbnailMedia!.publicUrl)" alt="" />
                  } @else {
                    <div class="thumb letter-thumb">{{ item.course.title[0] }}</div>
                  }
                  <div class="card-copy">
                    <div class="title-row">
                      <h2>{{ item.course.title }}</h2>
                      <app-status-badge [status]="item.status" />
                    </div>
                    @if (item.course.description) {
                      <p class="desc">{{ item.course.description }}</p>
                    }
                    <p class="muted">
                      Course
                      @if (item.dueAt) {
                        · Due {{ item.dueAt | date: 'mediumDate' }}
                      }
                      · {{ item.progressPercent }}% complete
                    </p>
                  </div>
                </div>
                <div class="bar"><span [style.width.%]="item.progressPercent"></span></div>
                <span class="cta">
                  {{ assignmentCta(item) }}
                  <i class="pi pi-arrow-right" aria-hidden="true"></i>
                </span>
              </a>
            }
          }
        </div>
      }
    }

    <p-dialog
      header="Level Complete"
      [(visible)]="levelCompleteVisible"
      [modal]="true"
      [style]="{ width: 'min(420px, 94vw)' }"
    >
      <p>{{ completedLevelTitle }} completed.</p>
      <p>You've completed all required courses in this level. The next level is unlocked.</p>
      @if (nextLevelTitle) {
        <p>Next: {{ nextLevelTitle }}</p>
      }
      <p-button label="Continue" (onClick)="levelCompleteVisible = false" />
    </p-dialog>
  `,
  styles: [
    `
      .mb { margin-bottom: var(--ctp-section-gap); }
      .muted { margin: 4px 0 0; color: var(--ctp-muted); font-size: 13px; line-height: 1.4; }
      .desc {
        margin: 6px 0 0;
        font-size: 13px;
        color: #475569;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .empty { margin-top: 8px; }
      .stack {
        display: flex;
        flex-direction: column;
        gap: 14px;
        max-width: 860px;
      }
      .course-card {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 18px;
        border: 1px solid var(--ctp-border);
        border-radius: 14px;
        background: #fff;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        text-decoration: none;
        color: inherit;
      }
      a.course-card:hover {
        border-color: color-mix(in srgb, var(--ctp-primary) 40%, var(--ctp-border));
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
      }
      .course-card.locked { background: #fafafa; }
      .card-top {
        display: flex;
        gap: 14px;
        align-items: flex-start;
      }
      .thumb {
        width: 56px;
        height: 56px;
        border-radius: 12px;
        object-fit: cover;
        flex-shrink: 0;
      }
      .program-thumb,
      .letter-thumb {
        display: grid;
        place-items: center;
        background: var(--ctp-primary-soft);
        color: var(--ctp-primary);
        font-weight: 700;
        font-size: 18px;
      }
      .card-copy { min-width: 0; flex: 1; }
      .title-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      h2 {
        margin: 0;
        font-size: 18px;
        line-height: 1.25;
        font-weight: 700;
      }
      .bar {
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
      .cta {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        align-self: flex-start;
        min-height: 40px;
        padding: 0 14px;
        border-radius: 10px;
        background: var(--ctp-primary);
        color: #fff;
        font-size: 13px;
        font-weight: 700;
      }
      .cta.disabled {
        background: #e5e7eb;
        color: #6b7280;
      }
      @media (max-width: 720px) {
        .title-row { flex-direction: column; align-items: stretch; }
        .cta { width: 100%; justify-content: center; }
      }
    `,
  ],
})
export class ProgressPageComponent implements OnInit {
  private readonly api = inject(LearningApiService);
  private readonly programsApi = inject(ProgramsApiService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly assignments = signal<CourseAssignmentDto[]>([]);
  readonly programs = signal<ProgramProgressView[]>([]);
  readonly dash = signal<LearningDashboardDto>({
    total: 0,
    notStarted: 0,
    inProgress: 0,
    completed: 0,
    overdue: 0,
    recent: [],
  });

  levelCompleteVisible = false;
  completedLevelTitle = '';
  nextLevelTitle = '';

  programRoute = programRoute;

  mediaUrl(path: string): string {
    return path.startsWith('http') ? path : `${environment.mediaBaseUrl}${path}`;
  }

  programCta(program: ProgramProgressView): string {
    if (program.programCompleted || program.status === 'COMPLETED') return 'Review course';
    if (program.progressPercent > 0 || program.status === 'IN_PROGRESS') return 'Continue Learning';
    return 'Continue Learning';
  }

  assignmentCta(item: CourseAssignmentDto): string {
    if (item.status === 'COMPLETED') return 'Review';
    if (item.status === 'IN_PROGRESS') return 'Continue Learning';
    return 'Continue Learning';
  }

  overall(): number {
    const items = this.assignments();
    const programs = this.programs();
    if (!items.length && !programs.length) return 0;
    const values = [
      ...programs.map((p) => p.progressPercent || 0),
      ...items.map((a) => a.progressPercent || 0),
    ];
    return Math.round(values.reduce((s, n) => s + n, 0) / values.length);
  }

  ngOnInit(): void {
    this.api.dashboard().subscribe({ next: (d) => this.dash.set(d) });
    forkJoin({
      assignments: this.api.myAssignments(),
      programs: this.programsApi.myPrograms(),
    }).subscribe({
      next: ({ assignments, programs }) => {
        this.programs.set(programs);
        this.assignments.set(standaloneAssignments(assignments, programs));
        this.loading.set(false);
        this.maybeShowStoredLevelComplete();
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.error?.message ?? 'Failed to load learning');
      },
    });
  }

  private maybeShowStoredLevelComplete(): void {
    const raw =
      sessionStorage.getItem('veb-level-complete') ??
      sessionStorage.getItem('zebl-level-complete');
    if (!raw) return;
    sessionStorage.removeItem('veb-level-complete');
    sessionStorage.removeItem('zebl-level-complete');
    try {
      const event = JSON.parse(raw) as {
        newlyCompletedLevelTitle?: string;
        nextLevelTitle?: string;
      };
      if (event.newlyCompletedLevelTitle) {
        this.completedLevelTitle = event.newlyCompletedLevelTitle;
        this.nextLevelTitle = event.nextLevelTitle ?? '';
        this.levelCompleteVisible = true;
      }
    } catch {
      /* ignore */
    }
  }
}
