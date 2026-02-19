import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { LayoutComponent } from './shared/components/layout/layout.component';

export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    path: 'onboarding',
    canActivate: [authGuard],
    loadChildren: () => import('./features/onboarding/onboarding.routes').then((m) => m.ONBOARDING_ROUTES),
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
        path: 'insights',
        loadChildren: () => import('./features/insights/insights.routes').then((m) => m.INSIGHTS_ROUTES),
      },
      {
        path: 'achievements',
        loadChildren: () => import('./features/achievements/achievements.routes').then((m) => m.ACHIEVEMENTS_ROUTES),
      },
      {
        path: 'screening',
        loadChildren: () => import('./features/screening/screening.routes').then((m) => m.SCREENING_ROUTES),
      },
      {
        path: 'my-health-data',
        loadChildren: () => import('./features/biomarker-master/biomarker-master.routes').then((m) => m.BIOMARKER_MASTER_ROUTES),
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
        path: 'profiles',
        loadChildren: () => import('./features/profiles/profiles.routes').then((m) => m.PROFILES_ROUTES),
      },
      {
        path: 'samsung-health',
        loadChildren: () => import('./features/samsung-dashboard/samsung-dashboard.routes').then((m) => m.SAMSUNG_DASHBOARD_ROUTES),
      },
      {
        path: 'samsung-import',
        loadChildren: () => import('./features/samsung-import/samsung-import.routes').then((m) => m.SAMSUNG_IMPORT_ROUTES),
      },
      {
        path: 'glucose',
        loadChildren: () => import('./features/glucose/glucose.routes').then((m) => m.GLUCOSE_ROUTES),
      },
      {
        path: 'womens-health',
        loadChildren: () => import('./features/womens-health/womens-health.routes').then((m) => m.WOMENS_HEALTH_ROUTES),
      },
      {
        path: 'my-routine',
        loadChildren: () => import('./features/routine/routine.routes').then((m) => m.ROUTINE_ROUTES),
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
