import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { Preferences } from '../../core/db/preferences';
import { PosStore } from '../../core/store/pos-store';
import { ShellState } from './shell-state';

@Component({
  selector: 'app-nav-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    @if (shell.menuOpen()) {
      <div class="scrim" (click)="shell.closeMenu()">
        <nav class="drawer" (click)="$event.stopPropagation()" aria-label="Navigatie">
          <div class="drawer__brand">
            <span class="drawer__mark" aria-hidden="true">K</span>
            <span class="drawer__titles">
              <span class="drawer__shop">Vespardennes</span>
              <span class="drawer__till">Kassa {{ tillLabel }}</span>
            </span>
          </div>

          <div class="drawer__links">
            <a routerLink="/verkoop" routerLinkActive="is-active" (click)="shell.closeMenu()">Verkoop</a>
            <a routerLink="/inventaris" routerLinkActive="is-active" (click)="shell.closeMenu()">Inventaris</a>
            <a routerLink="/historiek" routerLinkActive="is-active" (click)="shell.closeMenu()">Historiek</a>
          </div>

          <div class="drawer__user">
            <span class="drawer__initials" aria-hidden="true">{{ initials() }}</span>
            <span class="drawer__titles">
              <span class="drawer__name">{{ store.currentEmployee()?.name ?? 'Geen medewerker' }}</span>
              <span class="drawer__till">Aangemeld</span>
            </span>
          </div>
        </nav>
      </div>
    }
  `,
  styleUrl: './nav-drawer.scss',
})
export class NavDrawer {
  protected readonly shell = inject(ShellState);
  protected readonly store = inject(PosStore);

  /** Last four characters of the device id: enough to tell two tills apart. */
  protected readonly tillLabel = inject(Preferences).deviceId.slice(-4).toUpperCase();

  protected readonly initials = computed(() => {
    const name = this.store.currentEmployee()?.name;
    if (!name) return '?';
    return name
      .split(' ')
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
  });
}
