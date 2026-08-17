import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

/** Same breakpoint the design uses to switch between the phone and desk layouts. */
export const MOBILE_MAX_WIDTH = 760;

@Injectable({ providedIn: 'root' })
export class Viewport {
  private readonly narrow = signal(false);

  readonly isMobile = this.narrow.asReadonly();
  readonly isDesktop = computed(() => !this.narrow());

  constructor() {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH - 1}px)`);
    this.narrow.set(query.matches);
    const onChange = (event: MediaQueryListEvent) => this.narrow.set(event.matches);
    query.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
  }
}
