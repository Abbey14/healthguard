import { Component, OnInit, signal, computed, ViewChild } from '@angular/core';
import { ProfileService, FullProfile } from '../../core/services/profile.service';
import { ChatService } from '../../core/services/chat.service';
import { ChatNavigationService } from '../../core/services/chat-navigation.service';
import { NotificationService } from '../../core/services/notification.service';
import { CameraService } from '../../core/services/camera.service';
import { SupabaseService } from '../../core/services/supabase.service';
import { Conversation, ChatMessage, ImageCategory } from '../../core/models/chat.model';
import { ConversationSidebarComponent } from './components/conversation-sidebar.component';
import { ChatAreaComponent } from './components/chat-area.component';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [ConversationSidebarComponent, ChatAreaComponent],
  template: `
    <div class="h-[calc(100vh-60px-3px)] sm:h-[calc(100vh-60px-3px)] flex bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm relative -m-3 sm:-m-4 lg:-m-6">
      <!-- Conversation Sidebar -->
      <div class="hidden lg:block">
        <app-conversation-sidebar
          [conversations]="conversations()"
          [activeId]="activeConversationId()"
          [mobileOpen]="sidebarOpen()"
          [doctorName]="doctorName()"
          [initials]="doctorInitials()"
          (selected)="selectConversation($event)"
          (newChat)="startNewConversation()"
          (deleted)="deleteConversation($event)"
          (closeMobile)="sidebarOpen.set(false)"
        />
      </div>

      <!-- Mobile sidebar -->
      <div class="lg:hidden">
        <app-conversation-sidebar
          [conversations]="conversations()"
          [activeId]="activeConversationId()"
          [mobileOpen]="sidebarOpen()"
          [doctorName]="doctorName()"
          [initials]="doctorInitials()"
          (selected)="selectConversation($event)"
          (newChat)="startNewConversation()"
          (deleted)="deleteConversation($event)"
          (closeMobile)="sidebarOpen.set(false)"
        />
      </div>

      <!-- Chat Area -->
      <div class="flex-1 min-w-0">
        @if (initializing()) {
          <div class="flex items-center justify-center h-full bg-gray-50/50">
            <div class="text-center">
              <div class="w-12 h-12 mx-auto mb-4 rounded-xl bg-primary-50 flex items-center justify-center">
                <svg class="animate-spin h-6 w-6 text-primary-600" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
              </div>
              <p class="text-sm text-gray-500 font-medium">Loading your conversations...</p>
            </div>
          </div>
        } @else {
          <app-chat-area
            #chatArea
            [messages]="messages()"
            [loading]="loading()"
            [doctorName]="doctorName()"
            [initials]="doctorInitials()"
            (messageSent)="onMessageSent($event)"
            (imageMessageSent)="onImageMessageSent($event)"
            (voiceCallToggled)="onVoiceCallToggled()"
            (toggleSidebar)="sidebarOpen.set(!sidebarOpen())"
          />
        }
      </div>
    </div>
  `,
})
export class ChatComponent implements OnInit {
  // State
  conversations = signal<Conversation[]>([]);
  activeConversationId = signal<string | null>(null);
  messages = signal<ChatMessage[]>([]);
  loading = signal(false);
  initializing = signal(true);
  sidebarOpen = signal(false);
  profile = signal<FullProfile | null>(null);

  // Computed
  doctorPersona = computed<'arjun' | 'aanya'>(() => {
    const p = this.profile();
    return p ? this.chatService.getDoctorPersona(p) : 'arjun';
  });

  doctorName = computed(() => this.chatService.getDoctorName(this.doctorPersona()));
  doctorInitials = computed(() => this.chatService.getDoctorInitials(this.doctorPersona()));

  @ViewChild('chatArea') chatArea!: ChatAreaComponent;

  constructor(
    private profileService: ProfileService,
    private chatService: ChatService,
    private chatNavigation: ChatNavigationService,
    private notifications: NotificationService,
    private cameraService: CameraService,
    private supabase: SupabaseService,
  ) {}

  async ngOnInit() {
    await this.initialize();
  }

  // ============================
  // Initialization
  // ============================

