import { Component, OnInit, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { ProfileService, FullProfile } from '../../core/services/profile.service';
import { ScreeningService } from '../../core/services/screening.service';
import { ScreeningEngineService } from '../../core/services/screening-engine.service';
import { ScreeningDataService } from '../../core/services/screening-data.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  ScreeningPlan,
  ScreeningPlanTest,
  TieredRecommendation,
  AiTierNotes,
  ScreeningHealthData,
} from '../../core/models/screening.model';
import { ProfileIncompleteComponent } from './components/profile-incomplete.component';
import { AISummaryCardComponent } from './components/ai-summary-card.component';
import { TestTierSectionComponent } from './components/test-tier-section.component';
import { PlanChecklistComponent } from './components/plan-checklist.component';

type ViewState = 'loading' | 'incomplete' | 'error' | 'recommendations' | 'checklist';

@Component({
  selector: 'app-screening',
  standalone: true,
  imports: [
    ProfileIncompleteComponent,
    AISummaryCardComponent,
    TestTierSectionComponent,
    PlanChecklistComponent,
  ],
  template: `
    <div class="max-w-4xl mx-auto px-1">
      <!-- Header (React-style prominent) -->
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">Screening Recommendations</h1>
          <p class="text-sm text-gray-500 mt-1">Personalized preventive health screening panel based on your profile</p>
        </div>
        @if (viewState() === 'recommendations' || viewState() === 'checklist') {
          <button
            (click)="regeneratePlan()"
            class="w-11 h-11 rounded-xl flex items-center justify-center text-gray-400 hover:text-primary-600 hover:bg-primary-50 transition-all active:scale-95 shrink-0"
          >
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        }
      </div>

      <!-- Loading (React-style polished) -->
      @if (viewState() === 'loading') {
        <div class="flex flex-col items-center justify-center py-20">
          <div class="w-16 h-16 mx-auto mb-5 rounded-2xl flex items-center justify-center shadow-sm" style="background: linear-gradient(135deg, #eef2ff, #e0e7ff);">
            <svg class="animate-spin h-7 w-7 text-primary-600" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
          </div>
          <p class="text-sm text-gray-600 font-semibold mb-1">{{ loadingMessage() }}</p>
          <p class="text-xs text-gray-400">This may take a moment</p>
        </div>
      }

      <!-- Profile Incomplete -->
      @if (viewState() === 'incomplete') {
        <app-profile-incomplete (goToProfile)="goToProfile()" />
      }

      <!-- Error State (e.g. migration not run) -->
      @if (viewState() === 'error') {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center justify-center py-16 px-6 text-center">
          <div class="w-16 h-16 rounded-2xl flex items-center justify-center mb-5" style="background: linear-gradient(135deg, #fef2f2, #fee2e2);">
            <svg class="w-7 h-7 text-danger-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h2 class="text-xl font-bold text-gray-800 mb-2">Setup Required</h2>
          <p class="text-sm text-gray-500 max-w-md mb-6 leading-relaxed">
            The screening module tables haven't been set up yet. Please run the database migration <code class="bg-gray-100 px-1.5 py-0.5 rounded text-sm font-medium">002_screening_plans.sql</code> in your Supabase SQL Editor.
          </p>
          <button
            (click)="initialize()"
            class="px-6 py-3 text-white text-sm font-bold rounded-xl transition-all hover:shadow-lg min-h-[48px]"
            style="background: linear-gradient(135deg, #4f46e5, #4338ca);"
          >
            Retry
          </button>
        </div>
      }

      <!-- Recommendations View (draft plan) -->
      @if (viewState() === 'recommendations') {
        <div class="space-y-4">
          <!-- AI Summary -->
          <app-ai-summary-card
            [loading]="aiLoading()"
            [summary]="aiSummary()"
            [tierNotes]="aiTierNotes()"
            [observations]="aiObservations()"
          />

          <!-- Essential Tests -->
          <app-test-tier-section
            tier="essential"
            title="Essential Tests"
            subtitle="Core health panel recommended for all adults"
            [tierNote]="aiTierNotes()?.essential ?? ''"
            [tests]="essentialTests()"
            (testToggled)="onTestToggled($event)"
            (toggleAllClicked)="toggleAllInTier('essential')"
          />

          <!-- Recommended Tests -->
          @if (recommendedTests().length > 0) {
            <app-test-tier-section
              tier="recommended"
              title="Recommended for You"
              subtitle="Triggered by your specific risk factors"
              [tierNote]="aiTierNotes()?.recommended ?? ''"
              [tests]="recommendedTests()"
              (testToggled)="onTestToggled($event)"
              (toggleAllClicked)="toggleAllInTier('recommended')"
            />
          }

          <!-- Optional Tests -->
          <app-test-tier-section
            tier="optional"
            title="Optional / Wellness"
            subtitle="Additional tests for comprehensive wellness"
            [tierNote]="aiTierNotes()?.optional ?? ''"
            [tests]="optionalTests()"
            (testToggled)="onTestToggled($event)"
            (toggleAllClicked)="toggleAllInTier('optional')"
          />

          <!-- Already Covered Tests -->
          @if (coveredTests().length > 0) {
            <app-test-tier-section
              tier="covered"
              title="Already Covered"
              subtitle="Tests with recent normal results — no action needed"
              [tierNote]="aiTierNotes()?.covered ?? ''"
              [tests]="coveredTests()"
              [collapsedByDefault]="true"
              [readonly]="true"
            />
          }

          <!-- Summary Bar & Finalize (React-style gradient button) -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div class="flex items-center justify-between gap-4">
              <div>
                <p class="text-base font-bold text-gray-800">
                  {{ selectedCount() }} tests selected
                </p>
                <p class="text-xs text-gray-500 mt-1">
                  Review your selection and finalize when ready
                  @if (coveredTests().length > 0) {
                    <span class="text-accent-600 font-medium"> · {{ coveredTests().length }} already covered</span>
                  }
                </p>
              </div>
              <button
                (click)="finalizePlan()"
                [disabled]="finalizing()"
                class="inline-flex items-center justify-center gap-2 px-6 py-3 text-white text-sm font-bold rounded-xl shadow-lg hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 transition-all duration-150 disabled:opacity-50 min-h-[48px] shrink-0 active:scale-95"
                style="background: linear-gradient(135deg, #4f46e5, #4338ca);"
              >
                @if (finalizing()) {
                  <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                }
                Finalize Plan
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Checklist View (finalized plan) -->
      @if (viewState() === 'checklist') {
        <div class="space-y-4">
          <!-- AI Summary (read-only) -->
          <app-ai-summary-card
            [summary]="aiSummary()"
            [tierNotes]="aiTierNotes()"
            [observations]="aiObservations()"
          />

          <app-plan-checklist
            [tests]="allTests()"
            (statusChanged)="onTestStatusChanged($event)"
            (regenerate)="regeneratePlan()"
          />
        </div>
      }
    </div>
  `,
})
export class ScreeningComponent implements OnInit {
  viewState = signal<ViewState>('loading');
  loadingMessage = signal('Loading your screening plan...');

