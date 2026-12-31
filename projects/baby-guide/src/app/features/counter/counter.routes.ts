import { Routes } from '@angular/router';

export const COUNTER_ROUTES: Routes = [
  {
    path: '',
    title: 'Baby Guide',
    loadComponent: () => import('./counter-page').then((m) => m.CounterPage),
  },
];
