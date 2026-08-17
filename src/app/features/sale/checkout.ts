import { Injectable, inject } from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

import { PosStore } from '../../core/store/pos-store';

/**
 * Opens the basket sheet and the payment flow. Both are pulled in dynamically:
 * it keeps the payment screens out of the initial bundle and, more importantly,
 * avoids an import cycle with the cart panel that triggers them.
 */
@Injectable({ providedIn: 'root' })
export class Checkout {
  private readonly dialog = inject(MatDialog);
  private readonly sheet = inject(MatBottomSheet);
  private readonly store = inject(PosStore);

  async openCart(): Promise<void> {
    const { CartSheet } = await import('./cart-sheet');
    this.sheet.open(CartSheet, { panelClass: 'kassa-sheet' });
  }

  async start(): Promise<void> {
    if (this.store.cartCount() === 0) return;
    this.sheet.dismiss();
    const { PaymentDialog } = await import('./payment-dialog');
    const ref = this.dialog.open<unknown, void, boolean>(PaymentDialog, {
      panelClass: 'kassa-dialog',
      width: '460px',
      maxWidth: '94vw',
      disableClose: true,
      autoFocus: false,
    });
    // The basket stays on screen behind the flow and is only emptied once the
    // payment actually went through, as in the design.
    if (await firstValueFrom(ref.afterClosed())) this.store.clearCart();
  }
}