  // Plan data
  plan = signal<ScreeningPlan | null>(null);
  allTests = signal<ScreeningPlanTest[]>([]);
  profile = signal<FullProfile | null>(null);
  recommendation = signal<TieredRecommendation | null>(null);
  healthData = signal<ScreeningHealthData | null>(null);

  // AI state
  aiLoading = signal(false);
  aiSummary = signal<string | null>(null);
  aiTierNotes = signal<AiTierNotes | null>(null);
  aiObservations = signal<string | null>(null);

  // UI state
  finalizing = signal(false);

  // Computed: filter tests by tier
  essentialTests = computed(() => this.allTests().filter(t => t.tier === 'essential'));
  recommendedTests = computed(() => this.allTests().filter(t => t.tier === 'recommended'));
  optionalTests = computed(() => this.allTests().filter(t => t.tier === 'optional'));
  coveredTests = computed(() => this.allTests().filter(t => t.tier === 'covered'));
  selectedCount = computed(() => this.allTests().filter(t => t.is_selected && t.tier !== 'covered').length);

  constructor(
    private profileService: ProfileService,
    private screeningService: ScreeningService,
    private engine: ScreeningEngineService,
    private screeningDataService: ScreeningDataService,
    private notifications: NotificationService,
    private router: Router,
  ) {}

