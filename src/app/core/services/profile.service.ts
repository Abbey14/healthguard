import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { UserProfile } from '../models/user-profile.model';
import { MedicalCondition } from '../models/medical-condition.model';
import { SurgicalHistory } from '../models/surgical-history.model';
import { FamilyHistoryEntry } from '../models/family-history.model';
import { Lifestyle } from '../models/lifestyle.model';
import { WomensHealth } from '../models/womens-health.model';
import { Medication } from '../models/medication.model';
import { Allergy } from '../models/allergy.model';

export interface FullProfile {
  profile: UserProfile | null;
  conditions: MedicalCondition[];
  surgeries: SurgicalHistory[];
  familyMembers: FamilyHistoryEntry[];
  lifestyle: Lifestyle | null;
  womensHealth: WomensHealth | null;
  medications: Medication[];
  allergies: Allergy[];
}

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  constructor(private supabase: SupabaseService, private healthProfileService: HealthProfileService) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    const userId = data.session?.user?.id ?? '';
    if (!userId) {
      console.warn('[ProfileService] No user session found — skipping DB operation');
    }
    return userId;
  }

  // ============================
  // User Profile (Basic Info)
  // ============================

  async loadProfile(): Promise<UserProfile | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;
    const { data, error } = await this.supabase
      .from('user_profiles')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .maybeSingle();
    if (error) {
      console.error('[ProfileService] loadProfile error:', error.message, error.code, error.details);
      throw error;
    }
    return data;
  }

  async saveProfile(profile: Partial<UserProfile>): Promise<UserProfile | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    // Remove id, timestamps, and generated columns
    const { id: _id, created_at: _ca, updated_at: _ua, bmi: _bmi, ...cleanProfile } = profile as any;
    const payload = { ...cleanProfile, user_id: userId, profile_id: profileId };

    // Don't send empty strings for NOT NULL fields — convert to undefined so they're omitted
    if (payload.full_name === '') delete payload.full_name;
    if (payload.date_of_birth === '') delete payload.date_of_birth;
    if (payload.sex === '') delete payload.sex;
    if (payload.blood_type === '') delete payload.blood_type;

    // Check if a profile row already exists
    const { data: existing } = await this.supabase
      .from('user_profiles')
      .select('id')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .maybeSingle();

    if (existing) {
      // Row exists — use UPDATE (not upsert) so we only change the fields provided
      // This avoids NOT NULL constraint violations when updating partial fields
      const { user_id: _uid, ...updatePayload } = payload;
      const { data, error } = await this.supabase
        .from('user_profiles')
        .update(updatePayload)
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .select()
        .single();
      if (error) {
        console.error('[ProfileService] saveProfile (update) error:', error.message, error.code, error.details);
        throw error;
      }
      return data;
    }

    // No row exists — INSERT a new one. All fields are nullable in the DB,
    // so we can create a partial profile (e.g. for family members still filling in info).
    const { data, error } = await this.supabase
      .from('user_profiles')
      .insert(payload)
      .select()
      .single();
    if (error) {
      console.error('[ProfileService] saveProfile (insert) error:', error.message, error.code, error.details);
      throw error;
    }
    return data;
  }

  async updateWizardStep(step: number): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;
    // Use update (not upsert) to avoid NOT NULL constraint violations
    // on full_name, date_of_birth, sex when no profile row exists yet.
    // If no row exists, we silently skip (the basic info step will create it).
    const { error } = await this.supabase
      .from('user_profiles')
      .update({ wizard_current_step: step })
      .eq('user_id', userId)
      .eq('profile_id', profileId);
    if (error) {
      console.error('[ProfileService] updateWizardStep error:', error.message, error.code, error.details);
      throw error;
    }
  }

  // ============================
  // Medical Conditions
  // ============================

  async loadConditions(): Promise<MedicalCondition[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];
    const { data, error } = await this.supabase
      .from('medical_conditions')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at');
    if (error) {
      console.error('[ProfileService] loadConditions error:', error.message, error.code, error.details);
      throw error;
    }
    return data ?? [];
  }

  async saveConditions(conditions: Partial<MedicalCondition>[]): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error: delError } = await this.supabase
      .from('medical_conditions')
      .delete()
      .eq('user_id', userId)
      .eq('profile_id', profileId);
    if (delError) {
      console.error('[ProfileService] saveConditions delete error:', delError.message, delError.code);
      throw delError;
    }

    if (conditions.length > 0) {
      const rows = conditions.map((c) => {
        const { id: _id, created_at: _ca, user_id: _uid, ...rest } = c as any;
        return { ...rest, user_id: userId, profile_id: profileId };
      });
      const { error } = await this.supabase.from('medical_conditions').insert(rows);
      if (error) {
        console.error('[ProfileService] saveConditions insert error:', error.message, error.code);
        throw error;
      }
    }
  }

  // ============================
  // Surgical History
  // ============================

  async loadSurgeries(): Promise<SurgicalHistory[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];
    const { data, error } = await this.supabase
      .from('surgical_history')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at');
    if (error) {
      console.error('[ProfileService] loadSurgeries error:', error.message, error.code, error.details);
      throw error;
    }
    return data ?? [];
  }

  async saveSurgeries(surgeries: Partial<SurgicalHistory>[]): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error: delError } = await this.supabase
      .from('surgical_history')
      .delete()
      .eq('user_id', userId)
      .eq('profile_id', profileId);
    if (delError) throw delError;

    if (surgeries.length > 0) {
      const rows = surgeries.map((s) => {
        const { id: _id, created_at: _ca, user_id: _uid, ...rest } = s as any;
        return { ...rest, user_id: userId, profile_id: profileId };
      });
      const { error } = await this.supabase.from('surgical_history').insert(rows);
      if (error) throw error;
    }
  }

  // ============================
  // Family History (JSONB conditions in family_history table)
  // ============================

  async loadFamilyMembers(): Promise<FamilyHistoryEntry[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];
    const { data, error } = await this.supabase
      .from('family_history')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at');
    if (error) {
      console.error('[ProfileService] loadFamilyMembers error:', error.message, error.code, error.details);
      throw error;
    }
    return data ?? [];
  }

  async saveFamilyMembers(members: FamilyHistoryEntry[]): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error: delError } = await this.supabase
      .from('family_history')
      .delete()
      .eq('user_id', userId)
      .eq('profile_id', profileId);
    if (delError) throw delError;

    if (members.length > 0) {
      const rows = members.map((m) => {
        const { id: _id, created_at: _ca, ...rest } = m;
        return { ...rest, user_id: userId, profile_id: profileId };
      });
      const { error } = await this.supabase.from('family_history').insert(rows);
      if (error) throw error;
    }
  }

  // ============================
  // Lifestyle (table: lifestyle_profiles)
  // ============================

  async loadLifestyle(): Promise<Lifestyle | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;
    const { data, error } = await this.supabase
      .from('lifestyle_profiles')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .maybeSingle();
    if (error) {
      console.error('[ProfileService] loadLifestyle error:', error.message, error.code, error.details);
      throw error;
    }
    return data;
  }

  async saveLifestyle(lifestyle: Partial<Lifestyle>): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;
    const { id: _id, created_at: _ca, updated_at: _ua, ...clean } = lifestyle as any;
    const payload = { ...clean, user_id: userId, profile_id: profileId };

    const { error } = await this.supabase
      .from('lifestyle_profiles')
      .upsert(payload, { onConflict: 'user_id,profile_id' });
    if (error) {
      console.error('[ProfileService] saveLifestyle error:', error.message, error.code, error.details);
      throw error;
    }
  }

  // ============================
  // Women's Health
  // ============================

  async loadWomensHealth(): Promise<WomensHealth | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;
    const { data, error } = await this.supabase
      .from('womens_health')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .maybeSingle();
    if (error) {
      console.error('[ProfileService] loadWomensHealth error:', error.message, error.code, error.details);
      throw error;
    }
    return data;
  }

  async saveWomensHealth(health: Partial<WomensHealth>): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;
    const { id: _id, created_at: _ca, ...clean } = health as any;
    const payload = { ...clean, user_id: userId, profile_id: profileId };

    const { error } = await this.supabase
      .from('womens_health')
      .upsert(payload, { onConflict: 'profile_id' });
    if (error) {
      console.error('[ProfileService] saveWomensHealth error:', error.message, error.code, error.details);
      throw error;
    }
  }

  // ============================
  // Medications (table: current_medications)
  // ============================

  async loadMedications(): Promise<Medication[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];
    const { data, error } = await this.supabase
      .from('current_medications')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at');
    if (error) {
      console.error('[ProfileService] loadMedications error:', error.message, error.code, error.details);
      throw error;
    }
    return data ?? [];
  }

  async saveMedications(medications: Partial<Medication>[]): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error: delError } = await this.supabase
      .from('current_medications')
      .delete()
      .eq('user_id', userId)
      .eq('profile_id', profileId);
    if (delError) throw delError;

    if (medications.length > 0) {
      const rows = medications.map((m) => {
        const { id: _id, created_at: _ca, user_id: _uid, ...rest } = m as any;
        return { ...rest, user_id: userId, profile_id: profileId };
      });
      const { error } = await this.supabase.from('current_medications').insert(rows);
      if (error) throw error;
    }
  }

  // ============================
  // Allergies
  // ============================

  async loadAllergies(): Promise<Allergy[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];
    const { data, error } = await this.supabase
      .from('allergies')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at');
    if (error) {
      console.error('[ProfileService] loadAllergies error:', error.message, error.code, error.details);
      throw error;
    }
    return data ?? [];
  }

  async saveAllergies(allergies: Partial<Allergy>[]): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error: delError } = await this.supabase
      .from('allergies')
      .delete()
      .eq('user_id', userId)
      .eq('profile_id', profileId);
    if (delError) throw delError;

    if (allergies.length > 0) {
      const rows = allergies.map((a) => {
        const { id: _id, created_at: _ca, user_id: _uid, ...rest } = a as any;
        return { ...rest, user_id: userId, profile_id: profileId };
      });
      const { error } = await this.supabase.from('allergies').insert(rows);
      if (error) throw error;
    }
  }

  // ============================
  // Full Profile (for Review step)
  // ============================

  async loadFullProfile(): Promise<FullProfile> {
    const [profile, conditions, surgeries, familyMembers, lifestyle, womensHealth, medications, allergies] =
      await Promise.all([
        this.loadProfile(),
        this.loadConditions(),
        this.loadSurgeries(),
        this.loadFamilyMembers(),
        this.loadLifestyle(),
        this.loadWomensHealth(),
        this.loadMedications(),
        this.loadAllergies(),
      ]);

    return { profile, conditions, surgeries, familyMembers, lifestyle, womensHealth, medications, allergies };
  }
}