  private async initialize() {
    try {
      this.initializing.set(true);

      // 1. Load profile
      const fullProfile = await this.profileService.loadFullProfile();
      this.profile.set(fullProfile);

      // 2. Load conversations
      try {
        const convos = await this.chatService.loadConversations();
        this.conversations.set(convos);

        // 3. Check for pending navigation context (e.g., "Discuss with Dr. Arjun" from Trends)
        const navContext = this.chatNavigation.consumePendingContext();

        if (navContext) {
          // Create a new conversation and auto-send the pre-filled message
          await this.startNewConversation();
          // Small delay to ensure the conversation is ready
          await new Promise(r => setTimeout(r, 100));
          // Auto-send the pre-filled message
          await this.onMessageSent(navContext.prefilledMessage);
        } else if (convos.length > 0) {
          await this.selectConversation(convos[0].id!);
        } else {
          // First-time user — auto-create a conversation with a welcome greeting
          await this.startNewConversation();
        }
      } catch (err: any) {
        // Handle table not existing
        if (err?.code === 'PGRST205' || err?.message?.includes('Could not find the table')) {
          console.warn('[ChatComponent] Chat tables not created yet');
          this.notifications.error('Chat tables not found — please run the migration 003_chat.sql');
        } else {
          throw err;
        }
      }
    } catch (err) {
      console.error('[ChatComponent] initialize error:', err);
      this.notifications.error('Failed to load chat');
    } finally {
      this.initializing.set(false);
    }
  }

  // ============================
  // Conversation Management
  // ============================

  async selectConversation(conversationId: string) {
    try {
      this.activeConversationId.set(conversationId);
      const msgs = await this.chatService.loadMessages(conversationId);
      this.messages.set(msgs);

      // Trigger scroll after messages load
      setTimeout(() => this.chatArea?.triggerScroll(), 50);
    } catch (err) {
      console.error('[ChatComponent] selectConversation error:', err);
      this.notifications.error('Failed to load messages');
    }
  }

  async startNewConversation() {
    try {
      const persona = this.doctorPersona();
      const conv = await this.chatService.createConversation(persona);

      // Add to list at top
      this.conversations.update(list => [conv, ...list]);
      this.activeConversationId.set(conv.id!);

      // Generate welcome message
      const fullProfile = this.profile()!;
      const welcomeContent = this.chatService.getWelcomeMessage(fullProfile, this.doctorName());

      // Save welcome message
      const welcomeMsg = await this.chatService.saveMessage(conv.id!, 'doctor', welcomeContent);
      this.messages.set([welcomeMsg]);

      // Close mobile sidebar
      this.sidebarOpen.set(false);

      setTimeout(() => this.chatArea?.triggerScroll(), 50);
    } catch (err) {
      console.error('[ChatComponent] startNewConversation error:', err);
      this.notifications.error('Failed to create conversation');
    }
  }

  async deleteConversation(conversationId: string) {
    try {
      await this.chatService.deleteConversation(conversationId);

      // Remove from list
      this.conversations.update(list => list.filter(c => c.id !== conversationId));

      // If we deleted the active conversation, select the next one
      if (this.activeConversationId() === conversationId) {
        const remaining = this.conversations();
        if (remaining.length > 0) {
          await this.selectConversation(remaining[0].id!);
        } else {
          this.activeConversationId.set(null);
          this.messages.set([]);
        }
      }
    } catch (err) {
      console.error('[ChatComponent] deleteConversation error:', err);
      this.notifications.error('Failed to delete conversation');
    }
  }

  // ============================
  // Message Handling
  // ============================

