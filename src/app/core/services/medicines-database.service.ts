import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import {
  Medicine,
  SaltInfo,
  SaltInteractionResult,
  DuplicateSaltWarning,
  MedicineIdentificationResult,
  formatComposition,
} from '../models/medicine.model';
import { MedicationRecord } from '../models/medication.model';

@Injectable({ providedIn: 'root' })
export class MedicinesDatabaseService {

  constructor(private supabase: SupabaseService) {}

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  // ============================
  // Search & Lookup
  // ============================

  /**
   * Search medicines by brand name, generic salt names, or aliases.
   * Uses the search_medicines PostgreSQL function for comprehensive matching.
   */
  async searchMedicines(term: string, limit = 20): Promise<Medicine[]> {
    if (!term || term.trim().length < 2) return [];

    const { data, error } = await this.supabase
      .from('medicines')
      .select('*')
      .or(
        `brand_name.ilike.%${term}%`
      )
      .order('brand_name')
      .limit(limit);

    if (error) {
      console.error('[MedicinesDB] Search error:', error.message);

      // Fallback: try RPC if available
      try {
        const rpcResult = await (this.supabase as any).client?.rpc('search_medicines', {
          search_term: term,
          result_limit: limit,
        });
        if (rpcResult?.data) return rpcResult.data;
      } catch {
        // ignore RPC fallback failure
      }

      return [];
    }

    // Also search by salt name and aliases client-side if needed
    // (the SQL ilike on brand_name is the primary search)
    const results = data ?? [];

    // If few results, also search by salt names
    if (results.length < limit) {
      const { data: saltData } = await this.supabase
        .from('medicines')
        .select('*')
        .not('id', 'in', `(${results.map(r => r.id).join(',')})`)
        .limit(limit - results.length);

      if (saltData) {
        const termLower = term.toLowerCase();
        const saltMatches = saltData.filter((m: Medicine) => {
          // Check generic composition
          const compositionMatch = m.generic_composition?.some(
            (c: any) => c.salt?.toLowerCase().includes(termLower)
          );
          // Check aliases
          const aliasMatch = (m.aliases as string[])?.some(
            (a: string) => a.toLowerCase().includes(termLower)
          );
          return compositionMatch || aliasMatch;
        });
        results.push(...saltMatches);
      }
    }

    // Sort: exact match first, starts-with second, contains third
    const termLower = term.toLowerCase();
    results.sort((a, b) => {
      const aExact = a.brand_name.toLowerCase() === termLower ? 0 : 1;
      const bExact = b.brand_name.toLowerCase() === termLower ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const aStarts = a.brand_name.toLowerCase().startsWith(termLower) ? 0 : 1;
      const bStarts = b.brand_name.toLowerCase().startsWith(termLower) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;

      return a.brand_name.localeCompare(b.brand_name);
    });

    return results.slice(0, limit);
  }

