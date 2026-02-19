import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { DiagnosticService } from './diagnostic.service';
import { TreatmentService } from './treatment.service';
import { MedicationsService } from './medications.service';
import { BodyCompositionService } from './body-composition.service';
import { ProfileService } from './profile.service';

// ============================
// Types
// ============================

export interface PubMedPaper {
  pmid: string;
  title: string;
  authors: string[];
  journal: string;
  year: string;
  abstract: string;
  doi: string | null;
  pub_type: string[];
  mesh_terms: string[];
}

export interface ResearchKeyFinding {
  finding: string;
  source_pmids: string[];
  study_type: string;
  sample_size: string;
  confidence: 'high' | 'moderate' | 'low';
}

export interface DosageInsight {
  substance: string;
  dosage_range: string;
  optimal_form: string;
  timing: string;
  duration: string;
  source_pmids: string[];
  indian_brands: string[];
}

export interface IndianStudy {
  finding: string;
  pmid: string;
  relevance: string;
}

export interface ResearchSynergy {
  items: string[];
  benefit: string;
  mechanism: string;
  source_pmids: string[];
}

export interface ResearchConflict {
  items: string[];
  risk: string;
  severity: 'high' | 'moderate' | 'low';
  source_pmids: string[];
}

export interface ResearchSource {
  pmid: string;
  title: string;
  authors: string;
  year: string;
  journal: string;
  relevance_score: number;
  study_type: string;
}

export interface ResearchSynthesis {
  summary: string;
  evidence_strength: 'strong' | 'moderate' | 'emerging' | 'traditional' | 'weak' | 'conflicting' | 'none';
  evidence_score: number;
  key_findings: ResearchKeyFinding[];
  dosage_insights: DosageInsight[];
  indian_studies: IndianStudy[];
  synergies: ResearchSynergy[];
  conflicts: ResearchConflict[];
  limitations: string[];
  sources: ResearchSource[];
  personalized_interpretation: string | null;
}

export interface ResearchResult {
  query: string;
  searchType: string;
  papers: PubMedPaper[];
  synthesis: ResearchSynthesis;
  papersFound: number;
  papersAnalyzed: number;
  modelUsed: string;
  costUsd: number;
  elapsedSeconds: number;
  createdAt: string;
  cached: boolean;
  id?: string;
}

export interface ResearchHistoryItem {
  id: string;
  query: string;
  search_type: string;
  papers_found: number;
  evidence_strength: string;
  created_at: string;
}

export interface SupplementInteraction {
  id: number;
  item_a: string;
  item_b: string;
  interaction_type: 'synergy' | 'conflict' | 'timing' | 'absorption' | 'caution';
  severity: 'critical' | 'warning' | 'info' | 'positive';
  description: string;
  mechanism: string | null;
  recommendation: string | null;
  evidence_level: string;
  source_references: string[];
}

export interface QuickResearchCard {
  title: string;
  query: string;
  searchType: string;
  icon: string;
  color: string;
  source: 'diagnosis' | 'treatment' | 'medication' | 'general';
}

