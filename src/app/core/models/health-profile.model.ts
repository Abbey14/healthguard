// ============================
// Health Profile (Multi-Profile / Family Support)
// ============================

export type ProfileRelationship =
  | 'self'
  | 'spouse'
  | 'parent'
  | 'child'
  | 'sibling'
  | 'grandparent'
  | 'friend'
  | 'other';

export type ProfileGender = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export interface HealthProfile {
  id: string;
  auth_user_id: string;

  // Profile info
  name: string;
  relationship: ProfileRelationship;

  // Basic details (used in AI context)
  date_of_birth?: string | null;
  age?: number | null;
  gender?: ProfileGender | null;
  blood_type?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;

  // Display
  avatar_emoji: string;
  color: string;

  // Module toggles
  cycle_tracking_enabled?: boolean;

  // Status
  is_active: boolean;
  is_default: boolean;
  sort_order: number;

  // Timestamps
  created_at?: string;
  updated_at?: string;
}

// ============================
// Constants
// ============================

export const RELATIONSHIP_LABELS: Record<ProfileRelationship, string> = {
  self: 'Self',
  spouse: 'Spouse',
  parent: 'Parent',
  child: 'Child',
  sibling: 'Sibling',
  grandparent: 'Grandparent',
  friend: 'Friend',
  other: 'Other',
};

export const RELATIONSHIP_OPTIONS: { value: ProfileRelationship; label: string }[] = [
  { value: 'self', label: 'Self' },
  { value: 'spouse', label: 'Spouse' },
  { value: 'parent', label: 'Parent' },
  { value: 'child', label: 'Child' },
  { value: 'sibling', label: 'Sibling' },
  { value: 'grandparent', label: 'Grandparent' },
  { value: 'friend', label: 'Friend' },
  { value: 'other', label: 'Other' },
];

export const PROFILE_AVATARS: string[] = [
  '\u{1F464}', // 👤 (default)
  '\u{1F468}', // 👨
  '\u{1F469}', // 👩
  '\u{1F475}', // 👵
  '\u{1F474}', // 👴
  '\u{1F466}', // 👦
  '\u{1F467}', // 👧
  '\u{1F476}', // 👶
  '\u{1F9D1}', // 🧑
  '\u{2764}\u{FE0F}',  // ❤️
  '\u{1F31F}', // 🌟
  '\u{1F33B}', // 🌻
];

export const PROFILE_COLORS: { value: string; label: string }[] = [
  { value: '#3b82f6', label: 'Blue' },
  { value: '#10b981', label: 'Green' },
  { value: '#f59e0b', label: 'Amber' },
  { value: '#ef4444', label: 'Red' },
  { value: '#8b5cf6', label: 'Purple' },
  { value: '#ec4899', label: 'Pink' },
  { value: '#06b6d4', label: 'Cyan' },
  { value: '#f97316', label: 'Orange' },
];

export const GENDER_OPTIONS: { value: ProfileGender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export const BLOOD_TYPE_OPTIONS: string[] = [
  'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-',
];
