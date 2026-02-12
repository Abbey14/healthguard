export interface MedicalCondition {
  id?: string;
  user_id: string;
  condition_name: string;
  condition_category?: string;
  year_diagnosed?: number;
  status?: 'active' | 'managed' | 'resolved';
  notes?: string;
  created_at?: string;
}
