import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'verkoop' },
  {
    path: 'verkoop',
    title: 'Verkoop · Kassa Nova',
    loadComponent: () => import('./features/sale/sale-page').then((m) => m.SalePage),
  },
  {
    path: 'inventaris',
    title: 'Inventaris · Kassa Nova',
    loadComponent: () => import('./features/inventory/inventory-page').then((m) => m.InventoryPage),
  },
  {
    path: 'historiek',
    title: 'Historiek · Kassa Nova',
    loadComponent: () => import('./features/history/history-page').then((m) => m.HistoryPage),
  },
  { path: '**', redirectTo: 'verkoop' },
];
