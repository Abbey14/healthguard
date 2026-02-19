// ============================================
// GAMIFICATION: Badge Definitions & Tier Config
// ============================================

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: 'medication' | 'diary' | 'activity' | 'checklist' | 'general' | 'milestone' | 'weight' | 'sleep';
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  condition: {
    type: 'streak' | 'count' | 'milestone' | 'score';
    metric: string;
    threshold: number;
  };
  lockedIcon: string;
  celebrationEmoji: string;
}

// ============================
// BADGE DEFINITIONS
// ============================

export const BADGE_DEFINITIONS: BadgeDefinition[] = [

  // === ONBOARDING / GENERAL ===
  {
    id: 'first_steps',
    name: 'First Steps',
    description: 'Completed onboarding',
    icon: '\u{1F949}',
    category: 'general',
    tier: 'bronze',
    condition: { type: 'milestone', metric: 'onboarding_completed', threshold: 1 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F389}',
  },
  {
    id: 'data_driven',
    name: 'Data Driven',
    description: 'Uploaded your first blood report',
    icon: '\u{1F4CA}',
    category: 'general',
    tier: 'bronze',
    condition: { type: 'count', metric: 'medical_records', threshold: 1 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F4CA}',
  },
  {
    id: 'lab_rat',
    name: 'Lab Rat',
    description: 'Uploaded 5 blood reports',
    icon: '\u{1F52C}',
    category: 'general',
    tier: 'silver',
    condition: { type: 'count', metric: 'medical_records', threshold: 5 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F52C}',
  },
  {
    id: 'safety_first',
    name: 'Safety First',
    description: 'Ran your first medication review',
    icon: '\u{1F9EA}',
    category: 'general',
    tier: 'bronze',
    condition: { type: 'count', metric: 'medication_reviews', threshold: 1 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F9EA}',
  },
  {
    id: 'trend_setter',
    name: 'Trend Setter',
    description: 'Generated your first lifestyle insights',
    icon: '\u{1F4C8}',
    category: 'general',
    tier: 'bronze',
    condition: { type: 'count', metric: 'lifestyle_summaries', threshold: 1 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F4C8}',
  },
  {
    id: 'family_first',
    name: 'Family First',
    description: 'Added a family member profile',
    icon: '\u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467}',
    category: 'general',
    tier: 'bronze',
    condition: { type: 'count', metric: 'health_profiles', threshold: 2 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467}',
  },

  // === MEDICATION STREAKS ===
  {
    id: 'pill_starter',
    name: 'Pill Starter',
    description: '3-day medication streak',
    icon: '\u{1F48A}',
    category: 'medication',
    tier: 'bronze',
    condition: { type: 'streak', metric: 'medication', threshold: 3 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F48A}',
  },
  {
    id: 'pill_perfect',
    name: 'Pill Perfect',
    description: '7-day medication streak',
    icon: '\u{1F48A}',
    category: 'medication',
    tier: 'silver',
    condition: { type: 'streak', metric: 'medication', threshold: 7 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F3AF}',
  },
  {
    id: 'iron_will',
    name: 'Iron Will',
    description: '30-day medication streak',
    icon: '\u{1F3C6}',
    category: 'medication',
    tier: 'gold',
    condition: { type: 'streak', metric: 'medication', threshold: 30 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F3C6}',
  },
  {
    id: 'med_master',
    name: 'Med Master',
    description: '90-day medication streak',
    icon: '\u{1F451}',
    category: 'medication',
    tier: 'platinum',
    condition: { type: 'streak', metric: 'medication', threshold: 90 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F451}',
  },

  // === DIARY STREAKS ===
  {
    id: 'dear_diary',
    name: 'Dear Diary',
    description: '3-day diary streak',
    icon: '\u{1F4DD}',
    category: 'diary',
    tier: 'bronze',
    condition: { type: 'streak', metric: 'diary', threshold: 3 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F4DD}',
  },
  {
    id: 'chronicler',
    name: 'Chronicler',
    description: '7-day diary streak',
    icon: '\u{1F4D6}',
    category: 'diary',
    tier: 'silver',
    condition: { type: 'streak', metric: 'diary', threshold: 7 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F4D6}',
  },
  {
    id: 'life_chronicler',
    name: 'Life Chronicler',
    description: '30-day diary streak',
    icon: '\u{1F4DA}',
    category: 'diary',
    tier: 'gold',
    condition: { type: 'streak', metric: 'diary', threshold: 30 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F4DA}',
  },

  // === ACTIVITY STREAKS ===
  {
    id: 'getting_moving',
    name: 'Getting Moving',
    description: '3 days with 5,000+ steps',
    icon: '\u{1F6B6}',
    category: 'activity',
    tier: 'bronze',
    condition: { type: 'streak', metric: 'activity', threshold: 3 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F6B6}',
  },
  {
    id: 'active_week',
    name: 'Active Week',
    description: '7 days with 5,000+ steps',
    icon: '\u{1F3C3}',
    category: 'activity',
    tier: 'silver',
    condition: { type: 'streak', metric: 'activity', threshold: 7 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F3C3}',
  },
  {
    id: 'marathon_month',
    name: 'Marathon Month',
    description: '30 days with 5,000+ steps',
    icon: '\u{1F3C5}',
    category: 'activity',
    tier: 'gold',
    condition: { type: 'streak', metric: 'activity', threshold: 30 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F3C5}',
  },

  // === CHECKLIST STREAKS ===
  {
    id: 'checklist_champ',
    name: 'Checklist Champ',
    description: '7 days with 80%+ checklist completion',
    icon: '\u{2705}',
    category: 'checklist',
    tier: 'silver',
    condition: { type: 'streak', metric: 'checklist', threshold: 7 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{2705}',
  },
  {
    id: 'completionist',
    name: 'Completionist',
    description: '30 days with 80%+ checklist completion',
    icon: '\u{1F3AF}',
    category: 'checklist',
    tier: 'gold',
    condition: { type: 'streak', metric: 'checklist', threshold: 30 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F3AF}',
  },

  // === SLEEP ===
  {
    id: 'well_rested',
    name: 'Well Rested',
    description: '7 nights with 7+ hours of sleep',
    icon: '\u{1F634}',
    category: 'sleep',
    tier: 'silver',
    condition: { type: 'streak', metric: 'sleep_7h', threshold: 7 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F634}',
  },
  {
    id: 'sleep_champion',
    name: 'Sleep Champion',
    description: '30 nights with 7+ hours of sleep',
    icon: '\u{1F319}',
    category: 'sleep',
    tier: 'gold',
    condition: { type: 'streak', metric: 'sleep_7h', threshold: 30 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F319}',
  },

  // === WEIGHT ===
  {
    id: 'weigh_in',
    name: 'Weigh In',
    description: 'Logged weight 4 weeks in a row',
    icon: '\u{2696}\u{FE0F}',
    category: 'weight',
    tier: 'silver',
    condition: { type: 'streak', metric: 'weekly_weight', threshold: 4 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{2696}\u{FE0F}',
  },

  // === OVERALL ===
  {
    id: 'health_warrior',
    name: 'Health Warrior',
    description: '7-day overall health streak (all habits)',
    icon: '\u{26A1}',
    category: 'general',
    tier: 'gold',
    condition: { type: 'streak', metric: 'overall', threshold: 7 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{26A1}',
  },
  {
    id: 'consistency_king',
    name: 'Consistency King',
    description: '30-day overall health streak',
    icon: '\u{1F451}',
    category: 'general',
    tier: 'platinum',
    condition: { type: 'streak', metric: 'overall', threshold: 30 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F451}',
  },

  // === SCORE BASED ===
  {
    id: 'score_70',
    name: 'Good Form',
    description: 'Achieve a daily health score of 70+',
    icon: '\u{1F31F}',
    category: 'general',
    tier: 'bronze',
    condition: { type: 'score', metric: 'daily_score', threshold: 70 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F31F}',
  },
  {
    id: 'score_90',
    name: 'Peak Performance',
    description: 'Achieve a daily health score of 90+',
    icon: '\u{1F48E}',
    category: 'general',
    tier: 'gold',
    condition: { type: 'score', metric: 'daily_score', threshold: 90 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F48E}',
  },
  {
    id: 'perfect_100',
    name: 'Perfect Day',
    description: 'Achieve a perfect 100 health score',
    icon: '\u{1F3C5}',
    category: 'general',
    tier: 'platinum',
    condition: { type: 'score', metric: 'daily_score', threshold: 100 },
    lockedIcon: '\u{1F512}',
    celebrationEmoji: '\u{1F3C5}',
  },
];

// ============================
// TIER CONFIG
// ============================

export const TIER_CONFIG: Record<string, { color: string; bgColor: string; borderColor: string; label: string }> = {
  bronze: { color: '#CD7F32', bgColor: '#FDF4E7', borderColor: '#E8C496', label: 'Bronze' },
  silver: { color: '#6B7280', bgColor: '#F3F4F6', borderColor: '#D1D5DB', label: 'Silver' },
  gold: { color: '#D97706', bgColor: '#FFFBEB', borderColor: '#FDE68A', label: 'Gold' },
  platinum: { color: '#6366F1', bgColor: '#EEF2FF', borderColor: '#C7D2FE', label: 'Platinum' },
};

// ============================
// CATEGORY CONFIG
// ============================

export const CATEGORY_CONFIG: Record<string, { icon: string; label: string; color: string }> = {
  medication: { icon: '\u{1F48A}', label: 'Medication', color: '#3b82f6' },
  diary: { icon: '\u{1F4DD}', label: 'Diary', color: '#7c3aed' },
  activity: { icon: '\u{1F3C3}', label: 'Activity', color: '#059669' },
  checklist: { icon: '\u{2611}\u{FE0F}', label: 'Checklist', color: '#f59e0b' },
  sleep: { icon: '\u{1F634}', label: 'Sleep', color: '#8b5cf6' },
  weight: { icon: '\u{2696}\u{FE0F}', label: 'Weight', color: '#64748b' },
  general: { icon: '\u{1F3C5}', label: 'General', color: '#0284c7' },
  milestone: { icon: '\u{1F3AF}', label: 'Milestone', color: '#dc2626' },
};
