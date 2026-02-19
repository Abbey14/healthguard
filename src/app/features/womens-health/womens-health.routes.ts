import { Routes } from '@angular/router';
import { WomensHealthComponent } from './womens-health.component';
import { CycleHistoryComponent } from './cycle-history.component';
import { PerimenopauseAssessmentComponent } from './perimenopause-assessment.component';

export const WOMENS_HEALTH_ROUTES: Routes = [
  { path: '', component: WomensHealthComponent },
  { path: 'history', component: CycleHistoryComponent },
  { path: 'perimenopause', component: PerimenopauseAssessmentComponent },
];