export type SearchType = 'general' | 'supplement' | 'condition' | 'interaction' | 'lifestyle' | 'lab_test';

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class ResearchService {
  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
    private diagnosticService: DiagnosticService,
    private treatmentService: TreatmentService,
    private medicationsService: MedicationsService,
    private bodyCompositionService: BodyCompositionService,
    private profileService: ProfileService,
  ) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  // ============================
  // Main Research Method
  // ============================

  /**
   * Full research pipeline: check cache -> search PubMed -> AI synthesis -> cache result.
   */
  async research(
    query: string,
    searchType: SearchType = 'general',
    personalize: boolean = true,
  ): Promise<ResearchResult> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const normalizedQuery = this.normalizeQuery(query);

    // 1. Check cache (30-day TTL)
    const cached = await this.checkCache(userId, normalizedQuery);
    if (cached) {
      console.log('[ResearchService] Cache hit for:', normalizedQuery);
      return cached;
    }

    console.log('[ResearchService] Cache miss. Searching PubMed...');

    // 2. Search PubMed via edge function
    const searchResult = await this.searchPubMed(query, searchType);
    if (!searchResult.success) {
      throw new Error(searchResult.error || 'PubMed search failed');
    }

    const papers: PubMedPaper[] = searchResult.papers ?? [];

    // 3. Build patient context for personalization
    let patientContext: string | null = null;
    if (personalize && papers.length > 0) {
      patientContext = await this.buildPatientContext();
    }

    // 4. AI synthesis via edge function
    let synthesis: ResearchSynthesis;
    let modelUsed = '';
    let costUsd = 0;
    let synthesisElapsed = 0;

    if (papers.length > 0) {
      const synthResult = await this.synthesizeResearch(query, papers, patientContext, searchType);
      if (!synthResult.success) {
        throw new Error(synthResult.error || 'Research synthesis failed');
      }
      synthesis = synthResult.synthesis;
      modelUsed = synthResult.model_used ?? '';
      costUsd = synthResult.cost_usd ?? 0;
      synthesisElapsed = synthResult.elapsed_seconds ?? 0;
    } else {
      synthesis = {
        summary: 'No research papers were found for this query. Try different keywords or broaden your search.',
        evidence_strength: 'none',
        evidence_score: 0,
        key_findings: [],
        dosage_insights: [],
        indian_studies: [],
        synergies: [],
        conflicts: [],
        limitations: [],
        sources: [],
        personalized_interpretation: null,
      };
    }

    // 5. Cache result
    const result: ResearchResult = {
      query,
      searchType,
      papers,
      synthesis,
      papersFound: papers.length,
      papersAnalyzed: papers.filter(p => p.abstract).length,
      modelUsed,
      costUsd,
      elapsedSeconds: (searchResult.elapsed_seconds ?? 0) + synthesisElapsed,
      createdAt: new Date().toISOString(),
      cached: false,
    };

    const savedId = await this.cacheResult(userId, result, normalizedQuery);
    result.id = savedId ?? undefined;

    return result;
  }

  // ============================
  // Edge Function Calls
  // ============================

  private async searchPubMed(
    query: string,
    searchType: string,
  ): Promise<any> {
    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('search-pubmed', {
          body: { query, search_type: searchType, max_results: 15, years_back: 5 },
        });

      if (error) {
        console.error('[ResearchService] searchPubMed error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: false, error: 'Empty response' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[ResearchService] searchPubMed exception:', msg);
      return { success: false, error: msg };
    }
  }

  private async synthesizeResearch(
    query: string,
    papers: PubMedPaper[],
    patientContext: string | null,
    searchType: string,
  ): Promise<any> {
    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('synthesize-research', {
          body: {
            query,
            papers,
            patient_context: patientContext,
            search_type: searchType,
          },
        });

      if (error) {
        console.error('[ResearchService] synthesizeResearch error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: false, error: 'Empty response' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[ResearchService] synthesizeResearch exception:', msg);
      return { success: false, error: msg };
    }
  }

  // ============================
  // Caching
  // ============================

  private normalizeQuery(query: string): string {
    return query.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  private async checkCache(userId: string, normalizedQuery: string): Promise<ResearchResult | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const { data, error } = await this.supabase
      .from('research_queries')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('query_normalized', normalizedQuery)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;

    return {
      id: data.id,
      query: data.query,
      searchType: data.search_type,
      papers: data.pubmed_results ?? [],
      synthesis: data.ai_synthesis ?? {} as ResearchSynthesis,
      papersFound: data.papers_found,
      papersAnalyzed: data.papers_analyzed,
      modelUsed: data.model_used ?? '',
      costUsd: data.cost_usd ?? 0,
      elapsedSeconds: 0,
      createdAt: data.created_at,
      cached: true,
    };
  }

  private async cacheResult(
    userId: string,
    result: ResearchResult,
    normalizedQuery: string,
  ): Promise<string | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    try {
      const { data, error } = await this.supabase
        .from('research_queries')
        .insert({
          user_id: userId,
          profile_id: profileId,
          query: result.query,
          query_normalized: normalizedQuery,
          search_type: result.searchType,
          pubmed_results: result.papers,
          ai_synthesis: result.synthesis,
          papers_found: result.papersFound,
          papers_analyzed: result.papersAnalyzed,
          model_used: result.modelUsed,
          cost_usd: result.costUsd,
          personalized: !!result.synthesis.personalized_interpretation,
        })
        .select('id')
        .single();

      if (error) {
        console.warn('[ResearchService] cacheResult error:', error.message);
        return null;
      }

      return data?.id ?? null;
    } catch (err) {
      console.warn('[ResearchService] cacheResult exception:', err);
      return null;
    }
  }

  // ============================
  // Research History
  // ============================

  async getResearchHistory(limit: number = 20): Promise<ResearchHistoryItem[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('research_queries')
      .select('id, query, search_type, papers_found, ai_synthesis, created_at')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[ResearchService] getResearchHistory error:', error.message);
      return [];
    }

    return (data ?? []).map((item: any) => ({
      id: item.id,
      query: item.query,
      search_type: item.search_type,
      papers_found: item.papers_found,
      evidence_strength: item.ai_synthesis?.evidence_strength ?? 'none',
      created_at: item.created_at,
    }));
  }

  async getResearchById(id: string): Promise<ResearchResult | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('research_queries')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .single();

    if (error || !data) return null;

    return {
      id: data.id,
      query: data.query,
      searchType: data.search_type,
      papers: data.pubmed_results ?? [],
      synthesis: data.ai_synthesis ?? {} as ResearchSynthesis,
      papersFound: data.papers_found,
      papersAnalyzed: data.papers_analyzed,
      modelUsed: data.model_used ?? '',
      costUsd: data.cost_usd ?? 0,
      elapsedSeconds: 0,
      createdAt: data.created_at,
      cached: true,
    };
  }

  async deleteResearch(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('research_queries')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[ResearchService] deleteResearch error:', error.message);
    }
  }

  // ============================
  // Supplement Interactions
  // ============================

  async getSupplementInteractions(item?: string): Promise<SupplementInteraction[]> {
    let query = this.supabase
      .from('supplement_interactions')
      .select('*');

    if (item) {
      const lowerItem = item.toLowerCase();
      query = query.or(`item_a.ilike.%${lowerItem}%,item_b.ilike.%${lowerItem}%`);
    }

    const { data, error } = await query.order('severity', { ascending: true });

    if (error) {
      console.error('[ResearchService] getSupplementInteractions error:', error.message);
      return [];
    }

    return data ?? [];
  }

  async getAllInteractionItems(): Promise<string[]> {
    const { data, error } = await this.supabase
      .from('supplement_interactions')
      .select('item_a, item_b');

    if (error || !data) return [];

    const items = new Set<string>();
    for (const row of data) {
      items.add(row.item_a);
      items.add(row.item_b);
    }
    return Array.from(items).sort();
  }

  /**
   * Get interactions for a list of supplement names.
   * Returns grouped results: one entry per supplement with its matching interactions.
   */
  async getInteractionsForList(supplements: string[]): Promise<{ supplement: string; interactions: SupplementInteraction[] }[]> {
    if (supplements.length === 0) return [];

    const allInteractions = await this.getSupplementInteractions();
    const results: { supplement: string; interactions: SupplementInteraction[] }[] = [];

    for (const name of supplements) {
      const lower = name.toLowerCase();
      const matching = allInteractions.filter(
        i => i.item_a.toLowerCase().includes(lower) || i.item_b.toLowerCase().includes(lower)
      );
      results.push({ supplement: name, interactions: matching });
    }

    return results;
  }

  // ============================
  // Quick Research Cards
  // ============================

  async getQuickResearchCards(): Promise<QuickResearchCard[]> {
    const cards: QuickResearchCard[] = [];

    try {
      // Load data in parallel
      const [latestReport, treatmentPlans, medications] = await Promise.all([
        this.diagnosticService.getLatestDiagnosticReport().catch(() => null),
        this.treatmentService.loadTreatmentPlans().catch(() => []),
        this.medicationsService.loadCurrentMedications().catch(() => []),
      ]);

      // Cards from diagnosis findings
      if (latestReport?.status === 'completed') {
        const d2Report = latestReport as any;
        const concerns = d2Report.d2_cmo_summary?.primary_concerns ?? [];
        for (const concern of concerns.slice(0, 3)) {
          cards.push({
            title: concern.condition,
            query: `${concern.condition} treatment evidence latest research`,
            searchType: 'condition',
            icon: '🔬',
            color: 'blue',
            source: 'diagnosis',
          });
        }
      }

      // Cards from treatment supplements
      const latestPlan = treatmentPlans.find((p: any) => p.status === 'completed');
      if (latestPlan) {
        const finalPlan = (latestPlan as any).final_plan;
        if (finalPlan?.findings_treated) {
          for (const finding of finalPlan.findings_treated.slice(0, 3)) {
            for (const supp of (finding.supplements ?? []).slice(0, 1)) {
              const suppName = supp.generic || supp.name;
              cards.push({
                title: `${suppName} for ${finding.finding}`,
                query: `${suppName} ${finding.finding} efficacy dosage evidence`,
                searchType: 'supplement',
                icon: '💊',
                color: 'green',
                source: 'treatment',
              });
            }
          }
        }
      }

      // Cards from current medications
      for (const med of medications.slice(0, 2)) {
        const name = med.generic_name || med.medication_name;
        cards.push({
          title: `${med.medication_name} latest research`,
          query: `${name} efficacy side effects latest evidence`,
          searchType: 'general',
          icon: '💉',
          color: 'purple',
          source: 'medication',
        });
      }

      // Always add general health cards if we have few cards
      if (cards.length < 3) {
        cards.push(
          {
            title: 'Vitamin D deficiency in India',
            query: 'vitamin D deficiency India prevalence supplementation',
            searchType: 'supplement',
            icon: '☀️',
            color: 'amber',
            source: 'general',
          },
          {
            title: 'Preventive health screening',
            query: 'preventive health screening adults India guidelines',
            searchType: 'general',
            icon: '🏥',
            color: 'blue',
            source: 'general',
          },
        );
      }
    } catch (err) {
      console.warn('[ResearchService] getQuickResearchCards error:', err);
      // Return default cards on error
      cards.push(
        {
          title: 'Vitamin D deficiency in India',
          query: 'vitamin D deficiency India prevalence supplementation',
          searchType: 'supplement',
          icon: '☀️',
          color: 'amber',
          source: 'general',
        },
        {
          title: 'HbA1c and diabetes prevention',
          query: 'HbA1c prediabetes prevention lifestyle intervention',
          searchType: 'condition',
          icon: '🩸',
          color: 'red',
          source: 'general',
        },
        {
          title: 'Omega-3 cardiovascular benefits',
          query: 'omega-3 fatty acids cardiovascular health evidence',
          searchType: 'supplement',
          icon: '🐟',
          color: 'blue',
          source: 'general',
        },
      );
    }

    // Deduplicate by query
    const seen = new Set<string>();
    return cards.filter(c => {
      const key = c.query.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 8);
  }

  // ============================
  // Patient Context Builder
  // ============================

  private async buildPatientContext(): Promise<string | null> {
    try {
      const parts: string[] = [];

      // Load in parallel
      const [profile, conditions, familyMembers, diagnosticContext, medications, bodyCompSummary] = await Promise.all([
        this.profileService.loadProfile().catch(() => null),
        this.profileService.loadConditions().catch(() => []),
        this.profileService.loadFamilyMembers().catch(() => []),
        this.diagnosticService.buildDiagnosticContext().catch(() => ''),
        this.medicationsService.buildMedicationsContext().catch(() => ''),
        this.bodyCompositionService.getHealthSummary().catch(() => null),
      ]);

      // Profile basics
      if (profile) {
        const age = profile.date_of_birth
          ? Math.floor((Date.now() - new Date(profile.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
          : null;
        parts.push(`Patient: ${age ? `${age}y` : 'Unknown age'} ${profile.sex || 'Unknown sex'}`);
      }
      if (conditions.length > 0) {
        parts.push(`Conditions: ${conditions.map((c: any) => c.condition_name).join(', ')}`);
      }
      if (familyMembers.length > 0) {
        const famConditions = familyMembers
          .filter((m: any) => m.conditions?.length)
          .map((m: any) => `${m.relation}: ${m.conditions.map((c: any) => c.condition_name).join(', ')}`)
          .join('; ');
        if (famConditions) {
          parts.push(`Family history: ${famConditions}`);
        }
      }

      // Diagnosis findings (brief)
      if (diagnosticContext) {
        // Extract just the primary concerns
        const lines = diagnosticContext.split('\n').filter((l: string) => l.startsWith('- **'));
        if (lines.length > 0) {
          parts.push(`Diagnosis findings: ${lines.map((l: string) => l.replace(/\*\*/g, '').replace(/^- /, '')).join('; ')}`);
        }
      }

      // Medications (brief)
      if (medications && medications !== 'CURRENT MEDICATIONS: None') {
        parts.push(medications.split('\n').slice(0, 6).join('\n'));
      }

      // Body composition (brief)
      if (bodyCompSummary?.latest_entry) {
        const e = bodyCompSummary.latest_entry;
        const bmi = e.bmi ? `BMI ${e.bmi}` : '';
        const bf = e.body_fat_percent ? `Body fat ${e.body_fat_percent}%` : '';
        const vf = e.visceral_fat_level ? `Visceral fat ${e.visceral_fat_level}` : '';
        parts.push(`Body composition: ${[bmi, bf, vf].filter(Boolean).join(', ')}`);
      }

      const context = parts.join('\n');
      return context.length > 50 ? context : null;
    } catch (err) {
      console.warn('[ResearchService] buildPatientContext error:', err);
      return null;
    }
  }
}
