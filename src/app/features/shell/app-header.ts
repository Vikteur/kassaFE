import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { PosStore } from '../../core/store/pos-store';
import { Connectivity } from '../../core/sync/connectivity';
import { Outbox } from '../../core/sync/outbox';
import { SyncService } from '../../core/sync/sync.service';
import { Icon } from '../../core/ui/icon';
import { Viewport } from '../../core/ui/viewport';
import { ShellState } from './shell-state';

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, MatMenuModule, Icon],
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss',
})
export class AppHeader {
  protected readonly store = inject(PosStore);
  protected readonly shell = inject(ShellState);
  protected readonly viewport = inject(Viewport);
  protected readonly connectivity = inject(Connectivity);
  protected readonly outbox = inject(Outbox);
  protected readonly sync = inject(SyncService);

  protected readonly initials = computed(() => toInitials(this.store.currentEmployee()?.name));

  /** Offline is worth showing on its own; a queue with items is worth showing always. */
  protected readonly showStatus = computed(
    () => !this.connectivity.online() || this.outbox.pending() > 0,
  );

  protected readonly statusLabel = computed(() => {
    const pending = this.outbox.pending();
    if (pending > 0) return `${pending} niet gesynchroniseerd`;
    return 'Offline';
  });

  protected employeeInitials(name: string): string {
    return toInitials(name);
  }

  protected pickEmployee(id: string): void {
    this.store.employeeId.set(id);
  }

  protected forceSync(): void {
    void this.sync.syncNow();
  }
}

function toInitials(name: string | undefined): string {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}