  async onMessageSent(text: string) {
    const fullProfile = this.profile();
    if (!fullProfile) return;

    let conversationId = this.activeConversationId();

    // Auto-create conversation if none active
    if (!conversationId) {
      try {
        const persona = this.doctorPersona();
        const conv = await this.chatService.createConversation(persona);
        this.conversations.update(list => [conv, ...list]);
        this.activeConversationId.set(conv.id!);
        conversationId = conv.id!;

        // Add welcome message first
        const welcomeContent = this.chatService.getWelcomeMessage(fullProfile, this.doctorName());
        const welcomeMsg = await this.chatService.saveMessage(conv.id!, 'doctor', welcomeContent);
        this.messages.set([welcomeMsg]);
      } catch (err) {
        console.error('[ChatComponent] auto-create conversation error:', err);
        this.notifications.error('Failed to start conversation');
        return;
      }
    }

    // Optimistically add user message to UI
    const optimisticUserMsg: ChatMessage = {
      conversation_id: conversationId,
      user_id: '',
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    this.messages.update(msgs => [...msgs, optimisticUserMsg]);
    this.loading.set(true);

    setTimeout(() => this.chatArea?.triggerScroll(), 50);

    try {
      // Send and get response
      const doctorMsg = await this.chatService.sendMessage(
        conversationId,
        text,
        fullProfile,
        this.doctorPersona(),
      );

      // Replace optimistic user message with real messages from DB,
      // and add the doctor response
      const allMsgs = await this.chatService.loadMessages(conversationId);
      this.messages.set(allMsgs);

      // Update conversation title in sidebar
      const convos = await this.chatService.loadConversations();
      this.conversations.set(convos);

      setTimeout(() => this.chatArea?.triggerScroll(), 50);
    } catch (err: any) {
      console.error('[ChatComponent] sendMessage error:', err);

      // Show error as a doctor message
      const errorMsg: ChatMessage = {
        conversation_id: conversationId,
        user_id: '',
        role: 'doctor',
        content: err?.message ?? 'I apologize, but I seem to be having a technical difficulty. Please try again in a moment.',
        created_at: new Date().toISOString(),
      };
      this.messages.update(msgs => [...msgs, errorMsg]);
    } finally {
      this.loading.set(false);
      setTimeout(() => this.chatArea?.triggerScroll(), 50);
    }
  }

  // ============================
  // Image Message Handling
  // ============================

  async onImageMessageSent(event: { imageDataUrl: string; category: ImageCategory; caption: string }) {
    const fullProfile = this.profile();
    if (!fullProfile) return;

    let conversationId = this.activeConversationId();

    // Auto-create conversation if needed
    if (!conversationId) {
      try {
        const persona = this.doctorPersona();
        const conv = await this.chatService.createConversation(persona);
        this.conversations.update(list => [conv, ...list]);
        this.activeConversationId.set(conv.id!);
        conversationId = conv.id!;

        const welcomeContent = this.chatService.getWelcomeMessage(fullProfile, this.doctorName());
        const welcomeMsg = await this.chatService.saveMessage(conv.id!, 'doctor', welcomeContent);
        this.messages.set([welcomeMsg]);
      } catch (err) {
        console.error('[ChatComponent] auto-create conversation for image error:', err);
        this.notifications.error('Failed to start conversation');
        return;
      }
    }

    // Get auth user ID (must match storage RLS path)
    const { data: sessionData } = await this.supabase.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) {
      this.notifications.error('User not identified');
      return;
    }

    // 1. Upload image to Supabase Storage
    this.loading.set(true);
    let imageUrl: string;

    try {
      imageUrl = await this.cameraService.uploadImage(event.imageDataUrl, userId, event.category);
    } catch (err) {
      console.error('[ChatComponent] Image upload error:', err);
      this.notifications.error('Failed to upload image');
      this.loading.set(false);
      return;
    }

    // 2. Build caption text
    const categoryLabels: Record<ImageCategory, string> = {
      skin_condition: 'a skin condition',
      medical_report: 'a medical report',
      medicine: 'a medicine',
    };
    const captionText = event.caption || `I'd like you to look at this photo of ${categoryLabels[event.category]}.`;

    // 3. Optimistically add user message with image to UI
    const optimisticUserMsg: ChatMessage = {
      conversation_id: conversationId,
      user_id: '',
      role: 'user',
      content: captionText,
      image_url: event.imageDataUrl, // Show local preview immediately
      image_type: event.category,
      created_at: new Date().toISOString(),
    };
    this.messages.update(msgs => [...msgs, optimisticUserMsg]);
    setTimeout(() => this.chatArea?.triggerScroll(), 50);

    try {
      // 4. Send message with image to the doctor AI
      const doctorMsg = await this.chatService.sendImageMessage(
        conversationId,
        captionText,
        imageUrl,
        event.category,
        fullProfile,
        this.doctorPersona(),
      );

      // 5. Reload all messages from DB
      const allMsgs = await this.chatService.loadMessages(conversationId);
      this.messages.set(allMsgs);

      // Update conversation title
      const convos = await this.chatService.loadConversations();
      this.conversations.set(convos);

      setTimeout(() => this.chatArea?.triggerScroll(), 50);
    } catch (err: any) {
      console.error('[ChatComponent] Image message error:', err);

      const errorMsg: ChatMessage = {
        conversation_id: conversationId,
        user_id: '',
        role: 'doctor',
        content: err?.message ?? 'I apologize, but I had trouble analyzing that image. Please try again.',
        created_at: new Date().toISOString(),
      };
      this.messages.update(msgs => [...msgs, errorMsg]);
    } finally {
      this.loading.set(false);
      setTimeout(() => this.chatArea?.triggerScroll(), 50);
    }
  }

  // ============================
  // Voice Call
  // ============================

  onVoiceCallToggled() {
    // Voice call mode toggle — currently handled in chat-area component
    // Future: implement continuous Deepgram streaming here
    console.log('[ChatComponent] Voice call toggled');
  }
}
