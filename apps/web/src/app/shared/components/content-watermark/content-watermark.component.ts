import { Component, inject, input } from '@angular/core';
import { ContentProtectionService } from '../../../core/content-protection/content-protection.service';

/** Corner logo watermark for protected learning content. */
@Component({
  selector: 'app-content-watermark',
  standalone: true,
  template: `
    @if (protection.active()) {
      <img
        class="wm-logo"
        [class.tone-light]="tone() === 'light'"
        src="/brand/logo.png"
        alt=""
        aria-hidden="true"
        draggable="false"
      />
    }
  `,
  styles: [
    `
      :host {
        display: contents;
      }
      .wm-logo {
        position: absolute;
        right: 14px;
        bottom: 14px;
        z-index: 28;
        width: clamp(72px, 14vw, 110px);
        height: auto;
        max-height: 40px;
        object-fit: contain;
        object-position: right bottom;
        pointer-events: none;
        user-select: none;
        -webkit-user-select: none;
        opacity: 0.4;
        filter: drop-shadow(0 1px 2px rgba(15, 23, 42, 0.2));
      }
      .wm-logo.tone-light {
        opacity: 0.36;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.35));
      }
    `,
  ],
})
export class ContentWatermarkComponent {
  readonly protection = inject(ContentProtectionService);
  readonly tone = input<'dark' | 'light'>('dark');
}
