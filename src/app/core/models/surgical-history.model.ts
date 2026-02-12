export interface SurgicalHistory {
  id?: string;
  user_id: string;
  surgery_name: string;
  year?: number;
  had_complications?: boolean;
  complication_details?: string;
  created_at?: string;
}
