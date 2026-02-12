import { Component, OnInit, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HealthEventsService, HealthEventFilters } from '../../core/services/health-events.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  HealthEvent,
  HealthEventType,
  EVENT_TYPE_LABELS,
  EVENT_TYPE_ICONS,
  EVENT_TYPE_COLORS,
} from '../../core/models/health-event.model';

@Component({
  selector: 'app-timeline',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="max-w-4xl mx-auto animate-fade-in">
      <!-- Header -->
      <div class="mb-5">
        <h1 class="text-xl font-bold text-gray-900">Health Timeline</h1>
        <p class="text-sm text-gray-500 mt-0.5">
          Events extracted from your conversations with your doctor
        </p>
      </div>

      <!-- Filters Bar -->
      <div class="card p-4 mb-5">
        <div class="flex flex-wrap items-center gap-3">
          <!-- Event Type -->
          <div class="flex flex-col gap-1">
            <label class="form-label !mb-0">Type</label>
            <select
              [ngModel]="filterType()"
              (ngModelChange)="filterType.set($event); applyFilters()"
              class="form-select !py-1.5 !text-sm"
            >
              <option value="all">All Types</option>
              @for (type of eventTypes; track type) {
                <option [value]="type">{{ getTypeLabel(type) }}</option>
              }
            </select>
          </div>

          <!-- Status -->
          <div class="flex flex-col gap-1">
            <label class="form-label !mb-0">Status</label>
            <div class="flex rounded-lg border border-gray-200 overflow-hidden">
              @for (s of statusOptions; track s.value) {
                <button
                  (click)="filterStatus.set(s.value); applyFilters()"
                  [class]="filterStatus() === s.value
                    ? 'px-3 py-1.5 text-sm font-medium bg-primary-600 text-white'
                    : 'px-3 py-1.5 text-sm font-medium bg-white text-gray-600 hover:bg-gray-50'"
                >
                  {{ s.label }}
                </button>
              }
            </div>
          </div>

          <!-- Category -->
          <div class="flex flex-col gap-1">
            <label class="form-label !mb-0">Category</label>
            <select
              [ngModel]="filterCategory()"
              (ngModelChange)="filterCategory.set($event); applyFilters()"
              class="form-select !py-1.5 !text-sm"
            >
              <option value="all">All Categories</option>
              @for (cat of categories; track cat) {
                <option [value]="cat">{{ formatCategory(cat) }}</option>
              }
            </select>
          </div>

          <!-- Counts -->
          <div class="ml-auto flex items-center gap-2 text-sm text-gray-500">
            <span class="inline-flex items-center gap-1">
              <span class="w-2 h-2 rounded-full bg-primary-500"></span>
              {{ activeEvents().length }} active
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="w-2 h-2 rounded-full bg-gray-400"></span>
              {{ resolvedEvents().length }} resolved
            </span>
          </div>
        </div>
      </div>

      <!-- Loading -->
      @if (loading()) {
        <div class="flex items-center justify-center py-20">
          <svg class="animate-spin h-8 w-8 text-primary-600" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
          </svg>
        </div>
      } @else if (events().length === 0) {
        <!-- Empty State -->
        <div class="card p-12 text-center">
          <div class="w-16 h-16 mx-auto mb-4 bg-primary-50 rounded-xl flex items-center justify-center">
            <svg class="w-8 h-8 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-900 mb-2">No health events yet</h3>
          <p class="text-sm text-gray-500 max-w-md mx-auto mb-6 leading-relaxed">
            Chat with your doctor about your health and events will appear here automatically.
            Your symptoms, conditions, and health observations are tracked over time.
          </p>
          <button
            (click)="navigateToChat()"
            class="btn-primary"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/>
            </svg>
            Start a Conversation
          </button>
        </div>
      } @else {
        <!-- Active Events Section -->
        @if (activeEvents().length > 0) {
          <div class="mb-6">
            <h2 class="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-3 flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-primary-500"></span>
              Active Events
              <span class="text-xs font-normal text-gray-400">({{ activeEvents().length }})</span>
            </h2>
            <div class="space-y-3">
              @for (event of activeEvents(); track event.id) {
                <div class="card-hover p-4">
                  <div class="flex items-start gap-3">
                    <!-- Icon -->
                    <div [class]="'w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ' + getTypeColor(event.event_type)">
                      <span [innerHTML]="getTypeIcon(event.event_type)"></span>
                    </div>

                    <!-- Content -->
                    <div class="flex-1 min-w-0">
                      <div class="flex items-start justify-between gap-2">
                        <div>
                          @if (editingEventId() === event.id) {
                            <!-- Inline Edit -->
                            <input
                              [value]="editTitle()"
                              (input)="editTitle.set($any($event.target).value)"
                              class="text-sm font-semibold text-gray-900 border border-primary-300 rounded px-2 py-0.5 w-full focus:ring-2 focus:ring-primary-500"
                              (keydown.enter)="saveEdit(event)"
                              (keydown.escape)="cancelEdit()"
                            />
                            <textarea
                              [value]="editDescription()"
                              (input)="editDescription.set($any($event.target).value)"
                              class="mt-1 text-sm text-gray-600 border border-primary-300 rounded px-2 py-1 w-full resize-none focus:ring-2 focus:ring-primary-500"
                              rows="2"
                            ></textarea>
                            <div class="flex gap-2 mt-2">
                              <button (click)="saveEdit(event)" class="text-xs px-2.5 py-1 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium transition-colors">Save</button>
                              <button (click)="cancelEdit()" class="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded hover:bg-gray-200">Cancel</button>
                            </div>
                          } @else {
                            <h3 class="text-sm font-semibold text-gray-900">{{ event.title }}</h3>
                            @if (event.description) {
                              <p class="text-sm text-gray-600 mt-0.5 line-clamp-2">{{ event.description }}</p>
                            }
                          }
                        </div>

                        <!-- Badges -->
                        <div class="flex items-center gap-1.5 shrink-0">
                          @if (event.confidence && event.confidence < 0.8) {
                            <span class="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-yellow-50 text-yellow-700 border border-yellow-200">
                              <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01"/>
                              </svg>
                              Needs Review
                            </span>
                          }
                          @if (event.user_verified) {
                            <span class="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">
                              <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                              </svg>
                              Verified
                            </span>
                          }
                          <span [class]="'text-xs font-medium px-2 py-0.5 rounded-full ' + getTypeColor(event.event_type)">
                            {{ getTypeLabel(event.event_type) }}
                          </span>
                        </div>
                      </div>

                      <!-- Meta row -->
                      <div class="flex items-center gap-3 mt-2 text-xs text-gray-400">
                        @if (event.category && event.category !== 'general') {
                          <span class="capitalize">{{ formatCategory(event.category) }}</span>
                          <span>&middot;</span>
                        }
                        <span>{{ formatDate(event.event_date ?? event.created_at) }}</span>
                        @if (event.source_conversation_id) {
                          <span>&middot;</span>
                          <button
                            (click)="navigateToConversation(event.source_conversation_id!)"
                            class="text-primary-600 hover:text-primary-700 hover:underline"
                          >
                            View conversation
                          </button>
                        }
                      </div>

                      <!-- Structured data badges -->
                      @if (event.structured_data && getStructuredKeys(event.structured_data).length > 0) {
                        <div class="flex flex-wrap gap-1.5 mt-2">
                          @for (key of getStructuredKeys(event.structured_data).slice(0, 5); track key) {
                            <span class="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
                              {{ key }}: {{ event.structured_data![key] }}
                            </span>
                          }
                        </div>
                      }
                    </div>
                  </div>

                  <!-- Actions -->
                  @if (editingEventId() !== event.id) {
                    <div class="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                      @if (!event.user_verified) {
                        <button
                          (click)="verifyEvent(event)"
                          class="inline-flex items-center gap-1 text-xs font-medium text-green-700 hover:text-green-800 px-2 py-1 rounded hover:bg-green-50 transition-colors"
                        >
                          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                          </svg>
                          Verify
                        </button>
                      }
                      <button
                        (click)="startEdit(event)"
                        class="inline-flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-gray-800 px-2 py-1 rounded hover:bg-gray-50 transition-colors"
                      >
                        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                        </svg>
                        Edit
                      </button>
                      <button
                        (click)="markResolved(event)"
                        class="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                      >
                        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                        </svg>
                        Resolve
                      </button>
                      <button
                        (click)="deleteEvent(event)"
                        class="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 px-2 py-1 rounded hover:bg-red-50 transition-colors ml-auto"
                      >
                        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                        </svg>
                        Delete
                      </button>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        }

        <!-- Resolved Events Section -->
        @if (resolvedEvents().length > 0) {
          <div class="mb-6">
            <button
              (click)="showResolved.set(!showResolved())"
              class="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2 hover:text-gray-700 transition-colors"
            >
              <svg
                [class]="showResolved() ? 'w-4 h-4 transform rotate-90 transition-transform' : 'w-4 h-4 transition-transform'"
                fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
              >
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
              </svg>
              Resolved Events
              <span class="text-xs font-normal text-gray-400">({{ resolvedEvents().length }})</span>
            </button>

            @if (showResolved()) {
              <div class="space-y-3">
                @for (event of resolvedEvents(); track event.id) {
                  <div class="bg-gray-50 rounded-xl border border-gray-200 p-4 opacity-75">
                    <div class="flex items-start gap-3">
                      <!-- Icon -->
                      <div class="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 text-gray-400">
                        <span [innerHTML]="getTypeIcon(event.event_type)"></span>
                      </div>

                      <!-- Content -->
                      <div class="flex-1 min-w-0">
                        <div class="flex items-start justify-between gap-2">
                          <h3 class="text-sm font-semibold text-gray-600 line-through">{{ event.title }}</h3>
                          <span class="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-200 text-gray-500">
                            Resolved
                          </span>
                        </div>
                        @if (event.description) {
                          <p class="text-sm text-gray-500 mt-0.5 line-clamp-1">{{ event.description }}</p>
                        }
                        <div class="flex items-center gap-3 mt-1.5 text-xs text-gray-400">
                          <span>{{ getTypeLabel(event.event_type) }}</span>
                          <span>&middot;</span>
                          <span>{{ formatDate(event.event_date ?? event.created_at) }}</span>
                        </div>
                      </div>
                    </div>

                    <!-- Actions for resolved -->
                    <div class="flex items-center gap-2 mt-3 pt-3 border-t border-gray-200">
                      <button
                        (click)="deleteEvent(event)"
                        class="inline-flex items-center gap-1 text-xs font-medium text-red-500 hover:text-red-700 px-2 py-1 rounded hover:bg-red-50 transition-colors ml-auto"
                      >
                        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                        </svg>
                        Delete
                      </button>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class TimelineComponent implements OnInit {
  loading = signal(true);
  events = signal<HealthEvent[]>([]);
  showResolved = signal(false);

  // Filters
  filterType = signal<string>('all');
  filterStatus = signal<string>('all');
  filterCategory = signal<string>('all');

  // Edit state
  editingEventId = signal<string | null>(null);
  editTitle = signal('');
  editDescription = signal('');

  // Computed
  activeEvents = computed(() =>
    this.events().filter(e => e.status === 'active')
  );

  resolvedEvents = computed(() =>
    this.events().filter(e => e.status === 'resolved')
  );

  // Static data
  eventTypes: HealthEventType[] = [
    'symptom', 'vital_sign', 'health_event', 'lifestyle_change',
    'observation', 'family_update', 'goal', 'concern',
  ];

  statusOptions = [
    { value: 'all', label: 'All' },
    { value: 'active', label: 'Active' },
    { value: 'resolved', label: 'Resolved' },
  ];

  categories = [
    'cardiovascular', 'respiratory', 'digestive', 'neurological',
    'musculoskeletal', 'dermatological', 'endocrine', 'urological',
    'gynecological', 'ophthalmological', 'ent', 'dental',
    'mental_health', 'infectious', 'allergic', 'nutritional',
    'metabolic', 'general',
  ];

  constructor(
    private healthEventsService: HealthEventsService,
    private notifications: NotificationService,
    private router: Router,
  ) {}

  async ngOnInit() {
    await this.loadEvents();
  }

  async loadEvents() {
    this.loading.set(true);
    try {
      const filters: HealthEventFilters = {};
      if (this.filterType() !== 'all') filters.eventType = this.filterType();
      if (this.filterStatus() !== 'all') filters.status = this.filterStatus();
      if (this.filterCategory() !== 'all') filters.category = this.filterCategory();

      const data = await this.healthEventsService.loadAllEvents(filters);
      this.events.set(data);
    } catch (err) {
      console.error('[Timeline] Failed to load events:', err);
      this.notifications.error('Failed to load health events');
    } finally {
      this.loading.set(false);
    }
  }

  applyFilters() {
    this.loadEvents();
  }

  // Display helpers
  getTypeLabel(type: string): string {
    return EVENT_TYPE_LABELS[type as HealthEventType] ?? type;
  }

  getTypeIcon(type: string): string {
    return EVENT_TYPE_ICONS[type as HealthEventType] ?? '';
  }

  getTypeColor(type: string): string {
    return EVENT_TYPE_COLORS[type as HealthEventType] ?? 'bg-gray-50 text-gray-600';
  }

  formatCategory(category: string): string {
    return category
      .split('_')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  formatDate(dateStr?: string | null): string {
    if (!dateStr) return 'Unknown date';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays === 0) return 'Today';
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return `${diffDays} days ago`;

      return date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
      });
    } catch {
      return dateStr;
    }
  }

  getStructuredKeys(data: Record<string, any>): string[] {
    return Object.keys(data).filter(k => data[k] !== null && data[k] !== undefined && data[k] !== '');
  }

  // Actions
  async verifyEvent(event: HealthEvent) {
    try {
      await this.healthEventsService.markVerified(event.id!);
      event.user_verified = true;
      this.notifications.success('Event verified');
    } catch {
      this.notifications.error('Failed to verify event');
    }
  }

  startEdit(event: HealthEvent) {
    this.editingEventId.set(event.id!);
    this.editTitle.set(event.title);
    this.editDescription.set(event.description ?? '');
  }

  cancelEdit() {
    this.editingEventId.set(null);
    this.editTitle.set('');
    this.editDescription.set('');
  }

  async saveEdit(event: HealthEvent) {
    try {
      await this.healthEventsService.updateEvent(event.id!, {
        title: this.editTitle(),
        description: this.editDescription() || null,
      });
      event.title = this.editTitle();
      event.description = this.editDescription() || null;
      this.cancelEdit();
      this.notifications.success('Event updated');
    } catch {
      this.notifications.error('Failed to update event');
    }
  }

  async markResolved(event: HealthEvent) {
    try {
      await this.healthEventsService.markResolved(event.id!);
      // Move from active to resolved
      const updated = this.events().map(e =>
        e.id === event.id ? { ...e, status: 'resolved' as const } : e
      );
      this.events.set(updated);
      this.notifications.success('Event marked as resolved');
    } catch {
      this.notifications.error('Failed to resolve event');
    }
  }

  async deleteEvent(event: HealthEvent) {
    try {
      await this.healthEventsService.deleteEvent(event.id!);
      this.events.set(this.events().filter(e => e.id !== event.id));
      this.notifications.success('Event deleted');
    } catch {
      this.notifications.error('Failed to delete event');
    }
  }

  navigateToChat() {
    this.router.navigate(['/chat']);
  }

  navigateToConversation(conversationId: string) {
    this.router.navigate(['/chat'], { queryParams: { conversation: conversationId } });
  }
}
