// ============================
// Feature Modules Service
// Central service to enable/disable feature modules per user
// Disabled modules disappear from sidebar, bottom nav, dashboard, and route guard
// ============================

import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';

// ============================
// Interfaces
// ============================

export interface FeatureModules {
  medical_records: boolean;
  samsung_health: boolean;
  cgm_glucose: boolean;
  lifestyle_diary: boolean;
  body_composition: boolean;
  womens_health: boolean;
  medications: boolean;
  daily_checklist: boolean;
  my_routine: boolean;
  ai_diagnosis: boolean;
  treatment_plans: boolean;
  chat_doctor: boolean;
  screening_tests: boolean;
  research_radar: boolean;
  medicine_database: boolean;
  gamification: boolean;
  export_report: boolean;
}

export interface ModuleInfo {
  key: keyof FeatureModules;
  label: string;
  icon: string;
  description: string;
  group: 'data_sources' | 'daily_tracking' | 'ai_analysis' | 'extras';
  dependencies?: (keyof FeatureModules)[];
  dependents?: (keyof FeatureModules)[];
  impactNote?: string;
  routes: string[];
}

// ============================
// Module Registry
// ============================

export const MODULE_REGISTRY: ModuleInfo[] = [
  // DATA SOURCES
  {
    key: 'medical_records',
    label: 'Medical Records & Biomarkers',
    icon: '\uD83D\uDD2C',
    description: 'Upload blood reports, track biomarkers, view test history',
    group: 'data_sources',
    impactNote: 'AI Diagnosis and Health Score will have limited data without biomarkers',
    routes: ['/records', '/my-health-data'],
  },
  {
    key: 'samsung_health',
    label: 'Samsung Health / Wearables',
    icon: '\u231A',
    description: 'Import sleep, activity, stress, HRV, SpO2 data from Samsung Health',
    group: 'data_sources',
    impactNote: 'Health Score loses wearable metrics. Routine loses auto-populate from wearable data.',
    routes: ['/samsung-health', '/samsung-import', '/wearable-data'],
  },
  {
    key: 'cgm_glucose',
    label: 'CGM / Glucose Monitoring',
    icon: '\uD83E\uDE78',
    description: 'Import CGM data, track glucose trends, AI glucose coaching',
    group: 'data_sources',
    impactNote: 'Glucose dashboard, meal-glucose correlations, and AI glucose coach will be hidden',
    routes: ['/glucose'],
  },
  {
    key: 'lifestyle_diary',
    label: 'Lifestyle Diary',
    icon: '\uD83D\uDCDD',
    description: 'Track meals, drinks, supplements, exercise, symptoms, and custom meals',
    group: 'data_sources',
    impactNote: 'AI insights lose meal/exercise data. CGM meal correlation disabled. Routine loses diary auto-populate.',
    routes: ['/diary'],
  },
  {
    key: 'body_composition',
    label: 'Body Composition',
    icon: '\uD83D\uDCCF',
    description: 'Track body fat, muscle mass, BMI from InBody scans or manual entry',
    group: 'data_sources',
    impactNote: 'Health Score body pillar loses body fat and muscle data',
    routes: ['/body-composition'],
  },
  {
    key: 'womens_health',
    label: "Women's Health",
    icon: '\uD83C\uDF38',
    description: 'Menstrual cycle tracking, predictions, perimenopause assessment',
    group: 'data_sources',
    impactNote: 'Cycle-aware scoring and AI insights will be disabled',
    routes: ['/womens-health'],
  },

  // DAILY TRACKING
  {
    key: 'medications',
    label: 'Medications Tracker',
    icon: '\uD83D\uDC8A',
    description: 'Track medications, adherence, drug interactions, AI medication reviews',
    group: 'daily_tracking',
    impactNote: 'Checklist loses medication items. Drug interaction checking disabled.',
    dependents: ['daily_checklist'],
    routes: ['/medications'],
  },
  {
    key: 'daily_checklist',
    label: 'Daily Checklist',
    icon: '\u2705',
    description: 'AI-generated daily tasks from treatment plans, medications, and routine',
    group: 'daily_tracking',
    routes: ['/checklist'],
  },
  {
    key: 'my_routine',
    label: 'My Routine',
    icon: '\uD83D\uDD04',
    description: 'Daily routine blueprint, check-in tracking, AI routine review',
    group: 'daily_tracking',
    routes: ['/my-routine'],
  },

  // AI & ANALYSIS
  {
    key: 'ai_diagnosis',
    label: 'AI Diagnosis',
    icon: '\uD83E\uDE7A',
    description: 'Multi-agent AI diagnostic engine with specialist analysis',
    group: 'ai_analysis',
    dependents: ['treatment_plans'],
    routes: ['/diagnosis'],
  },
  {
    key: 'treatment_plans',
    label: 'Treatment Plans',
    icon: '\uD83C\uDFE5',
    description: 'AI-generated treatment recommendations with supplement-first approach',
    group: 'ai_analysis',
    dependencies: ['ai_diagnosis'],
    impactNote: 'Requires AI Diagnosis to generate treatment plans',
    routes: ['/treatment'],
  },
  {
    key: 'chat_doctor',
    label: 'Chat with Doctor',
    icon: '\uD83D\uDCAC',
    description: 'AI doctor chat with voice, camera, and full health context',
    group: 'ai_analysis',
    routes: ['/chat'],
  },
  {
    key: 'screening_tests',
    label: 'Screening Tests',
    icon: '\uD83D\uDD0D',
    description: 'Personalized screening test recommendations based on your profile',
    group: 'ai_analysis',
    routes: ['/screening'],
  },
  {
    key: 'research_radar',
    label: 'Research Radar',
    icon: '\uD83D\uDCDA',
    description: 'Search PubMed for health research with AI synthesis',
    group: 'ai_analysis',
    routes: ['/research'],
  },

  // EXTRAS
  {
    key: 'medicine_database',
    label: 'Medicine Database',
    icon: '\uD83D\uDC89',
    description: 'Search medicines, identify pills by photo, salt compositions',
    group: 'extras',
    routes: ['/medicine-database'],
  },
  {
    key: 'gamification',
    label: 'Achievements & Streaks',
    icon: '\uD83C\uDFC6',
    description: 'Earn badges, track streaks, celebrate health milestones',
    group: 'extras',
    routes: ['/achievements'],
  },
  {
    key: 'export_report',
    label: 'Export Report',
    icon: '\uD83D\uDCE4',
    description: 'Export health data as PDF or CSV for your doctor',
    group: 'extras',
    routes: ['/export'],
  },
];

