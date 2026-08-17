import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

/**
 * The single place transient feedback goes. Matches the design's toast: bottom
 * of the screen, dark pill, gone after a couple of seconds.
 */
@Injectable({ providedIn: 'root' })
export class Toast {
  private readonly snackBar = inject(MatSnackBar);

  show(message: string): void {
    this.snackBar.open(message, '', {
      duration: 2600,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
    });
  }

  /** Something the cashier should acknowledge, so it waits for a tap. */
  warn(message: string): void {
    this.snackBar.open(message, 'Ok', {
      duration: 6000,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
    });
  }
}
