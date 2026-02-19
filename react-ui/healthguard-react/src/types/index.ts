// Health Profile Types
export type ProfileRelationship = 
  | 'self' 
  | 'spouse' 
  | 'parent' 
  | 'child' 
  | 'sibling' 
  | 'grandparent' 
  | 'friend' 
  | 'other'

export type ProfileGender = 'male' | 'female' | 'other' | 'prefer_not_to_say'

export interface HealthProfile {
  id: string
  auth_user_id: string
  name: string
  relationship: ProfileRelationship
  date_of_birth?: string | null
  age?: number | null
  gender?: ProfileGender | null
  blood_type?: string | null
  height_cm?: number | null
  weight_kg?: number | null
  avatar_emoji: string
  color: string
  cycle_tracking_enabled?: boolean
  is_active: boolean
  is_default: boolean
  sort_order: number
  created_at?: string
  updated_at?: string
}

// Health Score Types
export type PillarType = 'cardiovascular' | 'recovery' | 'fitness' | 'stress' | 'body'

export interface PillarDetail {
  name: string
  emoji: string
  score: number
  maxScore: number
  percentage: number
  status: 'excellent' | 'good' | 'fair' | 'poor' | 'critical'
  trend: 'up' | 'down' | 'stable'
  gradient: string
}

export interface MetricComponent {
  name: string
  value: number
  unit: string
  target: number
  percentage: number
  status: 'optimal' | 'good' | 'fair' | 'poor'
  weight: number
}

export interface HealthScore {
  id: string
  user_id: string
  profile_id: string
  overall_score: number
  cardiovascular_score: number
  recovery_score: number
  fitness_score: number
  stress_score: number
  body_score: number
  pillars: PillarDetail[]
  created_at: string
}

// AI Insights Types
export type InsightSeverity = 'info' | 'warning' | 'urgent'

export interface HealthInsight {
  id: string
  title: string
  description: string
  severity: InsightSeverity
  category: string
  actionable: boolean
  action_text?: string
  action_url?: string
  created_at: string
}

// Auth Types
export interface User {
  id: string
  email: string
  created_at: string
}

export interface Session {
  access_token: string
  refresh_token: string
  expires_at: number
  user: User
}