// Route-to-module mapping for guards and nav filtering
export const ROUTE_TO_MODULE: Record<string, keyof FeatureModules> = {
  '/records': 'medical_records',
  '/my-health-data': 'medical_records',
  '/samsung-health': 'samsung_health',
  '/samsung-import': 'samsung_health',
  '/wearable-data': 'samsung_health',
  '/glucose': 'cgm_glucose',
  '/diary': 'lifestyle_diary',
  '/body-composition': 'body_composition',
  '/womens-health': 'womens_health',
  '/medications': 'medications',
  '/checklist': 'daily_checklist',
  '/my-routine': 'my_routine',
  '/diagnosis': 'ai_diagnosis',
  '/treatment': 'treatment_plans',
  '/chat': 'chat_doctor',
  '/screening': 'screening_tests',
  '/research': 'research_radar',
  '/medicine-database': 'medicine_database',
  '/achievements': 'gamification',
  '/export': 'export_report',
};

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class FeatureModulesService {
  private supabase = inject(SupabaseService);
  private healthProfileService = inject(HealthProfileService);

  // Signal holding current module states
  modules = signal<FeatureModules>(this.getDefaults());

  // Track if loaded
  initialized = signal(false);

  // Check if specific module is enabled
  isEnabled(key: keyof FeatureModules): boolean {
    return this.modules()[key] ?? true;
  }

  // Computed: get all enabled route paths (for route guard)
  enabledRoutes = computed(() => {
    const m = this.modules();
    const enabled = new Set<string>();
    for (const mod of MODULE_REGISTRY) {
      if (m[mod.key]) {
        mod.routes.forEach(r => enabled.add(r));
      }
    }
    return enabled;
  });

  // Load from database
  async loadModules(): Promise<void> {
    try {
      const { data: session } = await this.supabase.getSession();
      const userId = session.session?.user?.id;
      if (!userId) return;

      const { data } = await this.supabase
        .from('user_settings')
        .select('feature_modules')
        .eq('user_id', userId)
        .maybeSingle();

      if (data?.feature_modules) {
        this.modules.set({ ...this.getDefaults(), ...data.feature_modules });
      }

      // Sync womens_health with existing cycle_tracking_enabled flag
      const profile = this.healthProfileService.activeProfile();
      if (profile?.cycle_tracking_enabled) {
        this.modules.update(m => ({ ...m, womens_health: true }));
      }
    } catch (err) {
      console.warn('[FeatureModulesService] loadModules error:', err);
    } finally {
      this.initialized.set(true);
    }
  }

  // Save to database
  async saveModules(modules: FeatureModules): Promise<void> {
    // Enforce dependencies before saving
    const enforced = this.enforceDependencies(modules);
    this.modules.set(enforced);

    try {
      const { data: session } = await this.supabase.getSession();
      const userId = session.session?.user?.id;
      if (!userId) return;

      await this.supabase
        .from('user_settings')
        .upsert({
          user_id: userId,
          feature_modules: enforced,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });

      // Sync womens_health back to cycle_tracking_enabled for backward compat
      const profileId = this.healthProfileService.activeProfileId();
      if (profileId) {
        await this.supabase
          .from('health_profiles')
          .update({ cycle_tracking_enabled: enforced.womens_health })
          .eq('id', profileId);

        // Refresh profile to update cycle_tracking_enabled in memory
        this.healthProfileService.initialize().catch(() => {});
      }
    } catch (err) {
      console.error('[FeatureModulesService] saveModules error:', err);
    }
  }

  // Toggle a single module
  async toggleModule(key: keyof FeatureModules, enabled: boolean): Promise<void> {
    const updated = { ...this.modules(), [key]: enabled };
    await this.saveModules(updated);
  }

  // Enforce dependency rules
  enforceDependencies(modules: FeatureModules): FeatureModules {
    const result = { ...modules };

    // If ai_diagnosis is OFF -> treatment_plans must be OFF
    if (!result.ai_diagnosis) {
      result.treatment_plans = false;
    }

    return result;
  }

  // Get default module states
  getDefaults(): FeatureModules {
    return {
      medical_records: true,
      samsung_health: true,
      cgm_glucose: true,
      lifestyle_diary: true,
      body_composition: true,
      womens_health: false, // gated by cycle_tracking_enabled
      medications: true,
      daily_checklist: true,
      my_routine: true,
      ai_diagnosis: true,
      treatment_plans: true,
      chat_doctor: true,
      screening_tests: true,
      research_radar: true,
      medicine_database: true,
      gamification: true,
      export_report: true,
    };
  }

  // Get registry for settings UI
  getModuleRegistry(): ModuleInfo[] {
    return MODULE_REGISTRY;
  }

  // Get modules grouped for settings UI
  getGroupedModules(): { group: string; label: string; icon: string; modules: ModuleInfo[] }[] {
    return [
      { group: 'data_sources', label: 'Data Sources', icon: '\uD83D\uDCCA', modules: MODULE_REGISTRY.filter(m => m.group === 'data_sources') },
      { group: 'daily_tracking', label: 'Daily Tracking', icon: '\uD83D\uDC8A', modules: MODULE_REGISTRY.filter(m => m.group === 'daily_tracking') },
      { group: 'ai_analysis', label: 'AI & Analysis', icon: '\uD83E\uDDE0', modules: MODULE_REGISTRY.filter(m => m.group === 'ai_analysis') },
      { group: 'extras', label: 'Extras', icon: '\uD83D\uDCE6', modules: MODULE_REGISTRY.filter(m => m.group === 'extras') },
    ];
  }

  // Helper: get label for a module key
  getModuleLabel(key: keyof FeatureModules): string {
    return MODULE_REGISTRY.find(m => m.key === key)?.label ?? key;
  }
}
