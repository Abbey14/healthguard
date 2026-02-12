export interface Conversation {
  id?: string;
  user_id: string;
  title: string;
  doctor_persona: 'arjun' | 'aanya';
  created_at?: string;
  updated_at?: string;
}

export interface ChatMessage {
  id?: string;
  conversation_id: string;
  user_id: string;
  role: 'user' | 'doctor' | 'system';
  content: string;
  metadata?: Record<string, any>;
  audio_url?: string | null;
  image_url?: string | null;
  image_type?: 'skin_condition' | 'medical_report' | 'medicine' | null;
  image_analysis?: string | null;
  created_at?: string;
}

export interface ChatRequest {
  messages: { role: string; content: string | ChatMessageContent[] }[];
  profileContext: string;
  doctorPersona: string;
  model?: string;
  image_url?: string;
  image_type?: string;
}

export interface ChatMessageContent {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: { url: string };
}

export interface ChatResponse {
  content: string;
  model: string;
}

// Voice & Audio types
export type VoiceMode = 'idle' | 'recording' | 'processing' | 'playing';
export type CallState = 'idle' | 'connecting' | 'active' | 'paused';

export interface VoiceCallState {
  state: CallState;
  duration: number;
  isMuted: boolean;
  liveTranscript: string;
}

export interface AudioPlaybackState {
  messageId: string;
  playing: boolean;
  progress: number;
}

// Camera types
export type CameraMode = 'off' | 'capture' | 'preview';
export type ImageCategory = 'skin_condition' | 'medical_report' | 'medicine';
