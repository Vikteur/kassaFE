import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { PosStore } from './core/store/pos-store';
import { SyncService } from './core/sync/sync.service';
import { AppUpdate } from './core/ui/app-update';
import { AppHeader } from './features/shell/app-header';
import { NavDrawer } from './features/shell/nav-drawer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AppHeader, NavDrawer],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly store = inject(PosStore);
  private readonly sync = inject(SyncService);
  private readonly updates = inject(AppUpdate);

  constructor() {
    void this.boot();
  }

  /**
   * Local data first, network second. The register is usable before the first
   * request finishes -- and stays usable if it never does.
   */
  private async boot(): Promise<void> {
    await this.store.hydrate();
    this.sync.start();
    this.updates.start();
    void this.sync.syncNow();
  }
}
