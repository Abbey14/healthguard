import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { ProfileService, FullProfile } from './profile.service';
import { RecordsService } from './records.service';
import { StatusEngineService } from './status-engine.service';
import { HealthEventsService } from './health-events.service';
import { MedicationsService } from './medications.service';
import { DiagnosticService } from './diagnostic.service';
import { BodyCompositionService } from './body-composition.service';
import { WearableService } from './wearable.service';
import { DiaryService } from './diary.service';
import { ChecklistService } from './checklist.service';
import { LongitudinalService } from './longitudinal.service';
import { HealthProfileService } from './health-profile.service';
import { CgmService } from './cgm.service';
import { CycleTrackingService } from './cycle-tracking.service';
import { MedicationAdherenceService } from './medication-adherence.service';
import { Conversation, ChatMessage, ChatRequest, ChatResponse, ChatMessageContent, ImageCategory } from '../models/chat.model';
import { TestCatalogEntry } from '../models/medical-record.model';

@Injectable({ providedIn: 'root' })
export class ChatService {
  constructor(
    private supabase: SupabaseService,
    private profileService: ProfileService,
    private recordsService: RecordsService,
    private statusEngine: StatusEngineService,
    private healthEventsService: HealthEventsService,
    private medicationsService: MedicationsService,
    private diagnosticService: DiagnosticService,
    private bodyCompositionService: BodyCompositionService,
    private wearableService: WearableService,
    private diaryService: DiaryService,
    private checklistService: ChecklistService,
    private longitudinalService: LongitudinalService,
    private healthProfileService: HealthProfileService,
    private cgmService: CgmService,
    private cycleTrackingService: CycleTrackingService,
    private medicationAdherenceService: MedicationAdherenceService,
  ) {}

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    const userId = data.session?.user?.id ?? '';
    if (!userId) {
      console.warn('[ChatService] No user session found');
    }
    return userId;
  }

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  // ============================
  // Conversation CRUD
  // ============================

  async loadConversations(): Promise<Conversation[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('conversations')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('[ChatService] loadConversations error:', error.message, error.code);
      throw error;
    }
    return data ?? [];
  }

  async createConversation(doctorPersona: 'arjun' | 'aanya', title?: string): Promise<Conversation> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const { data, error } = await this.supabase
      .from('conversations')
      .insert({
        user_id: userId,
        profile_id: profileId,
        doctor_persona: doctorPersona,
        title: title ?? 'New Conversation',
      })
      .select()
      .single();

    if (error) {
      console.error('[ChatService] createConversation error:', error.message);
      throw error;
    }
    return data;
  }

  async updateConversationTitle(id: string, title: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('conversations')
      .update({ title })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[ChatService] updateConversationTitle error:', error.message);
    }
  }

  async deleteConversation(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('conversations')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[ChatService] deleteConversation error:', error.message);
      throw error;
    }
  }

  // ============================
  // Message CRUD
  // ============================

  async loadMessages(conversationId: string): Promise<ChatMessage[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[ChatService] loadMessages error:', error.message);
      throw error;
    }
    return data ?? [];
  }

  async saveMessage(
    conversationId: string,
    role: 'user' | 'doctor' | 'system',
    content: string,
    metadata?: Record<string, any>,
    extras?: {
      audio_url?: string;
      image_url?: string;
      image_type?: ImageCategory;
      image_analysis?: string;
    },
  ): Promise<ChatMessage> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const insertData: Record<string, any> = {
      conversation_id: conversationId,
      user_id: userId,
      profile_id: profileId,
      role,
      content,
      metadata: metadata ?? {},
    };

    // Add optional media fields
    if (extras?.audio_url) insertData['audio_url'] = extras.audio_url;
    if (extras?.image_url) insertData['image_url'] = extras.image_url;
    if (extras?.image_type) insertData['image_type'] = extras.image_type;
    if (extras?.image_analysis) insertData['image_analysis'] = extras.image_analysis;

    const { data, error } = await this.supabase
      .from('messages')
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error('[ChatService] saveMessage error:', error.message);
      throw error;
    }
    return data;
  }

  // ============================
  // AI Integration
  // ============================

  async sendMessage(
    conversationId: string,
    userMessage: string,
    profile: FullProfile,
    doctorPersona: 'arjun' | 'aanya',
  ): Promise<ChatMessage> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    // 1. Save user message (capture ID for extraction tracking)
    const savedUserMsg = await this.saveMessage(conversationId, 'user', userMessage);

    // 2. Load full conversation history
    const allMessages = await this.loadMessages(conversationId);

    // 3. Truncate to last 40 messages for context window
    const recentMessages = allMessages.length > 40
      ? allMessages.slice(-40)
      : allMessages;

    // 4. Build messages for API (only user/doctor roles)
    const apiMessages = recentMessages
      .filter(m => m.role === 'user' || m.role === 'doctor')
      .map(m => ({
        role: m.role === 'doctor' ? 'assistant' : 'user',
        content: m.content,
      }));

    // 5. Build profile context + records context
    let profileContext = this.buildProfileContext(profile);

    // 5b. Append recent medical records context + personalized targets
    try {
      const recordsContext = await this.recordsService.loadRecordsSummaryForChat();
      if (recordsContext) {
        profileContext += '\n\n' + recordsContext;
      }

      // 5c. Append personalized target notes for abnormal results
      const personalizedNotes = await this.buildPersonalizedTargetContext(profile);
      if (personalizedNotes) {
        profileContext += '\n\n' + personalizedNotes;
      }
      // 5d. Append active health events context
      const eventsContext = await this.healthEventsService.buildEventsContext();
      if (eventsContext) {
        profileContext += '\n\n' + eventsContext;
      }

      // 5e. Replace medication context with comprehensive medications_tracker data
      try {
        const medsContext = await this.medicationsService.buildMedicationsContext();
        // Replace the placeholder medication section from buildProfileContext
        profileContext = profileContext.replace(
          /CURRENT MEDICATIONS:[\s\S]*?(?=\n\n[A-Z]|\n\nACTIVE|$)/,
          medsContext,
        );
      } catch {
        // Keep the fallback medications from profile
      }

      // 5f. Append diagnostic intelligence context (latest triage findings)
      try {
        const diagnosticContext = await this.diagnosticService.buildDiagnosticContext();
        if (diagnosticContext) {
          profileContext += '\n\n' + diagnosticContext;
        }
      } catch {
        // Diagnostic context is supplementary — non-fatal
      }

      // 5g. Append body composition context
      try {
        const bodyCompContext = await this.bodyCompositionService.buildBodyCompContext();
        if (bodyCompContext) {
          profileContext += '\n\n' + bodyCompContext;
        }
      } catch {
        // Body composition context is supplementary — non-fatal
      }

      // 5h. Append wearable/daily health context
      try {
        const wearableContext = await this.wearableService.buildWearableContext();
        if (wearableContext) {
          profileContext += '\n\n' + wearableContext;
        }
      } catch {
        // Wearable context is supplementary — non-fatal
      }

      // 5i. Append lifestyle diary context
      try {
        const lifestyleContext = await this.diaryService.buildLifestyleContext(30);
        if (lifestyleContext) {
          profileContext += '\n\n' + lifestyleContext;
        }
      } catch {
        // Lifestyle diary context is supplementary — non-fatal
      }

      // 5j. Append treatment adherence context
      try {
        const adherenceContext = await this.checklistService.buildAdherenceContext(30);
        if (adherenceContext) {
          profileContext += '\n\n' + adherenceContext;
        }
      } catch {
        // Adherence context is supplementary — non-fatal
      }

      // 5k. Append longitudinal biomarker trends context
      try {
        const longitudinalContext = await this.longitudinalService.buildLongitudinalContext();
        if (longitudinalContext) {
          profileContext += '\n\n' + longitudinalContext;
        }
      } catch {
        // Longitudinal context is supplementary — non-fatal
      }

      // 5l. Append non-lab results context (Endoscopy, CT Scan, Fibroscan, Ultrasound, etc.)
      try {
        const nonLabContext = await this.longitudinalService.buildNonLabContext();
        if (nonLabContext) {
          profileContext += '\n\n' + nonLabContext;
        }
      } catch {
        // Non-lab context is supplementary — non-fatal
      }

      // 5m. Append CGM/glucose monitoring context
      try {
        const cgmContext = await this.cgmService.buildCGMContext();
        if (cgmContext) {
          profileContext += '\n\n' + cgmContext;
        }
      } catch {
        // CGM context is supplementary — non-fatal
      }

      // 5n. Append menstrual cycle context
      try {
        const cycleContext = await this.cycleTrackingService.buildCycleContext();
        if (cycleContext) {
          profileContext += '\n\n' + cycleContext;
        }
      } catch {
        // Cycle context is supplementary — non-fatal
      }

      // 5o. Append per-medication adherence context
      try {
        const meds = await this.medicationsService.loadMedications();
        const medAdherenceContext = await this.medicationAdherenceService.buildAdherenceContext(meds);
        if (medAdherenceContext) {
          profileContext += '\n\n' + medAdherenceContext;
        }
      } catch {
        // Medication adherence context is supplementary — non-fatal
      }
    } catch (err) {
      console.warn('[ChatService] Could not load records/personalized/events context:', err);
    }

    // 6. Call edge function
    const request: ChatRequest = {
      messages: apiMessages,
      profileContext,
      doctorPersona,
    };

    const { data, error } = await this.supabase.functions().invoke('ai-doctor-chat', {
      body: request,
    });

    if (error) {
      console.error('[ChatService] Edge function error:', error);
      throw new Error('AI doctor is momentarily unavailable. Please try again.');
    }

    // The edge function returns JSON { content, model }
    // data could be already parsed (object) or a raw string depending on client version
    let response: ChatResponse;
    if (typeof data === 'string') {
      try {
        response = JSON.parse(data);
      } catch {
        console.error('[ChatService] Failed to parse edge function response:', data);
        throw new Error('Received an unexpected response. Please try again.');
      }
    } else {
      response = data as ChatResponse;
    }

    console.log('[ChatService] Edge function response model:', response?.model);

    // Detect edge function returning an error disguised as a 200
    if (response?.model === 'error' || !response?.content) {
      console.error('[ChatService] Edge function returned error response:', response);
      throw new Error(response?.content || 'AI doctor is momentarily unavailable. Please try again.');
    }

    const doctorContent = response.content;

    // 7. Save doctor response
    const doctorMessage = await this.saveMessage(conversationId, 'doctor', doctorContent);

    // 8. Auto-generate title from first user message
    const userMessages = allMessages.filter(m => m.role === 'user');
    if (userMessages.length <= 1) {
      const title = userMessage.length > 50
        ? userMessage.substring(0, 47) + '...'
        : userMessage;
      await this.updateConversationTitle(conversationId, title);
    }

    // 9. Touch conversation updated_at
    await this.supabase
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('profile_id', profileId);

    // 10. Fire-and-forget: Extract health data from this exchange
    this.triggerHealthDataExtraction(
      conversationId,
      userMessage,
      doctorContent,
      savedUserMsg.id!,
      profileContext,
    );

    return doctorMessage;
  }

  // ============================
  // Image Message (Vision AI)
  // ============================

  async sendImageMessage(
    conversationId: string,
    captionText: string,
    imageUrl: string,
    imageType: ImageCategory,
    profile: FullProfile,
    doctorPersona: 'arjun' | 'aanya',
  ): Promise<ChatMessage> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    // 1. Save user message with image metadata
    const savedUserMsg = await this.saveMessage(
      conversationId,
      'user',
      captionText,
      undefined,
      { image_url: imageUrl, image_type: imageType },
    );

    // 2. Load conversation history
    const allMessages = await this.loadMessages(conversationId);
    const recentMessages = allMessages.length > 40 ? allMessages.slice(-40) : allMessages;

    // 3. Build messages — the latest user message includes the image as multimodal content
    const apiMessages: { role: string; content: string | ChatMessageContent[] }[] = [];

    for (const m of recentMessages) {
      if (m.role !== 'user' && m.role !== 'doctor') continue;
      const role = m.role === 'doctor' ? 'assistant' : 'user';

      // Check if this is the message we just saved (has image)
      if (m.id === savedUserMsg.id && m.image_url) {
        // Build multimodal content array
        const content: ChatMessageContent[] = [
          { type: 'text', text: m.content },
          { type: 'image_url', image_url: { url: m.image_url } },
        ];
        apiMessages.push({ role, content });
      } else {
        apiMessages.push({ role, content: m.content });
      }
    }

    // 4. Build profile context
    let profileContext = this.buildProfileContext(profile);

    try {
      const recordsContext = await this.recordsService.loadRecordsSummaryForChat();
      if (recordsContext) profileContext += '\n\n' + recordsContext;

      const personalizedNotes = await this.buildPersonalizedTargetContext(profile);
      if (personalizedNotes) profileContext += '\n\n' + personalizedNotes;

      const eventsContext = await this.healthEventsService.buildEventsContext();
      if (eventsContext) profileContext += '\n\n' + eventsContext;

      try {
        const medsContext = await this.medicationsService.buildMedicationsContext();
        profileContext = profileContext.replace(
          /CURRENT MEDICATIONS:[\s\S]*?(?=\n\n[A-Z]|\n\nACTIVE|$)/,
          medsContext,
        );
      } catch { /* keep fallback */ }

      try {
        const diagnosticContext = await this.diagnosticService.buildDiagnosticContext();
        if (diagnosticContext) profileContext += '\n\n' + diagnosticContext;
      } catch { /* non-fatal */ }

      // Non-lab results (Endoscopy, CT Scan, Fibroscan, etc.)
      try {
        const nonLabContext = await this.longitudinalService.buildNonLabContext();
        if (nonLabContext) profileContext += '\n\n' + nonLabContext;
      } catch { /* non-fatal */ }
    } catch (err) {
      console.warn('[ChatService] Could not load supplementary context for image message:', err);
    }

    // 5. Call edge function with image metadata
    const request: ChatRequest = {
      messages: apiMessages,
      profileContext,
      doctorPersona,
      image_url: imageUrl,
      image_type: imageType,
    };

    const { data, error } = await this.supabase.functions().invoke('ai-doctor-chat', {
      body: request,
    });

    if (error) {
      console.error('[ChatService] Image analysis edge function error:', error);
      throw new Error('AI doctor is momentarily unavailable. Please try again.');
    }

    let response: ChatResponse;
    if (typeof data === 'string') {
      try { response = JSON.parse(data); }
      catch {
        console.error('[ChatService] Failed to parse image analysis response:', data);
        throw new Error('Received an unexpected response. Please try again.');
      }
    } else {
      response = data as ChatResponse;
    }

    if (response?.model === 'error' || !response?.content) {
      throw new Error(response?.content || 'AI doctor is momentarily unavailable. Please try again.');
    }

    // 6. Save doctor response
    const doctorMessage = await this.saveMessage(conversationId, 'doctor', response.content);

    // 7. Auto-generate title
    const userMessages = allMessages.filter(m => m.role === 'user');
    if (userMessages.length <= 1) {
      const imageLabels: Record<string, string> = {
        skin_condition: '📷 Skin condition photo',
        medical_report: '📋 Medical report scan',
        medicine: '💊 Medicine photo',
      };
      const title = imageLabels[imageType] || captionText.substring(0, 47) + '...';
      await this.updateConversationTitle(conversationId, title);
    }

    // 8. Touch conversation
    await this.supabase
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('profile_id', profileId);

    // 9. Fire-and-forget health data extraction
    this.triggerHealthDataExtraction(
      conversationId,
      captionText,
      response.content,
      savedUserMsg.id!,
      profileContext,
    );

    return doctorMessage;
  }

  // ============================
  // Profile Context Builder
  // ============================

  buildProfileContext(profile: FullProfile): string {
    const p = profile.profile;
    if (!p) return 'No health profile on file yet. This is a new user.';

    const sections: string[] = [];

    // Patient Profile
    const age = p.date_of_birth ? this.calculateAge(p.date_of_birth) : 'Unknown';
    const bmi = p.bmi ? p.bmi.toFixed(1) : 'Not recorded';
    sections.push(`PATIENT PROFILE:
- Name: ${p.full_name ?? 'Not provided'}
- Age: ${age}
- Sex: ${p.sex ?? 'Not specified'}
- Blood Type: ${p.blood_type ?? 'Unknown'}
- Height: ${p.height_cm ? p.height_cm + ' cm' : 'Not recorded'}
- Weight: ${p.weight_kg ? p.weight_kg + ' kg' : 'Not recorded'}
- BMI: ${bmi}
- Profile completed: ${p.profile_completed ? 'Yes' : 'No'}`);

    // Medical Conditions
    if (profile.conditions.length > 0) {
      const condList = profile.conditions.map(c => {
        let line = `- ${c.condition_name}`;
        if (c.status) line += ` (${c.status})`;
        if (c.year_diagnosed) line += `, diagnosed ${c.year_diagnosed}`;
        return line;
      }).join('\n');
      sections.push(`MEDICAL CONDITIONS:\n${condList}`);
    } else {
      sections.push('MEDICAL CONDITIONS: None reported');
    }

    // Surgical History
    if (profile.surgeries.length > 0) {
      const surgList = profile.surgeries.map(s => {
        let line = `- ${s.surgery_name}`;
        if (s.year) line += ` (${s.year})`;
        if (s.had_complications) line += ' — had complications';
        return line;
      }).join('\n');
      sections.push(`SURGICAL HISTORY:\n${surgList}`);
    }

    // Family History
    if (profile.familyMembers.length > 0) {
      const famList = profile.familyMembers.map(fm => {
        const conditions = fm.conditions?.map(c => c.condition_name).join(', ') ?? 'None';
        let line = `- ${fm.relation}: ${conditions}`;
        if (!fm.is_alive && fm.cause_of_death) {
          line += ` (deceased — ${fm.cause_of_death})`;
        }
        return line;
      }).join('\n');
      sections.push(`FAMILY HISTORY:\n${famList}`);
    } else {
      sections.push('FAMILY HISTORY: Not provided');
    }

    // Lifestyle
    if (profile.lifestyle) {
      const ls = profile.lifestyle;
      sections.push(`LIFESTYLE:
- Diet: ${ls.diet_type ?? 'Not specified'}
- Smoking: ${ls.smoking_status ?? 'Not specified'}
- Alcohol: ${ls.alcohol_status ?? 'Not specified'}
- Tobacco chewing: ${ls.tobacco_chewing ? 'Yes' : 'No'}
- Exercise: ${ls.exercise_frequency ?? 'Not specified'}${ls.exercise_type ? ' (' + ls.exercise_type + ')' : ''}
- Sleep: ${ls.sleep_hours_avg ? ls.sleep_hours_avg + ' hours avg' : 'Not recorded'}${ls.sleep_quality ? ', quality: ' + ls.sleep_quality + '/5' : ''}
- Stress level: ${ls.stress_level ? ls.stress_level + '/5' : 'Not recorded'}
- Water intake: ${ls.water_glasses_per_day ? ls.water_glasses_per_day + ' glasses/day' : 'Not recorded'}`);
    }

    // Women's Health
    if (profile.womensHealth && p.sex === 'female') {
      const wh = profile.womensHealth;
      sections.push(`WOMEN'S HEALTH:
- Menstrual regularity: ${wh.menstrual_regular === true ? 'Regular' : wh.menstrual_regular === false ? 'Irregular' : 'Not specified'}
- Cycle length: ${wh.cycle_length_days ? wh.cycle_length_days + ' days' : 'Not recorded'}
- PCOD diagnosed: ${wh.pcod_diagnosed ? 'Yes' : 'No'}
- Menopause status: ${wh.menopause_status ?? 'Not specified'}
- Pregnancies: ${wh.pregnancies_count ?? 'Not recorded'}`);
    }

    // Current Medications (placeholder — may be replaced by medications_tracker context at call site)
    if (profile.medications.length > 0) {
      const medList = profile.medications.map(m => {
        let line = `- ${m.medicine_name}`;
        if (m.dosage) line += ` ${m.dosage}`;
        if (m.frequency) line += ` (${m.frequency})`;
        if (m.purpose) line += ` — for ${m.purpose}`;
        return line;
      }).join('\n');
      sections.push(`CURRENT MEDICATIONS:\n${medList}`);
    } else {
      sections.push('CURRENT MEDICATIONS: None');
    }

    // Allergies
    if (profile.allergies.length > 0) {
      const allergyList = profile.allergies.map(a => {
        let line = `- ${a.allergen}`;
        if (a.allergy_type) line += ` (${a.allergy_type})`;
        if (a.severity) line += ` — severity: ${a.severity}`;
        return line;
      }).join('\n');
      sections.push(`ALLERGIES:\n${allergyList}`);
    } else {
      sections.push('ALLERGIES: None reported');
    }

    return sections.join('\n\n');
  }

  // ============================
  // Personalized Targets Context
  // ============================

  private async buildPersonalizedTargetContext(profile: FullProfile): Promise<string | null> {
    try {
      const catalog = await this.recordsService.loadTestCatalog();
      if (!catalog.length) return null;

      const matchedTests: string[] = [];

      for (const entry of catalog) {
        if (!entry.conditional_targets?.length) continue;
        const targets = this.statusEngine.getPersonalizedTargets(entry, profile);
        if (targets.length === 0) continue;

        for (const mt of targets) {
          const t = mt.target;
          matchedTests.push(
            `- ${entry.standardized_name}: [PERSONALIZED TARGET] ${t.target_low}–${t.target_high} ${entry.unit ?? ''} (${t.reasoning}). Source: ${mt.matchedFrom}`
          );
        }
      }

      if (matchedTests.length === 0) return null;

      return `PERSONALIZED TARGETS FOR THIS PATIENT:\n${matchedTests.join('\n')}`;
    } catch (err) {
      console.warn('[ChatService] buildPersonalizedTargetContext error:', err);
      return null;
    }
  }

  // ============================
  // Doctor Persona
  // ============================

  getDoctorPersona(profile: FullProfile): 'arjun' | 'aanya' {
    const sex = profile.profile?.sex;
    if (sex === 'female') return 'aanya';
    return 'arjun'; // default for male, other, or unknown
  }

  getDoctorName(persona: 'arjun' | 'aanya'): string {
    return persona === 'aanya' ? 'Dr. Aanya' : 'Dr. Arjun';
  }

  getDoctorInitials(persona: 'arjun' | 'aanya'): string {
    return persona === 'aanya' ? 'AA' : 'DA';
  }

  // ============================
  // Welcome Message
  // ============================

  getWelcomeMessage(profile: FullProfile, doctorName: string): string {
    const p = profile.profile;

    if (!p || !p.profile_completed) {
      return `Hello! I'm ${doctorName}, your personal health assistant. I'm here to help you stay on top of your health through regular monitoring and early detection. Think of me as your family doctor who's always available for a chat.\n\nTo get started, I'd love to learn a bit about you. Could you tell me your name and age?`;
    }

    const name = p.full_name ?? 'there';
    const age = p.date_of_birth ? this.calculateAge(p.date_of_birth) : null;

    // Pick something specific from their profile to reference
    let specific = '';
    if (profile.conditions.length > 0) {
      specific = `I notice you have ${profile.conditions[0].condition_name} in your medical history — I'll keep that in mind as we talk.`;
    } else if (profile.familyMembers.some(fm => fm.conditions && fm.conditions.length > 0)) {
      const familyCond = profile.familyMembers
        .flatMap(fm => fm.conditions?.map(c => c.condition_name) ?? []);
      if (familyCond.length > 0) {
        specific = `I see there's a family history of ${familyCond[0]} — that's important context I'll keep in mind.`;
      }
    } else if (profile.lifestyle?.smoking_status === 'current') {
      specific = `I see you're currently a smoker — we can discuss strategies for that whenever you're ready, no pressure.`;
    }

    return `Hello ${name}! I'm ${doctorName}, your personal health assistant. I've reviewed your health profile${age ? ` and I can see you're ${age} years old` : ''} — that's great that you've filled in your details.${specific ? ' ' + specific : ''}\n\nHow can I help you today? You can ask me about any health concern, discuss your test results, or just chat about staying healthy.`;
  }

  // ============================
  // Health Data Extraction (Fire-and-Forget)
  // ============================

  private triggerHealthDataExtraction(
    conversationId: string,
    userMessage: string,
    doctorResponse: string,
    userMessageId: string,
    profileContext: string,
  ): void {
    const profileId = this.getProfileId();
    if (!profileId) return;

    // Fire-and-forget: never block or affect chat UX
    (async () => {
      try {
        const userId = await this.getUserId();
        if (!userId) return;

        // Load recent events for dedup context
        const recentEvents = await this.healthEventsService.loadRecentForContext(20);

        const { data, error } = await this.supabase.functions().invoke('extract-health-data', {
          body: {
            user_message: userMessage,
            doctor_response: doctorResponse,
            conversation_id: conversationId,
            user_message_id: userMessageId,
            user_id: userId,
            profile_id: profileId,
            profile_context: profileContext,
            recent_health_events: recentEvents,
          },
        });

        if (error) {
          console.warn('[ChatService] Health data extraction failed:', error);
          return;
        }

        // Parse response
        let result: any;
        if (typeof data === 'string') {
          try { result = JSON.parse(data); } catch { result = data; }
        } else {
          result = data;
        }

        if (result?.extracted > 0) {
          console.log(`[ChatService] Health data extracted: ${result.created} created, ${result.updated} updated, ${result.profile_added} profile additions`);
        }
      } catch (err) {
        // Silently catch all errors — extraction must never affect chat
        console.warn('[ChatService] Health data extraction error (silent):', err);
      }
    })();
  }

  // ============================
  // Helpers
  // ============================

  private calculateAge(dateOfBirth: string): number {
    const dob = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  }
}
