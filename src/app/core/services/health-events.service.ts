import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { HealthEvent, ProfileAutoUpdate } from '../models/health-event.model';

export interface HealthEventFilters {
  eventType?: string;
  category?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}

@Injectable({ providedIn: 'root' })
export class HealthEventsService {
  constructor(private supabase: SupabaseService, private healthProfileService: HealthProfileService) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  // ============================
  // Create Health Event (auto-triggered)
  // ============================

  async createEvent(event: {
    event_type: string;
    title: string;
    description?: string;
    category?: string;
    severity?: string;
    related_id?: string;
    event_date?: string;
    structured_data?: Record<string, any>;
  }): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('health_events')
      .insert({
        user_id: userId,
        profile_id: profileId,
        event_type: event.event_type,
        title: event.title,
        description: event.description || null,
        category: event.category || 'general',
        status: 'active',
        user_verified: true,
        event_date: event.event_date || new Date().toISOString().split('T')[0],
        structured_data: event.structured_data || {},
        confidence: 1.0,
      });

    if (error) {
      console.warn('[HealthEventsService] createEvent error:', error.message);
    }
  }

  // ============================
  // Health Events CRUD
  // ============================

  async loadActiveEvents(): Promise<HealthEvent[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('health_events')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('status', 'active')
      .order('event_date', { ascending: false, nullsFirst: false });

    if (error) {
      console.error('[HealthEventsService] loadActiveEvents error:', error.message);
      return [];
    }
    return data ?? [];
  }

  async loadAllEvents(filters?: HealthEventFilters): Promise<HealthEvent[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    let query = this.supabase
      .from('health_events')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (filters?.eventType && filters.eventType !== 'all') {
      query = query.eq('event_type', filters.eventType);
    }
    if (filters?.category && filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }
    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters?.dateFrom) {
      query = query.gte('event_date', filters.dateFrom);
    }
    if (filters?.dateTo) {
      query = query.lte('event_date', filters.dateTo);
    }

    const { data, error } = await query.order('event_date', { ascending: false, nullsFirst: false });

    if (error) {
      console.error('[HealthEventsService] loadAllEvents error:', error.message);
      return [];
    }
    return data ?? [];
  }

  async updateEvent(id: string, updates: Partial<HealthEvent>): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('health_events')
      .update({
        title: updates.title,
        description: updates.description,
        event_type: updates.event_type,
        category: updates.category,
        status: updates.status,
        structured_data: updates.structured_data,
        event_date: updates.event_date,
        user_verified: updates.user_verified,
      })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[HealthEventsService] updateEvent error:', error.message);
      throw error;
    }
  }

  async deleteEvent(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('health_events')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[HealthEventsService] deleteEvent error:', error.message);
      throw error;
    }
  }

  async markResolved(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('health_events')
      .update({ status: 'resolved' })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[HealthEventsService] markResolved error:', error.message);
      throw error;
    }
  }

  async markVerified(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('health_events')
      .update({ user_verified: true })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[HealthEventsService] markVerified error:', error.message);
      throw error;
    }
  }

  // ============================
  // Context Building (for AI)
  // ============================

  async loadRecentForContext(limit = 20): Promise<Array<{
    id: string;
    event_type: string;
    title: string;
    description: string;
    status: string;
    event_date: string;
  }>> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('health_events')
      .select('id, event_type, title, description, status, event_date')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[HealthEventsService] loadRecentForContext error:', error.message);
      return [];
    }
    return data ?? [];
  }

  async buildEventsContext(): Promise<string | null> {
    try {
      const events = await this.loadActiveEvents();
      if (events.length === 0) return null;

      const lines = events.slice(0, 15).map(e => {
        const daysAgo = this.getDaysAgo(e.event_date ?? e.created_at);
        let line = `- ${e.title}`;
        if (e.category && e.category !== 'general') {
          line += ` (${e.category})`;
        }
        line += ` — reported ${daysAgo}`;
        if (e.description) {
          // Truncate long descriptions
          const desc = e.description.length > 100
            ? e.description.substring(0, 97) + '...'
            : e.description;
          line += `: ${desc}`;
        }
        if (!e.user_verified) {
          line += ' [unverified]';
        }
        return line;
      });

      return `ACTIVE HEALTH EVENTS & SYMPTOMS (from previous conversations):\n${lines.join('\n')}`;
    } catch (err) {
      console.warn('[HealthEventsService] buildEventsContext error:', err);
      return null;
    }
  }

  private getDaysAgo(dateStr?: string | null): string {
    if (!dateStr) return 'recently';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays === 0) return 'today';
      if (diffDays === 1) return 'yesterday';
      if (diffDays < 7) return `${diffDays} days ago`;
      if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
      return `${Math.floor(diffDays / 30)} months ago`;
    } catch {
      return 'recently';
    }
  }

  // ============================
  // Profile Auto-Updates
  // ============================

  async loadUnreviewedProfileUpdates(): Promise<ProfileAutoUpdate[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('profile_auto_updates')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('user_reviewed', false)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[HealthEventsService] loadUnreviewedProfileUpdates error:', error.message);
      return [];
    }
    return data ?? [];
  }

  async markProfileUpdateReviewed(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('profile_auto_updates')
      .update({ user_reviewed: true })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[HealthEventsService] markProfileUpdateReviewed error:', error.message);
    }
  }

  async deleteProfileUpdate(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    // Delete the auto-update record
    const { error } = await this.supabase
      .from('profile_auto_updates')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[HealthEventsService] deleteProfileUpdate error:', error.message);
    }
  }
}
