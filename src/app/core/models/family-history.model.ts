export interface FamilyHistoryEntry {
  id?: string;
  user_id: string;
  relation: string;
  relation_name?: string;
  is_alive?: boolean;
  cause_of_death?: string;
  age_of_death?: number;
  conditions?: FamilyConditionJSON[];  // JSONB array
  created_at?: string;
}

export interface FamilyConditionJSON {
  condition_name: string;
  age_of_onset?: number;
}

export const FAMILY_RELATIONS = [
  'father',
  'mother',
  'paternal_grandfather',
  'paternal_grandmother',
  'maternal_grandfather',
  'maternal_grandmother',
] as const;

export const FAMILY_RELATION_LABELS: Record<string, string> = {
  father: 'Father',
  mother: 'Mother',
  paternal_grandfather: 'Paternal Grandfather',
  paternal_grandmother: 'Paternal Grandmother',
  maternal_grandfather: 'Maternal Grandfather',
  maternal_grandmother: 'Maternal Grandmother',
};

export type FamilyRelation = (typeof FAMILY_RELATIONS)[number] | string;
