import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { ProgramsApiService } from '../../core/http/programs-api.service';
import type { LearnerLevelSummary, ProgramProgressView } from '../../core/models/program.models';
import { LoadingStateComponent } from '../../shared/components/loading-state/loading-state.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import {
  currentProgramLevel,
  levelDisplayTitle,
  levelRoute,
} from '../../shared/utils/program-progress.util';

@Component({
  selector: 'app-program-overview-page',
  standalone: true,
  imports: [
    PageHeaderComponent,
    LoadingStateComponent,
    StatusBadgeComponent,
    RouterLink,
    Button,
    Message,
  ],
  template: `
    @if (error()) {
      <p-message severity="error" [text]="error()!" styleClass="w-full mb-3" />
    }
    @if (loading()) {
      <app-loading-state message="Loading course…" />
    } @else if (program(); as prog) {
      <nav class="crumbs" aria-label="Breadcrumb">
        <a routerLink="/app/learning">Learning</a>
        <span aria-hidden="true">/</span>
        <span>{{ prog.programName }}</span>
      </nav>

      <app-page-header [title]="prog.programName" subtitle="All levels" />

      <section class="ctp-card panel">
        <div class="head">
          <div class="progress-lead">
            <div class="progress-icon" aria-hidden="true">
              <i class="pi pi-sitemap"></i>
            </div>
            <div>
              <p class="progress-label">Overall Progress</p>
              <p class="progress-copy">
                {{ prog.completedCourses }} / {{ prog.totalCourses }} Courses Completed
                · {{ prog.progressPercent }}%
              </p>
            </div>
          </div>
          <app-status-badge [status]="prog.status" />
        </div>
        <div class="bar"><span [style.width.%]="prog.progressPercent"></span></div>
        @if (prog.programCompleted && prog.certificate) {
          <a [routerLink]="['/app/programs', prog.programId, 'certificate']" class="no-underline">
            <p-button label="View Certificate" size="small" />
          </a>
        }
      </section>

      <h2 class="path-heading">Learning path</h2>
      <ol class="path" role="list">
        @for (level of prog.levels; track level.id; let i = $index; let last = $last) {
          <li
            class="path-item"
            [class.current]="isCurrent(level)"
            [class.done]="level.completed"
            [class.locked]="level.locked"
            [class.last]="last"
          >
            <div class="rail" aria-hidden="true">
              <span class="node" [class.check]="level.completed">
                @if (level.completed) {
                  <i class="pi pi-check"></i>
                } @else if (level.locked) {
                  <i class="pi pi-lock"></i>
                } @else {
                  {{ level.number || i + 1 }}
                }
              </span>
              @if (!last) {
                <span class="line"></span>
              }
            </div>

            <div class="level-card">
              <div class="level-main">
                <div class="level-title-row">
                  <h3>{{ levelDisplayTitle(level) }}</h3>
                  @if (isCurrent(level)) {
                    <span class="chip current-chip">Current</span>
                  } @else if (level.completed) {
                    <span class="chip done-chip">Done</span>
                  } @else if (level.locked) {
                    <span class="chip lock-chip">Locked</span>
                  } @else {
                    <span class="chip next-chip">Up next</span>
                  }
                </div>
                <p class="muted">
                  {{ levelMeta(level) }}{{ countsSuffix(level) }}
                  @if (level.description) {
                    · {{ level.description }}
                  }
                </p>
              </div>

              @if (level.locked) {
                <span class="action muted-action">
                  <i class="pi pi-lock" aria-hidden="true"></i>
                  Locked
                </span>
              } @else {
                <a
                  [routerLink]="levelRoute(prog.programId, level.id)"
                  class="no-underline"
                >
                  <p-button
                    [label]="levelCta(level)"
                    icon="pi pi-play"
                    size="small"
                    [outlined]="!isCurrent(level) && !level.completed"
                  />
                </a>
              }
            </div>
          </li>
        }
      </ol>
    }
  `,
  styles: [
    `
      .crumbs {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 12px;
        font-size: 13px;
        color: var(--ctp-muted);
      }
      .crumbs a {
        color: var(--ctp-primary);
        text-decoration: none;
        font-weight: 600;
      }
      .panel {
        padding: 18px;
        margin-bottom: var(--ctp-section-gap);
        display: grid;
        gap: 12px;
      }
      .head {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: flex-start;
      }
      .progress-lead {
        display: flex;
        gap: 12px;
        align-items: flex-start;
      }
      .progress-icon {
        width: 40px;
        height: 40px;
        border-radius: 10px;
        display: grid;
        place-items: center;
        background: var(--ctp-primary-soft);
        color: var(--ctp-primary);
        flex-shrink: 0;
      }
      .progress-label {
        margin: 0;
        font-size: 13px;
        color: var(--ctp-muted);
      }
      .progress-copy {
        margin: 2px 0 0;
        font-size: 13px;
        font-weight: 600;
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
      .path-heading {
        margin: 0 0 14px;
        font-size: 16px;
        font-weight: 700;
      }
      .path {
        list-style: none;
        margin: 0;
        padding: 0;
        max-width: 860px;
      }
      .path-item {
        display: grid;
        grid-template-columns: 36px 1fr;
        gap: 14px;
        align-items: stretch;
      }
      .rail {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-height: 100%;
      }
      .node {
        width: 32px;
        height: 32px;
        border-radius: 999px;
        display: grid;
        place-items: center;
        font-size: 13px;
        font-weight: 700;
        background: #eef2f7;
        color: #475569;
        border: 2px solid #dbe3ee;
        flex-shrink: 0;
        z-index: 1;
      }
      .node i { font-size: 12px; }
      .node.check {
        background: #edf7f0;
        border-color: #86efac;
        color: #157347;
      }
      .path-item.current .node {
        background: #fff7ed;
        border-color: #f59e0b;
        color: #b45309;
      }
      .path-item.locked .node {
        background: #f3f4f6;
        border-color: #e5e7eb;
        color: #9ca3af;
      }
      .line {
        width: 2px;
        flex: 1;
        min-height: 18px;
        background: #dbe3ee;
        margin: 4px 0;
      }
      .path-item.done .line {
        background: #86efac;
      }
      .level-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding: 16px 18px;
        margin-bottom: 12px;
        border: 1px solid var(--ctp-border);
        border-radius: 14px;
        background: #fff;
        min-height: 88px;
        box-sizing: border-box;
      }
      .path-item.current .level-card {
        border-color: #f59e0b;
        box-shadow: 0 0 0 1px color-mix(in srgb, #f59e0b 25%, transparent);
        background: #fffdf8;
      }
      .path-item.done .level-card {
        border-color: #b7e4c7;
      }
      .path-item.locked .level-card {
        background: #fafafa;
      }
      .level-main { min-width: 0; flex: 1; }
      .level-title-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      h3 {
        margin: 0;
        font-size: 16px;
        font-weight: 700;
        line-height: 1.3;
      }
      .muted {
        margin: 6px 0 0;
        color: var(--ctp-muted);
        font-size: 13px;
        line-height: 1.4;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        min-height: 22px;
        padding: 0 8px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .current-chip {
        background: #ffedd5;
        color: #c2410c;
      }
      .next-chip {
        background: #eef2ff;
        color: #3730a3;
      }
      .done-chip {
        background: #edf7f0;
        color: #157347;
      }
      .lock-chip {
        background: #f3f4f6;
        color: #6b7280;
      }
      .action {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 40px;
        padding: 0 12px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
      }
      .muted-action {
        color: var(--ctp-muted);
        background: #f3f4f6;
      }
      @media (max-width: 720px) {
        .head { flex-direction: column; }
        .level-card {
          flex-direction: column;
          align-items: stretch;
        }
        .level-card a,
        :host ::ng-deep .level-card .p-button {
          width: 100%;
        }
      }
    `,
  ],
})
export class ProgramOverviewPageComponent implements OnInit {
  private readonly api = inject(ProgramsApiService);
  private readonly route = inject(ActivatedRoute);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly program = signal<ProgramProgressView | null>(null);
  private currentLevelId: string | null = null;

  levelDisplayTitle = levelDisplayTitle;
  levelRoute = levelRoute;

  ngOnInit(): void {
    const programId = this.route.snapshot.paramMap.get('programId') ?? '';
    this.api.myProgram(programId).subscribe({
      next: (program) => {
        this.program.set(program);
        this.currentLevelId = currentProgramLevel(program)?.id ?? null;
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.error?.message ?? 'Course not found');
      },
    });
  }

  isCurrent(level: LearnerLevelSummary): boolean {
    return !!this.currentLevelId && level.id === this.currentLevelId && !level.completed;
  }

  levelCta(level: LearnerLevelSummary): string {
    if (level.completed) return 'Review level';
    if (level.completedCourseCount > 0) return 'Continue level';
    return 'Start level';
  }

  levelMeta(level: LearnerLevelSummary): string {
    if (level.isFinal && level.finalAssessment) return 'Final Assessment';
    return `${level.courseCount} ${level.courseCount === 1 ? 'Course' : 'Courses'}`;
  }

  countsSuffix(level: LearnerLevelSummary): string {
    if (level.isFinal && !level.courseCount) return '';
    return ` · ${level.completedCourseCount} / ${level.courseCount} completed`;
  }
}
