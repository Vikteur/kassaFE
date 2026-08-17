import { Pipe, PipeTransform } from '@angular/core';

import { eur } from '../util/money';

/** Cents in, "€ 1.234,56" out. */
@Pipe({ name: 'eur' })
export class EurPipe implements PipeTransform {
  transform(cents: number | null | undefined): string {
    return eur(cents ?? 0);
  }
}
