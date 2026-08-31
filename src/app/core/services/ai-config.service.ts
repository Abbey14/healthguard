// ============================
// AI Configuration Service
// Manages API keys, model registry, function mapping, cost tracking
// ============================

import { Injectable, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { NotificationService } from './notification.service';
import { todayIST } from '../../shared/utils/date.utils';

// ============================
// Static function definitions
// ============================

export const AI_FUNCTIONS: AIFunctionDef[] = [
  // Reasoning (complex analysis) — Opus 4.6 for critical medical decisions, Sonnet 4.5 for quality reasoning
  { name: 'report_analysis', label: 'Blood Report Analysis', description: 'Extracts biomarkers from lab reports', icon: '\uD83D\uDCCA', category: 'reasoning', defaultModel: 'google/gemini-3.1-pro-preview', defaultRoute: 'google_ai' },
  { name: 'diagnosis', label: 'Diagnosis Engine', description: 'Specialist agent analysis from biomarkers', icon: '\uD83D\uDD0D', category: 'reasoning', defaultModel: 'anthropic/claude-opus-5', defaultRoute: 'anthropic_direct' },
  { name: 'treatment', label: 'Treatment Planning', description: 'Generates treatment recommendations', icon: '\uD83D\uDCCB', category: 'reasoning', defaultModel: 'anthropic/claude-opus-5', defaultRoute: 'anthropic_direct' },
  { name: 'medication_review', label: 'Medication Review', description: 'Checks drug interactions and timing', icon: '\uD83D\uDC8A', category: 'reasoning', defaultModel: 'anthropic/claude-sonnet-5', defaultRoute: 'anthropic_direct' },
  { name: 'lifestyle_insights', label: 'Lifestyle Insights', description: 'Weekly/monthly health correlations', icon: '\uD83D\uDCC8', category: 'reasoning', defaultModel: 'anthropic/claude-sonnet-5', defaultRoute: 'anthropic_direct' },
  { name: 'trend_analysis', label: 'Trend Analysis', description: 'Longitudinal biomarker pattern detection', icon: '\uD83D\uDCC9', category: 'reasoning', defaultModel: 'anthropic/claude-sonnet-5', defaultRoute: 'anthropic_direct' },

  // Fast (high-volume, simpler tasks) — Sonnet 4.5 for chat, Gemini 3 Flash for extraction tasks
  { name: 'health_chat', label: 'Health Chat (Dr. Arjun)', description: 'Conversational health Q&A', icon: '\uD83D\uDCAC', category: 'fast', defaultModel: 'anthropic/claude-sonnet-5', defaultRoute: 'anthropic_direct' },
  { name: 'diary_processing', label: 'Diary Processing', description: 'Extracts meals/activities from diary text', icon: '\uD83D\uDCDD', category: 'fast', defaultModel: 'google/gemini-3.7-flash', defaultRoute: 'google_ai' },
  { name: 'checklist_gen', label: 'Checklist Generation', description: 'Converts treatment plans to daily checklists', icon: '\u2705', category: 'fast', defaultModel: 'google/gemini-3.7-flash', defaultRoute: 'google_ai' },
  { name: 'pattern_learning', label: 'Pattern Learning', description: 'Learns quick-tap patterns from history', icon: '\u26A1', category: 'fast', defaultModel: 'google/gemini-3.7-flash', defaultRoute: 'google_ai' },

  // Vision (image analysis) — Gemini 3 Flash for photos, Sonnet 4.5 for detailed report extraction
  { name: 'photo_classification', label: 'Photo Classification', description: 'Identifies medicine/food/report from photo', icon: '\uD83D\uDCF8', category: 'vision', defaultModel: 'google/gemini-3.7-flash', defaultRoute: 'google_ai' },
  { name: 'medicine_id', label: 'Medicine Identification', description: 'Reads medicine name from photo', icon: '\uD83D\uDC8A', category: 'vision', defaultModel: 'google/gemini-3.7-flash', defaultRoute: 'google_ai' },
  { name: 'body_composition', label: 'Body Comp Extraction', description: 'Reads InBody/Tanita/scale reports', icon: '\u2696\uFE0F', category: 'vision', defaultModel: 'anthropic/claude-sonnet-5', defaultRoute: 'anthropic_direct' },
];

// ============================
// Interfaces
// ============================

export interface AIFunctionDef {
  name: string;
  label: string;
  description: string;
  icon: string;
  category: 'reasoning' | 'fast' | 'vision';
  defaultModel: string;
  defaultRoute: string;
}

export interface ModelInfo {
  model_id: string;
  model_name: string;
  provider: string;
  provider_route: string;
  cost_input_per_m: number | null;
  cost_output_per_m: number | null;
  context_window: number | null;
  supports_vision: boolean;
  supports_tools: boolean;
}

export interface SelectedModel extends ModelInfo {
  is_active: boolean;
  model_tier: string;
}

export interface FunctionMapping {
  function_name: string;
  label: string;
  description: string;
  icon: string;
  category: 'reasoning' | 'fast' | 'vision';
  model_id: string;
  provider_route: string;
  default_model_id: string;
  default_provider_route: string;
}

export interface UsageSummary {
  total_cost_today: number;
  total_cost_7d: number;
  total_cost_30d: number;
  total_calls_today: number;
  total_calls_30d: number;
}

export interface FunctionUsage {
  function_name: string;
  total_cost: number;
  total_calls: number;
  avg_cost: number;
  avg_latency_ms: number;
}

export interface ModelUsage {
  model_id: string;
  total_cost: number;
  total_calls: number;
  total_input_tokens: number;
  total_output_tokens: number;
}

export interface DailyUsage {
  date: string;
  total_cost: number;
  total_calls: number;
}

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class AIConfigService {

  // Models state
  availableModels = signal<ModelInfo[]>([]);
  selectedModels = signal<SelectedModel[]>([]);
  fetchingModels = signal(false);

  // Function mapping state
  functionMappings = signal<FunctionMapping[]>([]);

  // Cost tracking state
  usageSummary = signal<UsageSummary | null>(null);
  usageByFunction = signal<FunctionUsage[]>([]);
  usageByModel = signal<ModelUsage[]>([]);
  dailyUsage = signal<DailyUsage[]>([]);
  loadingUsage = signal(false);

  constructor(
    private supabase: SupabaseService,
    private toast: NotificationService,
  ) {}

  private async getUserId(): Promise<string | null> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? null;
  }

  // ============ MODELS ============

  async fetchAvailableModels(googleAiKey: string | null, openaiKey: string | null): Promise<void> {
    this.fetchingModels.set(true);
    const allModels: ModelInfo[] = [];

    try {
      // Fetch from Google AI
      if (googleAiKey) {
        try {
          const { data } = await this.supabase.functions().invoke('test-api-key', {
            body: { action: 'fetch_models', provider: 'google_ai', api_key: googleAiKey },
          });
          if (data?.models) allModels.push(...data.models);
        } catch (e) {
          console.warn('[AIConfig] Google AI model fetch failed:', e);
        }
      }

      // Fetch from OpenAI
      if (openaiKey) {
        try {
          const { data } = await this.supabase.functions().invoke('test-api-key', {
            body: { action: 'fetch_models', provider: 'openai', api_key: openaiKey },
          });
          if (data?.models) allModels.push(...data.models);
        } catch (e) {
          console.warn('[AIConfig] OpenAI model fetch failed:', e);
        }
      }

      this.availableModels.set(allModels);
      this.toast.success(`Found ${allModels.length} models`);
    } catch (err: any) {
      this.toast.error('Failed to fetch models');
    } finally {
      this.fetchingModels.set(false);
    }
  }

  async loadSelectedModels(): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    const { data } = await this.supabase
      .from('user_selected_models')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('model_name');

    this.selectedModels.set(data || []);
  }

  async toggleModelSelection(model: ModelInfo, selected: boolean): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    if (selected) {
      await this.supabase
        .from('user_selected_models')
        .upsert({
          user_id: userId,
          model_id: model.model_id,
          model_name: model.model_name,
          provider: model.provider,
          provider_route: model.provider_route,
          cost_input_per_m: model.cost_input_per_m,
          cost_output_per_m: model.cost_output_per_m,
          context_window: model.context_window,
          supports_vision: model.supports_vision,
          supports_tools: model.supports_tools,
          is_active: true,
        }, { onConflict: 'user_id,model_id' });
    } else {
      await this.supabase
        .from('user_selected_models')
        .update({ is_active: false })
        .eq('user_id', userId)
        .eq('model_id', model.model_id);
    }

    await this.loadSelectedModels();
  }

  isModelSelected(model: ModelInfo): boolean {
    return this.selectedModels().some(
      sm => sm.model_id === model.model_id && sm.provider_route === model.provider_route && sm.is_active,
    );
  }

  // ============ FUNCTION MAPPING ============

  async loadFunctionMappings(): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    const { data } = await this.supabase
      .from('user_model_preferences')
      .select('*')
      .eq('user_id', userId);

    const prefsMap = new Map((data || []).map((p: any) => [p.function_name, p]));

    const mappings: FunctionMapping[] = AI_FUNCTIONS.map(fn => {
      const pref = prefsMap.get(fn.name);
      return {
        function_name: fn.name,
        label: fn.label,
        description: fn.description,
        icon: fn.icon,
        category: fn.category,
        model_id: pref?.model_id || fn.defaultModel,
        provider_route: pref?.provider_route || fn.defaultRoute,
        default_model_id: fn.defaultModel,
        default_provider_route: fn.defaultRoute,
      };
    });

    this.functionMappings.set(mappings);
  }

  async updateFunctionModel(functionName: string, modelId: string, providerRoute: string): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    await this.supabase
      .from('user_model_preferences')
      .upsert({
        user_id: userId,
        function_name: functionName,
        model_id: modelId,
        provider_route: providerRoute,
      }, { onConflict: 'user_id,function_name' });

    this.functionMappings.update(mappings =>
      mappings.map(m => m.function_name === functionName ? { ...m, model_id: modelId, provider_route: providerRoute } : m),
    );

    const shortModel = modelId.split('/').pop() || modelId;
    this.toast.success(`Updated \u2192 ${shortModel}`);
  }

  async resetToDefaults(): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    await this.supabase
      .from('user_model_preferences')
      .delete()
      .eq('user_id', userId);

    await this.loadFunctionMappings();
    this.toast.success('Reset all functions to default models');
  }

  // ============ COST TRACKING ============

  async loadUsageData(days: number = 30): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    this.loadingUsage.set(true);
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      const startStr = startDate.toISOString();

      const today = todayIST();
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const sevenDaysStr = sevenDaysAgo.toISOString();

      const { data: usage } = await this.supabase
        .from('ai_usage_log')
        .select('*')
        .eq('user_id', userId)
        .gte('created_at', startStr)
        .order('created_at', { ascending: false });

      const allUsage = usage || [];

      // Summary
      const todayUsage = allUsage.filter((u: any) => u.created_at?.split('T')[0] === today);
      const weekUsage = allUsage.filter((u: any) => u.created_at >= sevenDaysStr);

      this.usageSummary.set({
        total_cost_today: todayUsage.reduce((sum: number, u: any) => sum + (u.cost_usd || 0), 0),
        total_cost_7d: weekUsage.reduce((sum: number, u: any) => sum + (u.cost_usd || 0), 0),
        total_cost_30d: allUsage.reduce((sum: number, u: any) => sum + (u.cost_usd || 0), 0),
        total_calls_today: todayUsage.length,
        total_calls_30d: allUsage.length,
      });

      // By function
      const byFunction = new Map<string, { cost: number; calls: number; latency: number }>();
      for (const u of allUsage) {
        const fn = u.function_name;
        if (!byFunction.has(fn)) byFunction.set(fn, { cost: 0, calls: 0, latency: 0 });
        const f = byFunction.get(fn)!;
        f.cost += u.cost_usd || 0;
        f.calls += 1;
        f.latency += u.latency_ms || 0;
      }
      this.usageByFunction.set([...byFunction.entries()].map(([fn, d]) => ({
        function_name: fn,
        total_cost: d.cost,
        total_calls: d.calls,
        avg_cost: d.calls > 0 ? d.cost / d.calls : 0,
        avg_latency_ms: d.calls > 0 ? d.latency / d.calls : 0,
      })).sort((a, b) => b.total_cost - a.total_cost));

      // By model
      const byModel = new Map<string, { cost: number; calls: number; input: number; output: number }>();
      for (const u of allUsage) {
        const m = u.model_id;
        if (!byModel.has(m)) byModel.set(m, { cost: 0, calls: 0, input: 0, output: 0 });
        const d = byModel.get(m)!;
        d.cost += u.cost_usd || 0;
        d.calls += 1;
        d.input += u.input_tokens || 0;
        d.output += u.output_tokens || 0;
      }
      this.usageByModel.set([...byModel.entries()].map(([m, d]) => ({
        model_id: m,
        total_cost: d.cost,
        total_calls: d.calls,
        total_input_tokens: d.input,
        total_output_tokens: d.output,
      })).sort((a, b) => b.total_cost - a.total_cost));

      // Daily usage (for sparkline)
      const byDay = new Map<string, { cost: number; calls: number }>();
      for (const u of allUsage) {
        const day = u.created_at?.split('T')[0];
        if (!day) continue;
        if (!byDay.has(day)) byDay.set(day, { cost: 0, calls: 0 });
        const d = byDay.get(day)!;
        d.cost += u.cost_usd || 0;
        d.calls += 1;
      }

      const dailyArr: DailyUsage[] = [];
      for (let i = 0; i < days; i++) {
        const d = new Date();
        d.setDate(d.getDate() - (days - 1 - i));
        const dateStr = d.toISOString().split('T')[0];
        const dayData = byDay.get(dateStr);
        dailyArr.push({
          date: dateStr,
          total_cost: dayData?.cost || 0,
          total_calls: dayData?.calls || 0,
        });
      }
      this.dailyUsage.set(dailyArr);

    } catch (err) {
      console.error('[AIConfig] Failed to load usage data:', err);
    } finally {
      this.loadingUsage.set(false);
    }
  }
}
