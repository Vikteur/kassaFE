import { Injectable, signal } from '@angular/core';

/** Chrome-level UI state that more than one component needs to see. */
@Injectable({ providedIn: 'root' })
export class ShellState {
  readonly menuOpen = signal(false);

  openMenu(): void {
    this.menuOpen.set(true);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }
}
