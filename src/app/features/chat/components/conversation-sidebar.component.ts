import { Component, input, output } from '@angular/core';
import { Conversation } from '../../../core/models/chat.model';

@Component({
  selector: 'app-conversation-sidebar',
  standalone: true,
  template: `
    <!-- Mobile overlay -->
    @if (mobileOpen()) {
      <div
        class="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden"
        (click)="closeMobile.emit()"
      ></div>
    }

    <!-- Sidebar -->
    <aside
      [class]="mobileOpen()
        ? 'fixed inset-y-0 left-0 z-50 w-80 bg-white border-r border-gray-100 flex flex-col transition-transform duration-300 translate-x-0 lg:translate-x-0 lg:static lg:z-auto shadow-xl lg:shadow-none'
        : 'fixed inset-y-0 left-0 z-50 w-80 bg-white border-r border-gray-100 flex flex-col transition-transform duration-300 -translate-x-full lg:translate-x-0 lg:static lg:z-auto'"
    >
      <!-- Header -->
      <div class="p-4 border-b border-gray-100">
        <button
          (click)="newChat.emit()"
          class="w-full px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors flex items-center justify-center gap-2"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          New Conversation
        </button>
      </div>

      <!-- Conversations List -->
      <div class="flex-1 overflow-y-auto py-1">
        @if (conversations().length === 0) {
          <div class="px-4 py-10 text-center">
            <div class="w-12 h-12 mx-auto mb-3 rounded-xl bg-gray-100 flex items-center justify-center">
              <svg class="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>
            </div>
            <p class="text-sm text-gray-500 font-medium">No conversations yet</p>
            <p class="text-xs text-gray-400 mt-1">Start chatting with {{ doctorName() }}</p>
          </div>
        } @else {
          @for (conv of conversations(); track conv.id) {
            <button
              (click)="selected.emit(conv.id!); closeMobile.emit()"
              class="w-full text-left px-3 py-2.5 transition-all group relative mx-1"
              [class.bg-primary-50]="conv.id === activeId()"
              [class.rounded-lg]="conv.id === activeId()"
            >
              <div class="flex items-start justify-between gap-2 px-1">
                <div class="flex-1 min-w-0">
                  <p
                    class="text-[13px] font-medium truncate"
                    [class.text-primary-800]="conv.id === activeId()"
                    [class.text-gray-700]="conv.id !== activeId()"
                  >
                    {{ conv.title }}
                  </p>
                  <p class="text-[10px] text-gray-400 mt-0.5">
                    {{ formatDate(conv.updated_at ?? conv.created_at) }}
                  </p>
                </div>
                <!-- Delete button -->
                <button
                  (click)="$event.stopPropagation(); deleted.emit(conv.id!)"
                  class="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-danger-50 text-gray-400 hover:text-danger-500 transition-all shrink-0"
                  title="Delete conversation"
                >
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            </button>
          }
        }
      </div>

      <!-- Footer -->
      <div class="p-3 border-t border-gray-100">
        <div class="flex items-center gap-2.5 px-2">
          <div class="w-7 h-7 rounded-lg bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center shadow-sm">
            <span class="text-[9px] font-bold text-white">{{ initials() }}</span>
          </div>
          <div>
            <span class="text-xs text-gray-700 font-medium">{{ doctorName() }}</span>
            <div class="flex items-center gap-1 mt-0.5">
              <span class="w-1.5 h-1.5 rounded-full bg-success-500 animate-pulse"></span>
              <span class="text-[10px] text-success-700 font-medium">Online</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  `,
})
export class ConversationSidebarComponent {
  conversations = input.required<Conversation[]>();
  activeId = input<string | null>(null);
  mobileOpen = input(false);
  doctorName = input('Dr. Arjun');
  initials = input('DA');

  selected = output<string>();
  newChat = output<void>();
  deleted = output<string>();
  closeMobile = output<void>();

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
}