  async ngOnInit() {
    await this.initialize();
  }

  // ============================
  // Initialization State Machine
  // ============================

  async initialize() {
    try {
      this.viewState.set('loading');
      this.loadingMessage.set('Analyzing your health data...');

      // 1. Gather all health data in parallel (profile + biomarkers + medications + scores + targets + events)
      const data = await this.screeningDataService.gatherScreeningData();
      this.healthData.set(data);

      const fullProfile = data.fullProfile;
      this.profile.set(fullProfile);

      // 2. Check if profile is complete
      if (!fullProfile.profile?.profile_completed) {
        this.viewState.set('incomplete');
        return;
      }

      this.loadingMessage.set('Checking existing plans...');

      // 3. Check for existing plan
      const existingPlan = await this.screeningService.loadLatestPlan();

      if (existingPlan) {
        // Check if plan is stale due to new biomarker data or engine/profile changes
        const planCreatedAt = new Date(existingPlan.created_at ?? 0);
        const hasNewBiomarkerData = data.recentBiomarkers.some(
          b => new Date(b.reportDate) > planCreatedAt,
        );
        const currentHash = this.engine.computeProfileHash(fullProfile);
        const isProfileOrEngineStale = existingPlan.profile_snapshot_hash !== currentHash;

        if (hasNewBiomarkerData || isProfileOrEngineStale) {
          // Auto-regenerate — new health data or engine/profile changes detected
          this.loadingMessage.set(
            hasNewBiomarkerData
              ? 'New health data detected, updating your plan...'
              : 'Profile changes detected, regenerating plan...',
          );
          await this.screeningService.deletePlan(existingPlan.id!);
          await this.generateNewPlan(data);
          return;
        }

        // Plan is fresh — load tests from DB
        const tests = await this.screeningService.loadPlanTests(existingPlan.id!);
        this.plan.set(existingPlan);
        this.allTests.set(tests);

        // Load AI data from plan
        this.aiSummary.set(existingPlan.ai_summary ?? null);
        this.aiTierNotes.set(existingPlan.ai_tier_notes ?? null);
        this.aiObservations.set(existingPlan.ai_observations ?? null);

        // Show appropriate view
        if (existingPlan.status === 'finalized' || existingPlan.status === 'completed') {
          this.viewState.set('checklist');
        } else {
          this.viewState.set('recommendations');
          // If AI wasn't generated yet, trigger it
          if (!existingPlan.ai_summary) {
            this.triggerAISummary(fullProfile);
          }
        }
        return;
      }

      // 4. No existing plan — generate fresh
      this.loadingMessage.set('Building your personalized screening plan...');
      await this.generateNewPlan(data);

    } catch (err: any) {
      console.error('[ScreeningComponent] initialize error:', err);
      // Check if this is a "table doesn't exist" error
      if (err?.code === '42P01' || err?.code === 'PGRST205' || err?.message?.includes('Could not find the table')) {
        this.notifications.error('Screening tables not found — please run the migration');
      } else {
        this.notifications.error('Failed to load screening data');
      }
      this.viewState.set('error');
    }
  }

  // ============================
  // Plan Generation
  // ============================

  private async generateNewPlan(data: ScreeningHealthData) {
    try {
      // Run data-driven rule engine (uses biomarkers, medications, health scores, etc.)
      const recommendation = this.engine.generateRecommendations(data);
      this.recommendation.set(recommendation);

      this.loadingMessage.set('Creating your screening plan...');

      // Save plan to DB
      const { plan, tests } = await this.screeningService.createPlan(recommendation, data.fullProfile);
      this.plan.set(plan);
      this.allTests.set(tests);

      // Show recommendations immediately
      this.viewState.set('recommendations');

      // Trigger AI summary async (non-blocking)
      this.triggerAISummary(data.fullProfile);

    } catch (err: any) {
      console.error('[ScreeningComponent] generateNewPlan error:', err);
      if (err?.code === '42P01' || err?.code === 'PGRST205' || err?.message?.includes('Could not find the table')) {
        this.notifications.error('Screening tables not found — please run the migration');
        this.viewState.set('error');
      } else {
        this.notifications.error('Failed to generate screening plan');
        this.viewState.set('error');
      }
    }
  }

