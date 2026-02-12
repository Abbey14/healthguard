// ============================
// Health Events — Conversation-Extracted Data
// ============================

export type HealthEventType =
  | 'symptom'
  | 'vital_sign'
  | 'health_event'
  | 'lifestyle_change'
  | 'observation'
  | 'family_update'
  | 'goal'
  | 'concern';

export interface HealthEvent {
  id?: string;
  user_id: string;
  event_type: HealthEventType;
  category: string;
  title: string;
  description?: string | null;
  structured_data?: Record<string, any>;
  event_date?: string | null;
  source_conversation_id?: string | null;
  source_message_id?: string | null;
  confidence?: number;
  status: 'active' | 'resolved' | 'updated';
  user_verified: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ProfileAutoUpdate {
  id?: string;
  user_id: string;
  target_table: string;
  target_record_id?: string | null;
  summary: string;
  source_conversation_id?: string | null;
  user_reviewed: boolean;
  created_at?: string;
}

// --- Display helpers ---

export const EVENT_TYPE_LABELS: Record<HealthEventType, string> = {
  symptom: 'Symptom',
  vital_sign: 'Vital Sign',
  health_event: 'Health Event',
  lifestyle_change: 'Lifestyle Change',
  observation: 'Observation',
  family_update: 'Family Update',
  goal: 'Goal',
  concern: 'Concern',
};

export const EVENT_TYPE_ICONS: Record<HealthEventType, string> = {
  symptom: `<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>`,
  vital_sign: `<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/></svg>`,
  health_event: `<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>`,
  lifestyle_change: `<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/></svg>`,
  observation: `<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>`,
  family_update: `<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/></svg>`,
  goal: `<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/></svg>`,
  concern: `<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>`,
};

export const EVENT_TYPE_COLORS: Record<HealthEventType, string> = {
  symptom: 'bg-red-50 text-red-600',
  vital_sign: 'bg-pink-50 text-pink-600',
  health_event: 'bg-blue-50 text-blue-600',
  lifestyle_change: 'bg-green-50 text-green-600',
  observation: 'bg-purple-50 text-purple-600',
  family_update: 'bg-amber-50 text-amber-600',
  goal: 'bg-emerald-50 text-emerald-600',
  concern: 'bg-orange-50 text-orange-600',
};
