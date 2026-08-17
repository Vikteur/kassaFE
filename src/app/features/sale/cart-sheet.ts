import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';

import { CartPanel } from './cart-panel';

@Component({
  selector: 'app-cart-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CartPanel],
  template: `<app-cart-panel variant="sheet" (closed)="ref.dismiss()" />`,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      max-height: 82vh;
      overflow: hidden;
    }
  `,
})
export class CartSheet {
  protected readonly ref = inject(MatBottomSheetRef<CartSheet>);
}
