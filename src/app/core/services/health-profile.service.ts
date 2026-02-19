import { Injectable, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfile, ProfileRelationship } from '../models/health-profile.model';

const STORAGE_KEY = 'hg_active_profile_id';

@Injectable({ providedIn: 'root' })
export class HealthProfileService {
  // ============================
  // State (signals)
  // ============================

  /** All profiles for the current user */
  readonly profiles = signal<HealthProfile[]>([]);

  /** Currently active profile ID */
  readonly activeProfileId = signal<string | null>(null);

  /** Loading flag */
  readonly loading = signal(false);

  /** Whether initialize() has completed at least once */
  readonly initialized = signal(false);

  // ============================
  // Computed
  // ============================

  /** The currently active profile object */
  readonly activeProfile = computed(() => {
    const id = this.activeProfileId();
    return this.profiles().find(p => p.id === id) ?? null;
  });

  /** The default (Self) profile */
  readonly defaultProfile = computed(() =>
    this.profiles().find(p => p.is_default) ?? null
  );

  /** Only active (non-deactivated) profiles */
  readonly activeProfiles = computed(() =>
    this.profiles().filter(p => p.is_active)
  );

  /** Whether the user has multiple profiles */
  readonly hasMultipleProfiles = computed(() =>
    this.activeProfiles().length > 1
  );

  /** Active profile name for display */
  readonly activeProfileName = computed(() =>
    this.activeProfile()?.name ?? 'Self'
  );

  /** Active profile avatar emoji */
  readonly activeProfileEmoji = computed(() =>
    this.activeProfile()?.avatar_emoji ?? '\u{1F464}'
  );

  constructor(private supabase: SupabaseService) {}

  // ============================
  // Initialization
  // ============================

  /**
   * Called once after authentication is confirmed.
   * Loads profiles, creates a default "Self" if missing,
   * and restores the last-used profile from localStorage.
   */
  /** Promise that resolves when initialize() completes (for guard awaiting) */
  private initPromise: Promise<void> | null = null;

  async initialize(): Promise<void> {
    // Deduplicate: if already initializing, return same promise
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.doInitialize();
    return this.initPromise;
  }

  private async doInitialize(): Promise<void> {
    this.loading.set(true);
    try {
      const userId = await this.getUserId();
      if (!userId) return;

      // 1. Load existing profiles
      let profiles = await this.fetchProfiles(userId);

      // 2. If no profiles exist, create the default "Self"
      if (profiles.length === 0) {
        const created = await this.createDefaultProfile(userId);
        if (created) {
          profiles = [created];
        }
      }

      this.profiles.set(profiles);

      // 3. Restore last active profile from localStorage, or use default
      const savedId = localStorage.getItem(STORAGE_KEY);
      const savedExists = savedId && profiles.some(p => p.id === savedId && p.is_active);

      if (savedExists) {
        this.activeProfileId.set(savedId);
      } else {
        const defaultProfile = profiles.find(p => p.is_default) ?? profiles[0];
        if (defaultProfile) {
          this.activeProfileId.set(defaultProfile.id);
          localStorage.setItem(STORAGE_KEY, defaultProfile.id);
        }
      }
    } catch (err) {
      console.error('[HealthProfileService] initialize error:', err);
    } finally {
      this.loading.set(false);
      this.initialized.set(true);
    }
  }

  // ============================
  // Profile Switching
  // ============================

  /**
   * Switch the active profile. Persists to localStorage.
   */
  switchProfile(profileId: string): void {
    const profile = this.profiles().find(p => p.id === profileId);
    if (!profile || !profile.is_active) {
      console.warn('[HealthProfileService] Cannot switch to profile:', profileId);
      return;
    }

    this.activeProfileId.set(profileId);
    localStorage.setItem(STORAGE_KEY, profileId);
  }

  // ============================
  // CRUD
  // ============================