  /**
   * Get a single medicine by ID.
   */
  async getMedicine(id: string): Promise<Medicine | null> {
    const { data, error } = await this.supabase
      .from('medicines')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('[MedicinesDB] getMedicine error:', error.message);
      return null;
    }
    return data;
  }

  /**
   * Find medicine by exact brand name match (case-insensitive).
   */
  async findByBrandName(name: string): Promise<Medicine | null> {
    const { data, error } = await this.supabase
      .from('medicines')
      .select('*')
      .ilike('brand_name', name)
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[MedicinesDB] findByBrandName error:', error.message);
      return null;
    }
    return data;
  }

  /**
   * Batch fetch medicines by IDs.
   */
  async getMedicinesForIds(ids: string[]): Promise<Map<string, Medicine>> {
    const map = new Map<string, Medicine>();
    if (!ids.length) return map;

    const uniqueIds = [...new Set(ids.filter(Boolean))];
    if (!uniqueIds.length) return map;

    const { data, error } = await this.supabase
      .from('medicines')
      .select('*')
      .in('id', uniqueIds);

    if (error) {
      console.error('[MedicinesDB] getMedicinesForIds error:', error.message);
      return map;
    }

    for (const med of data ?? []) {
      map.set(med.id, med);
    }
    return map;
  }

  // ============================
  // Camera Identification
  // ============================

  /**
   * Upload a medicine photo to Supabase Storage.
   * Returns the storage path.
   */
  async uploadMedicinePhoto(file: File): Promise<string> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const sanitized = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniqueId = crypto.randomUUID().substring(0, 8);
    const storagePath = `${userId}/medicine-photos/${uniqueId}-${sanitized}`;

    const { error } = await this.supabase
      .storage('medical-records')
      .upload(storagePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      console.error('[MedicinesDB] Upload error:', error.message);
      throw error;
    }

    return storagePath;
  }

  /**
   * Invoke the identify-medicine edge function.
   * Unlike medical record processing, this is AWAITED (not fire-and-forget)
   * because the user needs to see the result immediately.
   */
  async identifyMedicine(
    storagePath: string,
    originalFileName: string,
  ): Promise<MedicineIdentificationResult> {
    const userId = await this.getUserId();

    const { data, error } = await this.supabase
      .functions()
      .invoke('identify-medicine', {
        body: {
          storage_path: storagePath,
          original_file_name: originalFileName,
          user_id: userId,
        },
      });

    if (error) {
      console.error('[MedicinesDB] Identify error:', error);
      throw error;
    }

    return data as MedicineIdentificationResult;
  }

  /**
   * Extract medicine details from a web URL using AI.
   */
  async extractFromWebUrl(url: string): Promise<MedicineIdentificationResult> {
    const userId = await this.getUserId();

    const { data, error } = await this.supabase
      .functions()
      .invoke('identify-medicine', {
        body: {
          web_url: url,
          user_id: userId,
        },
      });

    if (error) {
      console.error('[MedicinesDB] Web extract error:', error);
      throw error;
    }

    return data as MedicineIdentificationResult;
  }

  /**
   * Contribute a new medicine to the database (crowd-sourced).
   * Uses edge function (service role) to INSERT since normal users can't INSERT.
   */
  async contributeMedicine(medicineData: Partial<Medicine>): Promise<void> {
    const userId = await this.getUserId();

    const { error } = await this.supabase
      .functions()
      .invoke('identify-medicine', {
        body: {
          contribute: true,
          user_id: userId,
          medicine_data: {
            ...medicineData,
            contributed_by_user: true,
            verified: false,
          },
        },
      });

    if (error) {
      console.error('[MedicinesDB] Contribute error:', error);
      throw error;
    }
  }

  // ============================
  // Salt-Level Analysis
  // ============================

  /**
   * Extract all individual salts from a set of user medications
   * with their linked medicine database entries.
   */
  extractAllSalts(
    medications: MedicationRecord[],
    medicineMap: Map<string, Medicine>,
  ): SaltInfo[] {
    const salts: SaltInfo[] = [];

    for (const med of medications) {
      const medicine = med.medicine_id ? medicineMap.get(med.medicine_id) : null;
      if (medicine?.generic_composition) {
        for (const comp of medicine.generic_composition) {
          salts.push({
            salt: comp.salt,
            strength: comp.strength,
            source_medication: med.medication_name,
          });
        }
      }
    }

    return salts;
  }

  /**
   * Detect duplicate salts across different brand medications.
   * e.g., Combiflam (Ibuprofen + Paracetamol) + Dolo 650 (Paracetamol)
   * → Paracetamol is duplicated.
   */
  checkDuplicateSalts(
    medications: MedicationRecord[],
    medicineMap: Map<string, Medicine>,
  ): DuplicateSaltWarning[] {
    const saltToMeds = new Map<string, { strength: string; meds: string[] }>();

    for (const med of medications) {
      if (med.status !== 'current') continue;
      const medicine = med.medicine_id ? medicineMap.get(med.medicine_id) : null;
      if (!medicine?.generic_composition) continue;

      for (const comp of medicine.generic_composition) {
        const saltKey = comp.salt.toLowerCase();
        if (!saltToMeds.has(saltKey)) {
          saltToMeds.set(saltKey, { strength: comp.strength, meds: [] });
        }
        const entry = saltToMeds.get(saltKey)!;
        if (!entry.meds.includes(med.medication_name)) {
          entry.meds.push(med.medication_name);
        }
      }
    }

    const warnings: DuplicateSaltWarning[] = [];
    for (const [salt, info] of saltToMeds) {
      if (info.meds.length > 1) {
        warnings.push({
          salt: salt.charAt(0).toUpperCase() + salt.slice(1), // Capitalize
          strength: info.strength,
          found_in: info.meds,
        });
      }
    }

    return warnings;
  }

  /**
   * Check salt-level drug interactions across medications
   * using the drug_interactions JSONB field in the medicines table.
   */
  checkSaltInteractions(
    medications: MedicationRecord[],
    medicineMap: Map<string, Medicine>,
  ): SaltInteractionResult[] {
    const results: SaltInteractionResult[] = [];
    const seen = new Set<string>(); // Avoid duplicate warnings

    for (const med of medications) {
      if (med.status !== 'current') continue;
      const medicine = med.medicine_id ? medicineMap.get(med.medicine_id) : null;
      if (!medicine?.drug_interactions) continue;

      for (const interaction of medicine.drug_interactions) {
        // Check if any OTHER medication contains the interacting drug/salt
        for (const otherMed of medications) {
          if (otherMed.id === med.id || otherMed.status !== 'current') continue;

          const otherMedicine = otherMed.medicine_id
            ? medicineMap.get(otherMed.medicine_id)
            : null;

          // Check by salt name in composition
          const hasSalt = otherMedicine?.generic_composition?.some(
            c => c.salt.toLowerCase().includes(interaction.drug.toLowerCase())
          );

          // Check by brand/generic name
          const nameMatch =
            otherMed.medication_name.toLowerCase().includes(interaction.drug.toLowerCase()) ||
            otherMed.generic_name?.toLowerCase().includes(interaction.drug.toLowerCase());

          if (hasSalt || nameMatch) {
            const key = [med.medication_name, otherMed.medication_name].sort().join('|') +
              '|' + interaction.drug;
            if (seen.has(key)) continue;
            seen.add(key);

            results.push({
              type: 'salt_interaction',
              salt: interaction.drug,
              medications: [med.medication_name, otherMed.medication_name],
              severity: interaction.severity,
              description: interaction.description,
              recommendation: `Consult your doctor about taking ${med.medication_name} with ${otherMed.medication_name}.`,
            });
          }
        }
      }
    }

    // Sort by severity
    const severityOrder: Record<string, number> = {
      contraindicated: 0, severe: 1, moderate: 2, mild: 3,
    };
    results.sort((a, b) =>
      (severityOrder[a.severity] ?? 4) - (severityOrder[b.severity] ?? 4)
    );

    return results;
  }

  // ============================
  // AI Enrichment
  // ============================

  /**
   * Enrich a medicine's data using AI (Gemini Flash).
   * Fills in missing fields like drug_class, side effects, interactions, etc.
   */
  async enrichMedicine(medicineId: string): Promise<{
    success: boolean;
    medicine?: Medicine;
    enrichment?: any;
    fields_updated?: string[];
    error?: string;
  }> {
    const userId = await this.getUserId();

    const { data, error } = await this.supabase
      .functions()
      .invoke('enrich-medicine', {
        body: {
          medicine_id: medicineId,
          user_id: userId,
        },
      });

    if (error) {
      console.error('[MedicinesDB] Enrich error:', error);
      throw error;
    }

    return data as any;
  }

  // ============================
  // AI Drug Interaction Checker
  // ============================

  /**
   * Run AI-powered comprehensive drug interaction check.
   * Checks for drug-drug, drug-supplement, duplicate ingredients,
   * absorption interference, timing conflicts, and cumulative doses.
   */
  async checkDrugInteractionsAI(
    medications: {
      name: string;
      generic_name?: string;
      composition?: { salt: string; strength: string }[];
      dosage?: string;
      frequency?: string;
      timing?: string;
      type?: string;
    }[]
  ): Promise<{
    interactions: any[];
    duplicate_ingredients: any[];
    total_daily_intake: Record<string, any>;
    optimal_timing_schedule: Record<string, string[]>;
    overall_safety: string;
    summary: string;
  }> {
    const userId = await this.getUserId();

    const { data, error } = await this.supabase
      .functions()
      .invoke('check-drug-interactions', {
        body: {
          user_id: userId,
          medications,
        },
      });

    if (error) {
      console.error('[MedicinesDB] AI interaction check error:', error);
      throw error;
    }

    return data as any;
  }

  // ============================
  // Medicine CRUD (for Database page)
  // ============================

  /**
   * Load all medicines with optional filters.
   */
  async loadAllMedicines(options?: {
    search?: string;
    type?: string;
    verifiedOnly?: boolean;
    sort?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ data: Medicine[]; count: number }> {
    let query = this.supabase
      .from('medicines')
      .select('*', { count: 'exact' });

    // Filters
    if (options?.type === 'medicine') {
      query = query.or('medication_type.eq.medication,medication_type.eq.otc');
    } else if (options?.type === 'supplement') {
      query = query.or('medication_type.eq.supplement,medication_type.eq.vitamin');
    } else if (options?.type === 'herbal') {
      query = query.or('medication_type.eq.herbal,is_supplement.eq.true');
    }

    if (options?.verifiedOnly) {
      query = query.eq('verified', true);
    }

    if (options?.search && options.search.length >= 2) {
      query = query.or(
        `brand_name.ilike.%${options.search}%,manufacturer.ilike.%${options.search}%`
      );
    }

    // Sort
    if (options?.sort === 'scans') {
      query = query.order('scan_count', { ascending: false, nullsFirst: false });
    } else if (options?.sort === 'recent') {
      query = query.order('created_at', { ascending: false });
    } else {
      query = query.order('brand_name', { ascending: true });
    }

    // Pagination
    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;
    query = query.range(offset, offset + limit - 1);

    const { data, error, count } = await query;

    if (error) {
      console.error('[MedicinesDB] loadAll error:', error.message);
      return { data: [], count: 0 };
    }

    return { data: data ?? [], count: count ?? 0 };
  }

  /**
   * Update a medicine record (via edge function for service_role access).
   */
  async updateMedicine(id: string, updates: Partial<Medicine>): Promise<void> {
    const userId = await this.getUserId();

    const { error } = await this.supabase
      .functions()
      .invoke('identify-medicine', {
        body: {
          contribute: true,
          user_id: userId,
          medicine_data: {
            ...updates,
            brand_name: updates.brand_name, // Required for upsert lookup
          },
        },
      });

    if (error) {
      console.error('[MedicinesDB] Update error:', error);
      throw error;
    }
  }
}