  // ============================
  // AI Summary (non-blocking)
  // ============================

  private async triggerAISummary(fullProfile: FullProfile) {
    this.aiLoading.set(true);
    try {
      const recommendation = this.recommendation()
        ?? this.engine.generateRecommendations(fullProfile);

      const hd = this.healthData();
      const response = await this.screeningService.generateAISummary(fullProfile, recommendation, hd);

      if (response) {
        this.aiSummary.set(response.summary);
        this.aiTierNotes.set(response.tierNotes);
        this.aiObservations.set(response.observations);

        // Save to plan
        const planId = this.plan()?.id;
        if (planId) {
          await this.screeningService.saveAISummary(planId, response);
        }
      }
    } catch (err) {
      console.error('[ScreeningComponent] AI summary error:', err);
      // Silently fail — AI is optional
    } finally {
      this.aiLoading.set(false);
    }
  }

  // ============================
  // User Actions
  // ============================

  async onTestToggled(event: { testId: string; isSelected: boolean }) {
    try {
      await this.screeningService.toggleTestSelection(event.testId, event.isSelected);
      // Update local state
      this.allTests.update(tests =>
        tests.map(t => t.id === event.testId ? { ...t, is_selected: event.isSelected } : t),
      );
    } catch (err) {
      console.error('[ScreeningComponent] toggle error:', err);
      this.notifications.error('Failed to update selection');
    }
  }

  async onTestStatusChanged(event: { testId: string; status: 'pending' | 'scheduled' | 'completed' | 'skipped' }) {
    try {
      await this.screeningService.updateTestStatus(event.testId, event.status);
      // Update local state
      this.allTests.update(tests =>
        tests.map(t => t.id === event.testId
          ? { ...t, completion_status: event.status, completed_at: event.status === 'completed' ? new Date().toISOString() : t.completed_at }
          : t,
        ),
      );
    } catch (err) {
      console.error('[ScreeningComponent] status update error:', err);
      this.notifications.error('Failed to update test status');
    }
  }

  async toggleAllInTier(tier: 'essential' | 'recommended' | 'optional') {
    const tierTests = this.allTests().filter(t => t.tier === tier);
    const allSelected = tierTests.every(t => t.is_selected);
    const newState = !allSelected;

    for (const test of tierTests) {
      if (test.is_selected !== newState) {
        await this.onTestToggled({ testId: test.id!, isSelected: newState });
      }
    }
  }

  async finalizePlan() {
    const planId = this.plan()?.id;
    if (!planId) return;

    this.finalizing.set(true);
    try {
      await this.screeningService.finalizePlan(planId);
      this.plan.update(p => p ? { ...p, status: 'finalized' } : p);
      this.viewState.set('checklist');
      this.notifications.success('Screening plan finalized!');
    } catch (err) {
      console.error('[ScreeningComponent] finalize error:', err);
      this.notifications.error('Failed to finalize plan');
    } finally {
      this.finalizing.set(false);
    }
  }

  async regeneratePlan() {
    const planId = this.plan()?.id;

    this.viewState.set('loading');
    this.loadingMessage.set('Re-analyzing your health data...');

    try {
      // Delete old plan
      if (planId) {
        await this.screeningService.deletePlan(planId);
      }

      // Reset state
      this.plan.set(null);
      this.allTests.set([]);
      this.aiSummary.set(null);
      this.aiTierNotes.set(null);
      this.aiObservations.set(null);

      // Reload ALL health data (profile + biomarkers + medications + scores + targets + events)
      const data = await this.screeningDataService.gatherScreeningData();
      this.healthData.set(data);
      this.profile.set(data.fullProfile);

      // Generate new
      await this.generateNewPlan(data);
    } catch (err) {
      console.error('[ScreeningComponent] regenerate error:', err);
      this.notifications.error('Failed to regenerate plan');
      this.viewState.set('recommendations');
    }
  }

  goToProfile() {
    this.router.navigate(['/profile']);
  }
}
