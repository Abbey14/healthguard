import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { LayoutComponent } from './shared/components/layout/layout.component';

export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'chat',
        loadChildren: () => import('./features/chat/chat.routes').then((m) => m.CHAT_ROUTES),
      },
      {
        path: 'dashboard',
        loadChildren: () => import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'profile',
        loadChildren: () => import('./features/profile/profile.routes').then((m) => m.PROFILE_ROUTES),
      },
      {
        path: 'timeline',
        loadChildren: () => import('./features/timeline/timeline.routes').then((m) => m.TIMELINE_ROUTES),
      },
      {
        path: 'records',
        loadChildren: () => import('./features/records/records.routes').then((m) => m.RECORDS_ROUTES),
      },
      {
        path: 'medications',
        loadChildren: () => import('./features/medications/medications.routes').then((m) => m.MEDICATIONS_ROUTES),
      },
      {
        path: 'body-composition',
        loadChildren: () => import('./features/body-composition/body-composition.routes').then((m) => m.BODY_COMPOSITION_ROUTES),
      },
      {
        path: 'wearable-data',
        loadChildren: () => import('./features/wearable-data/wearable-data.routes').then((m) => m.WEARABLE_DATA_ROUTES),
      },
      {
        path: 'diary',
        loadChildren: () => import('./features/diary/diary.routes').then((m) => m.DIARY_ROUTES),
      },
      {
        path: 'checklist',
        loadChildren: () => import('./features/checklist/checklist.routes').then((m) => m.CHECKLIST_ROUTES),
      },
      {
        path: 'longitudinal',
        loadChildren: () => import('./features/longitudinal/longitudinal.routes').then((m) => m.LONGITUDINAL_ROUTES),
      },
      {
        path: 'screening',
        loadChildren: () => import('./features/screening/screening.routes').then((m) => m.SCREENING_ROUTES),
      },
      {
        path: 'results',
        redirectTo: 'records',
        pathMatch: 'full',
      },
      {
        path: 'diagnosis',
        loadChildren: () => import('./features/diagnosis/diagnosis.routes').then((m) => m.DIAGNOSIS_ROUTES),
      },
      {
        path: 'treatment',
        loadChildren: () => import('./features/treatment/treatment.routes').then((m) => m.TREATMENT_ROUTES),
      },
      {
        path: 'research',
        loadChildren: () => import('./features/research/research.routes').then((m) => m.RESEARCH_ROUTES),
      },
      {
        path: 'medicine-database',
        loadChildren: () => import('./features/medicine-database/medicine-database.routes').then((m) => m.MEDICINE_DATABASE_ROUTES),
      },
      {
        path: 'export',
        loadChildren: () => import('./features/export/export.routes').then((m) => m.EXPORT_ROUTES),
      },
      {
        path: 'settings',
        loadChildren: () => import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