  /**
   * Create a new health profile for a family member.
   */
  async createProfile(data: {
    name: string;
    relationship: ProfileRelationship;
    date_of_birth?: string | null;
    age?: number | null;
    gender?: string | null;
    blood_type?: string | null;
    height_cm?: number | null;
    weight_kg?: number | null;
    avatar_emoji?: string;
    color?: string;
  }): Promise<HealthProfile | null> {
    const userId = await this.getUserId();
    if (!userId) return null;

    const sortOrder = this.profiles().length;

    const insertData = {
      auth_user_id: userId,
      name: data.name,
      relationship: data.relationship,
      date_of_birth: data.date_of_birth || null,
      age: data.age ?? null,
      gender: data.gender || null,
      blood_type: data.blood_type || null,
      height_cm: data.height_cm ?? null,
      weight_kg: data.weight_kg ?? null,
      avatar_emoji: data.avatar_emoji || '\u{1F464}',
      color: data.color || '#3b82f6',
      is_active: true,
      is_default: false,
      sort_order: sortOrder,
    };

    const { data: created, error } = await this.supabase
      .from('health_profiles')
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error('[HealthProfileService] createProfile error:', error.message);
      throw error;
    }

    // Update local state
    this.profiles.update(current => [...current, created as HealthProfile]);
    return created as HealthProfile;
  }

  /**
   * Update an existing profile.
   */
  async updateProfile(
    profileId: string,
    updates: Partial<Pick<HealthProfile,
      'name' | 'relationship' | 'date_of_birth' | 'age' | 'gender' |
      'blood_type' | 'height_cm' | 'weight_kg' | 'avatar_emoji' | 'color' | 'sort_order'
    >>,
  ): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('health_profiles')
      .update(updates)
      .eq('id', profileId)
      .eq('auth_user_id', userId);

    if (error) {
      console.error('[HealthProfileService] updateProfile error:', error.message);
      throw error;
    }

    // Update local state
    this.profiles.update(current =>
      current.map(p => p.id === profileId ? { ...p, ...updates } : p)
    );
  }

  /**
   * Soft-delete a profile (mark as inactive). Cannot deactivate default.
   */
  async deactivateProfile(profileId: string): Promise<void> {
    const profile = this.profiles().find(p => p.id === profileId);
    if (!profile) return;

    if (profile.is_default) {
      throw new Error('Cannot deactivate the default (Self) profile');
    }

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('health_profiles')
      .update({ is_active: false })
      .eq('id', profileId)
      .eq('auth_user_id', userId);

    if (error) {
      console.error('[HealthProfileService] deactivateProfile error:', error.message);
      throw error;
    }

    // Update local state
    this.profiles.update(current =>
      current.map(p => p.id === profileId ? { ...p, is_active: false } : p)
    );

    // If the deactivated profile was active, switch to default
    if (this.activeProfileId() === profileId) {
      const defaultProfile = this.defaultProfile();
      if (defaultProfile) {
        this.switchProfile(defaultProfile.id);
      }
    }
  }

  /**
   * Reactivate a previously deactivated profile.
   */
  async reactivateProfile(profileId: string): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('health_profiles')
      .update({ is_active: true })
      .eq('id', profileId)
      .eq('auth_user_id', userId);

    if (error) {
      console.error('[HealthProfileService] reactivateProfile error:', error.message);
      throw error;
    }

    this.profiles.update(current =>
      current.map(p => p.id === profileId ? { ...p, is_active: true } : p)
    );
  }

  // ============================
  // Cleanup (on sign-out)
  // ============================

  /**
   * Clear all profile state. Call on sign-out.
   */
  clear(): void {
    this.profiles.set([]);
    this.activeProfileId.set(null);
    this.initialized.set(false);
    this.initPromise = null;
    localStorage.removeItem(STORAGE_KEY);
  }

  // ============================
  // Private helpers
  // ============================

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  private async fetchProfiles(userId: string): Promise<HealthProfile[]> {
    const { data, error } = await this.supabase
      .from('health_profiles')
      .select('*')
      .eq('auth_user_id', userId)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('[HealthProfileService] fetchProfiles error:', error.message);
      return [];
    }
    return (data ?? []) as HealthProfile[];
  }

  private async createDefaultProfile(userId: string): Promise<HealthProfile | null> {
    const { data, error } = await this.supabase
      .from('health_profiles')
      .insert({
        auth_user_id: userId,
        name: 'Self',
        relationship: 'self',
        is_default: true,
        is_active: true,
        avatar_emoji: '\u{1F464}',
        color: '#3b82f6',
        sort_order: 0,
      })
      .select()
      .single();

    if (error) {
      console.error('[HealthProfileService] createDefaultProfile error:', error.message);
      return null;
    }
    return data as HealthProfile;
  }
}
