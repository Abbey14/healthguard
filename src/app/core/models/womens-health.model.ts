export interface WomensHealth {
  id?: string;
  user_id: string;
  menstrual_regular?: boolean;
  cycle_length_days?: number;
  pregnancies_count?: number;
  pcod_diagnosed?: boolean;
  menopause_status?: 'pre' | 'peri' | 'post' | 'not_applicable';
  contraceptive_use?: string;
  notes?: string;
  created_at?: string;
}
