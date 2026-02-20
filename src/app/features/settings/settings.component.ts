import { Component, OnInit, signal, computed } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SupabaseService } from '../../core/services/supabase.service';
import { SettingsService, UserSettings, DashboardWidgetPrefs, ApiKeyInfo, DataSummary } from '../../core/services/settings.service';
import { ProfileService } from '../../core/services/profile.service';
import { HealthProfileService } from '../../core/services/health-profile.service';
import { UserProfile } from '../../core/models/user-profile.model';
import { NotificationService } from '../../core/services/notification.service';
import { InAppNotificationService, NotificationPreferences } from '../../core/services/in-app-notification.service';
import { AIConfigService, AI_FUNCTIONS, ModelInfo, FunctionMapping } from '../../core/services/ai-config.service';
import { SparklineComponent } from '../../shared/components/sparkline/sparkline.component';
import { ScreenService } from '../../core/services/screen.service';
import { FeatureModulesService, FeatureModules, MODULE_REGISTRY, ModuleInfo } from '../../core/services/feature-modules.service';

type SettingsTab = 'api_keys' | 'profile' | 'preferences' | 'modules' | 'data';

interface AIModel {
  id: string;
  name: string;
  provider: string;
  icon: string;
  status: 'idle' | 'testing' | 'connected' | 'failed';
  lastTestTime: string | null;
  lastResponseMs: number | null;
}

interface DiagnosticHistoryEntry {
  id: string;
  created_at: string;
  d2_status: string | null;
  d2_models_used: string[] | null;
  d2_total_cost: number | null;
  d2_started_at: string | null;
  d2_completed_at: string | null;
}

interface ApiKeyState {
  keyName: string;
  label: string;
  icon: string;
  description: string;
  helpUrl: string;
  info: ApiKeyInfo;
  inputValue: string;
  isEditing: boolean;
  isTesting: boolean;
  testResult: { success: boolean; message: string; details?: any } | null;
}

const API_KEY_CONFIGS: { keyName: string; label: string; icon: string; description: string; helpUrl: string }[] = [
  { keyName: 'openrouter', label: 'OpenRouter', icon: '\uD83C\uDF10', description: 'Access Claude, GPT, Gemini, Llama & 100+ models via one API', helpUrl: 'https://openrouter.ai/keys' },
  { keyName: 'google_ai', label: 'Google AI (Gemini)', icon: '\uD83D\uDD37', description: 'Direct access to Gemini models \u2014 often cheaper than OpenRouter', helpUrl: 'https://aistudio.google.com/apikey' },
  { keyName: 'anthropic', label: 'Anthropic (Direct)', icon: '\uD83D\uDFE0', description: 'Direct Claude access \u2014 optional, also works via OpenRouter', helpUrl: 'https://console.anthropic.com/settings/keys' },
  { keyName: 'deepgram', label: 'Deepgram', icon: '\uD83C\uDFA4', description: 'Speech-to-text for voice diary entries', helpUrl: 'https://console.deepgram.com' },
  { keyName: 'elevenlabs', label: 'ElevenLabs', icon: '\uD83D\uDD0A', description: 'Text-to-speech for Dr. Arjun voice responses', helpUrl: 'https://elevenlabs.io' },
];

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [DatePipe, FormsModule, SparklineComponent],
  template: `
    <div class="space-y-6 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div>
        <h1 class="text-xl font-bold font-display" style="color: var(--hg-text-primary);">Settings</h1>
        <p class="text-xs mt-0.5" style="color: var(--hg-text-secondary);">
          API keys, profile, preferences, and data management
        </p>
      </div>

      <!-- ============================================ -->
      <!-- Tab Bar                                       -->
      <!-- ============================================ -->
      <div class="flex gap-1 border-b border-[var(--hg-border-light)] -mb-px overflow-x-auto">
        <button (click)="activeTab.set('api_keys')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors"
          [class]="activeTab() === 'api_keys' ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'">
          🔑 API Keys
        </button>
        <button (click)="activeTab.set('profile')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors"
          [class]="activeTab() === 'profile' ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'">
          👤 Profile
        </button>
        <button (click)="activeTab.set('preferences')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors"
          [class]="activeTab() === 'preferences' ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'">
          ⚙️ Preferences
        </button>
        <button (click)="activeTab.set('modules')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors"
          [class]="activeTab() === 'modules' ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'">
          🧩 Modules
        </button>
        <button (click)="activeTab.set('data')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors"
          [class]="activeTab() === 'data' ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'">
          📊 Data Management
        </button>
      </div>

      <!-- ============================================ -->
      <!-- TAB 1: API KEYS & SERVICES                    -->
      <!-- ============================================ -->
      @if (activeTab() === 'api_keys') {
        <div class="space-y-4">
          <div>
            <h2 class="text-sm font-bold font-display" style="color: var(--hg-text-primary);">API Keys & Services</h2>
            <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Manage your API keys for AI, voice, and speech services</p>
          </div>

          <!-- API Key Cards -->
          @for (key of apiKeyStates(); track key.keyName) {
            <div class="card card-p-md">
              <div class="flex items-center justify-between mb-2">
                <div class="flex items-center gap-2">
                  <span class="text-lg">{{ key.icon }}</span>
                  <div>
                    <h3 class="text-sm font-bold" style="color: var(--hg-text-primary);">{{ key.label }}</h3>
                    <p class="text-[10px]" style="color: var(--hg-text-secondary);">{{ key.description }}</p>
                  </div>
                </div>
                <span class="text-xs font-medium px-2 py-0.5 rounded-full"
                  [class]="key.info.is_set ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'">
                  {{ key.info.is_set ? '✅ Active' : '⚠️ Not Set' }}
                </span>
              </div>

              <!-- Status info -->
              @if (key.info.is_set) {
                <div class="text-[10px] mb-2" style="color: var(--hg-text-tertiary);">
                  @if (key.info.last_tested_at) {
                    Last tested: {{ key.info.last_tested_at | date:'MMM d, h:mm a' }} —
                    <span [class]="key.info.last_test_result === 'success' ? 'text-green-600' : key.info.last_test_result === 'failed' ? 'text-red-500' : 'text-gray-400'">
                      {{ key.info.last_test_result === 'success' ? '✅ Valid' : key.info.last_test_result === 'failed' ? '❌ Failed' : '⏳ Untested' }}
                    </span>
                  } @else {
                    <span style="color: var(--hg-text-tertiary);">Not yet tested</span>
                  }
                </div>
              }

              <!-- Edit Mode -->
              @if (key.isEditing) {
                <div class="flex gap-2 mt-3">
                  <input [type]="'password'"
                    [(ngModel)]="key.inputValue"
                    placeholder="Paste your API key here"
                    class="form-input flex-1 text-xs font-mono">
                  <button (click)="testAndSaveKey(key)"
                    [disabled]="!key.inputValue || key.isTesting"
                    class="btn-primary btn-sm">
                    {{ key.isTesting ? '🔄 Testing...' : '🧪 Test & Save' }}
                  </button>
                  <button (click)="key.isEditing = false; key.inputValue = ''; key.testResult = null"
                    class="btn-secondary btn-sm">
                    Cancel
                  </button>
                </div>

                @if (key.testResult) {
                  <div class="mt-2 p-2 rounded-lg text-xs"
                    [class]="key.testResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'">
                    {{ key.testResult.success ? '✅' : '❌' }} {{ key.testResult.message }}
                    @if (key.testResult.details?.characters_used != null) {
                      <br>Characters: {{ key.testResult.details.characters_used }} / {{ key.testResult.details.character_limit }} used
                    }
                  </div>
                }
              } @else {
                <!-- Action Buttons -->
                <div class="flex gap-2 mt-2">
                  @if (key.info.is_set) {
                    <button (click)="testSavedKey(key)" [disabled]="key.isTesting"
                      class="btn-secondary btn-sm">
                      {{ key.isTesting ? '🔄...' : '🧪 Test Key' }}
                    </button>
                    <button (click)="key.isEditing = true; key.inputValue = ''; key.testResult = null"
                      class="btn-secondary btn-sm">
                      🔄 Change Key
                    </button>
                    <button (click)="removeKey(key)"
                      class="btn-danger btn-sm">
                      🗑️ Remove
                    </button>
                  } @else {
                    <button (click)="key.isEditing = true; key.inputValue = ''; key.testResult = null"
                      class="btn-primary btn-sm">
                      ➕ Add Key
                    </button>
                  }
                </div>

                @if (!key.info.is_set) {
                  <p class="text-[10px] mt-2" style="color: var(--hg-text-tertiary);">💡 Get a key at <a [href]="key.helpUrl" target="_blank" class="hover:underline" style="color: var(--hg-brand);">{{ key.helpUrl }}</a></p>
                }

                @if (key.testResult) {
                  <div class="mt-2 p-2 rounded-lg text-xs"
                    [class]="key.testResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'">
                    {{ key.testResult.success ? '✅' : '❌' }} {{ key.testResult.message }}
                  </div>
                }
              }
            </div>
          }

          <!-- AI Model Testing (existing) -->
          <div class="space-y-3 mt-6">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold font-display flex items-center gap-2" style="color: var(--hg-text-primary);">
                <svg class="w-4 h-4" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
                </svg>
                AI Model Testing
              </h2>
              <button (click)="testAllModels()" [disabled]="testingAll()"
                class="btn-primary text-xs flex items-center gap-1.5" [class.opacity-50]="testingAll()">
                @if (testingAll()) {
                  <div class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Testing All...
                } @else {
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
                  Test All Models
                }
              </button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              @for (model of models(); track model.id) {
                <div class="card card-p-md transition-all" [class]="getModelCardClass(model)">
                  <div class="flex items-center justify-between mb-3">
                    <div class="flex items-center gap-2">
                      <span class="text-xl">{{ model.icon }}</span>
                      <div>
                        <h3 class="text-sm font-bold" style="color: var(--hg-text-primary);">{{ model.name }}</h3>
                        <p class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ model.provider }}</p>
                      </div>
                    </div>
                    <span class="text-sm">
                      @if (model.status === 'connected') { ✅ }
                      @else if (model.status === 'failed') { ❌ }
                      @else if (model.status === 'testing') { ⏳ }
                      @else { <span class="inline-block w-2.5 h-2.5 rounded-full bg-gray-300"></span> }
                    </span>
                  </div>
                  <div class="mb-3 px-2 py-1.5 rounded-lg border border-[var(--hg-border-subtle)]" style="background: var(--hg-bg-primary);">
                    <p class="text-[10px] font-mono break-all" style="color: var(--hg-text-secondary);">{{ model.id }}</p>
                  </div>
                  <div class="mb-3">
                    @if (model.lastResponseMs !== null) {
                      <span class="text-[11px]" style="color: var(--hg-text-secondary);">Response: <span class="font-semibold" [class]="getLatencyColor(model.lastResponseMs)">{{ model.lastResponseMs }}ms</span></span>
                    } @else if (model.status === 'failed') {
                      <span class="text-[11px] text-[var(--color-danger-600)]">Connection failed</span>
                    } @else {
                      <p class="text-[11px] italic" style="color: var(--hg-text-tertiary);">Not yet tested</p>
                    }
                  </div>
                  <button (click)="testModel(model.id)" [disabled]="model.status === 'testing'"
                    class="w-full py-1.5 px-3 rounded-lg text-xs font-medium border transition-all flex items-center justify-center gap-1.5"
                    [class]="model.status === 'testing' ? 'bg-gray-50 border-gray-200 text-gray-400' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'">
                    @if (model.status === 'testing') {
                      <div class="w-3 h-3 border-2 border-primary-500 border-t-transparent rounded-full animate-spin"></div> Testing...
                    } @else { Test Connection }
                  </button>
                </div>
              }
            </div>

            @if (allTestsComplete()) {
              <div class="card p-3 flex items-center gap-3"
                [class]="allTestsPassed() ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'">
                <p class="text-xs font-semibold" [class]="allTestsPassed() ? 'text-green-800' : 'text-amber-800'">
                  {{ allTestsPassed() ? '✅ All models connected — avg ' + getAverageResponseTime() + 'ms' : '⚠️ ' + getConnectedCount() + '/' + models().length + ' models connected' }}
                </p>
              </div>
            }
          </div>

          <!-- Diagnostic History -->
          <div class="space-y-3">
            <h2 class="text-sm font-bold font-display flex items-center gap-2" style="color: var(--hg-text-primary);">
              <svg class="w-4 h-4" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
              </svg>
              Diagnostic History
            </h2>

            @if (historyLoading()) {
              <div class="space-y-2">
                @for (i of [1,2,3]; track i) {
                  <div class="card card-p-md"><div class="h-8 rounded animate-pulse" style="background: var(--hg-bg-tertiary);"></div></div>
                }
              </div>
            } @else if (diagnosticHistory().length === 0) {
              <div class="card card-p-lg text-center">
                <p class="text-xs" style="color: var(--hg-text-secondary);">No diagnostic runs yet</p>
              </div>
            } @else {
              <div class="card overflow-hidden divide-y divide-[var(--hg-border-subtle)]">
                @for (entry of diagnosticHistory(); track entry.id) {
                  <div class="px-4 py-3 flex items-center gap-3 hover:bg-[var(--hg-bg-primary)] transition-colors">
                    <div class="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" [class]="getHistoryStatusBg(entry.d2_status)">
                      @if (entry.d2_status === 'completed' || entry.d2_status === 'partial') {
                        <svg class="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                      } @else if (entry.d2_status === 'failed') {
                        <svg class="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                      } @else {
                        <div class="w-4 h-4 border-2 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
                      }
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ entry.created_at | date:'MMM d, y - h:mm a' }}</span>
                        <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold border" [class]="getHistoryStatusColor(entry.d2_status)">{{ getHistoryStatusLabel(entry.d2_status) }}</span>
                      </div>
                      <div class="flex items-center gap-3 mt-1 flex-wrap">
                        @if (entry.d2_models_used?.length) {
                          <div class="flex items-center gap-1">
                            <span class="text-[10px]" style="color: var(--hg-text-tertiary);">Models:</span>
                            @for (modelId of entry.d2_models_used; track modelId) {
                              <span class="inline-flex items-center justify-center w-4 h-4 rounded text-[8px] font-bold" [class]="getModelBadgeColor(modelId)">{{ getModelShortLabel(modelId) }}</span>
                            }
                          </div>
                        }
                        @if (entry.d2_total_cost) { <span class="text-[10px]" style="color: var(--hg-text-tertiary);">Cost: <span class="font-medium" style="color: var(--hg-text-secondary);">{{ formatCost(entry.d2_total_cost) }}</span></span> }
                        @if (getHistoryDuration(entry); as duration) { <span class="text-[10px]" style="color: var(--hg-text-tertiary);">Duration: <span class="font-medium" style="color: var(--hg-text-secondary);">{{ duration }}s</span></span> }
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
          </div>

          <!-- ============================================ -->
          <!-- PART 2: MODEL REGISTRY                       -->
          <!-- ============================================ -->
          <div class="space-y-3 mt-6">
            <div class="flex items-center justify-between">
              <div>
                <h2 class="text-sm font-bold font-display flex items-center gap-2" style="color: var(--hg-text-primary);">
                  <svg class="w-4 h-4" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
                  </svg>
                  Model Registry
                </h2>
                <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Discover and enable models from your API providers</p>
              </div>
              <button (click)="discoverModels()" [disabled]="aiConfig.fetchingModels()"
                class="btn-primary text-xs flex items-center gap-1.5" [class.opacity-50]="aiConfig.fetchingModels()">
                @if (aiConfig.fetchingModels()) {
                  <div class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Discovering...
                } @else {
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
                  Discover Models
                }
              </button>
            </div>

            <!-- Search / Filter -->
            @if (aiConfig.availableModels().length > 0) {
              <div class="flex gap-2">
                <input type="text" [(ngModel)]="modelSearchQuery" placeholder="Search models..."
                  class="form-input flex-1 text-xs">
                <select [(ngModel)]="modelFilterProvider" class="form-select text-xs">
                  <option value="">All Providers</option>
                  <option value="anthropic">Anthropic</option>
                  <option value="google">Google</option>
                  <option value="openai">OpenAI</option>
                  <option value="meta">Meta</option>
                  <option value="deepseek">DeepSeek</option>
                  <option value="mistral">Mistral</option>
                  <option value="qwen">Qwen</option>
                  <option value="cohere">Cohere</option>
                </select>
              </div>

              <!-- Selected count -->
              <div class="flex items-center justify-between">
                <p class="text-[10px]" style="color: var(--hg-text-secondary);">
                  {{ aiConfig.selectedModels().length }} models enabled \u00B7 {{ getFilteredModels().length }} of {{ aiConfig.availableModels().length }} shown
                </p>
              </div>

              <!-- Model grid -->
              <div class="grid grid-cols-1 gap-2 max-h-80 overflow-y-auto pr-1">
                @for (model of getFilteredModels(); track model.model_id) {
                  <div class="card card-p-sm flex items-center gap-3 cursor-pointer transition-all hover:shadow-sm"
                    [class]="aiConfig.isModelSelected(model) ? 'border-primary-300 bg-primary-50/40' : ''"
                    (click)="toggleModel(model)">
                    <div class="flex-shrink-0">
                      <div class="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold"
                        [class]="getProviderBg(model.provider)">
                        {{ getProviderInitial(model.provider) }}
                      </div>
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-1.5">
                        <p class="text-xs font-semibold truncate" style="color: var(--hg-text-primary);">{{ model.model_name }}</p>
                        @if (model.supports_vision) { <span class="text-[8px] px-1 py-0.5 bg-blue-100 text-blue-600 rounded font-bold">\uD83D\uDC41</span> }
                        @if (model.supports_tools) { <span class="text-[8px] px-1 py-0.5 bg-purple-100 text-purple-600 rounded font-bold">\uD83D\uDD27</span> }
                      </div>
                      <p class="text-[10px] font-mono truncate" style="color: var(--hg-text-tertiary);">{{ model.model_id }}</p>
                      <div class="flex gap-3 mt-0.5">
                        @if (model.cost_input_per_m != null) {
                          <span class="text-[10px]" style="color: var(--hg-text-tertiary);">\u2B06 {{ '$' + model.cost_input_per_m.toFixed(2) }}/M</span>
                        }
                        @if (model.cost_output_per_m != null) {
                          <span class="text-[10px]" style="color: var(--hg-text-tertiary);">\u2B07 {{ '$' + model.cost_output_per_m.toFixed(2) }}/M</span>
                        }
                        @if (model.context_window) {
                          <span class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ (model.context_window / 1000).toFixed(0) }}K ctx</span>
                        }
                      </div>
                    </div>
                    <div class="flex-shrink-0">
                      <div class="w-5 h-5 rounded border-2 flex items-center justify-center transition-colors"
                        [class]="aiConfig.isModelSelected(model) ? 'bg-primary-600 border-primary-600' : 'border-gray-300'">
                        @if (aiConfig.isModelSelected(model)) {
                          <svg class="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                        }
                      </div>
                    </div>
                  </div>
                }
              </div>
            } @else if (!aiConfig.fetchingModels()) {
              <div class="card card-p-lg text-center">
                <p class="text-3xl mb-2">\uD83D\uDD0D</p>
                <p class="text-xs" style="color: var(--hg-text-secondary);">Click "Discover Models" to fetch available models from your API providers</p>
                <p class="text-[10px] mt-1" style="color: var(--hg-text-tertiary);">Requires at least one active API key (OpenRouter or Google AI)</p>
              </div>
            }
          </div>

          <!-- ============================================ -->
          <!-- PART 3: FUNCTION \u2192 MODEL MAPPING             -->
          <!-- ============================================ -->
          <div class="space-y-3 mt-6">
            <div class="flex items-center justify-between">
              <div>
                <h2 class="text-sm font-bold font-display flex items-center gap-2" style="color: var(--hg-text-primary);">
                  <svg class="w-4 h-4" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/>
                  </svg>
                  Function \u2192 Model Mapping
                </h2>
                <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Assign which AI model powers each feature</p>
              </div>
              <button (click)="resetMappings()"
                class="btn-secondary btn-sm">
                \u21BA Reset Defaults
              </button>
            </div>

            @for (category of functionCategories; track category.key) {
              <div class="space-y-2">
                <h3 class="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5" style="color: var(--hg-text-secondary);">
                  {{ category.icon }} {{ category.label }}
                </h3>

                @for (fn of getFunctionsForCategory(category.key); track fn.function_name) {
                  <div class="card card-p-sm">
                    <div class="flex items-center gap-3">
                      <span class="text-lg flex-shrink-0">{{ fn.icon }}</span>
                      <div class="flex-1 min-w-0">
                        <p class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ fn.label }}</p>
                        <p class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ fn.description }}</p>
                      </div>
                      <div class="flex-shrink-0 w-52">
                        <select [ngModel]="fn.model_id + '|' + fn.provider_route"
                          (ngModelChange)="onFunctionModelChange(fn.function_name, $event)"
                          class="form-select w-full text-[11px] appearance-auto cursor-pointer">
                          <!-- Default option for this function -->
                          <option [value]="fn.default_model_id + '|openrouter'">
                            {{ getShortModelName(fn.default_model_id) }} (default)
                          </option>
                          <!-- All available models: built-in defaults + user-selected -->
                          @for (m of getAllDropdownModels(); track m.model_id + m.provider_route) {
                            @if (m.model_id !== fn.default_model_id || m.provider_route !== 'openrouter') {
                              <option [value]="m.model_id + '|' + m.provider_route">
                                {{ getShortModelName(m.model_id) }}
                              </option>
                            }
                          }
                        </select>
                      </div>
                    </div>
                    @if (fn.model_id !== fn.default_model_id) {
                      <div class="mt-1.5 flex items-center gap-1">
                        <span class="text-[9px] px-1.5 py-0.5 bg-amber-50 text-amber-600 rounded font-medium border border-amber-200">Custom</span>
                        <span class="text-[9px]" style="color: var(--hg-text-tertiary);">Default: {{ getShortModelName(fn.default_model_id) }}</span>
                      </div>
                    }
                  </div>
                }
              </div>
            }
          </div>

          <!-- ============================================ -->
          <!-- PART 4: COST DASHBOARD                       -->
          <!-- ============================================ -->
          <div class="space-y-3 mt-6">
            <div class="flex items-center justify-between">
              <div>
                <h2 class="text-sm font-bold font-display flex items-center gap-2" style="color: var(--hg-text-primary);">
                  <svg class="w-4 h-4" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  AI Cost Dashboard
                </h2>
                <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Track your AI usage and costs across all features</p>
              </div>
              <button (click)="refreshUsage()" [disabled]="aiConfig.loadingUsage()"
                class="btn-secondary btn-sm">
                {{ aiConfig.loadingUsage() ? '\uD83D\uDD04...' : '\uD83D\uDD04 Refresh' }}
              </button>
            </div>

            @if (aiConfig.loadingUsage()) {
              <div class="space-y-2">
                @for (i of [1,2,3]; track i) {
                  <div class="card card-p-md"><div class="h-12 rounded animate-pulse" style="background: var(--hg-bg-tertiary);"></div></div>
                }
              </div>
            } @else if (aiConfig.usageSummary()) {
              <!-- Cost Summary Cards -->
              <div class="grid grid-cols-3 gap-2">
                <div class="card card-p-sm text-center">
                  <p class="text-[10px] mb-0.5" style="color: var(--hg-text-secondary);">Today</p>
                  <p class="text-lg font-bold" style="color: var(--hg-text-primary);">{{ formatCost(aiConfig.usageSummary()!.total_cost_today) }}</p>
                  <p class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ aiConfig.usageSummary()!.total_calls_today }} calls</p>
                </div>
                <div class="card card-p-sm text-center">
                  <p class="text-[10px] mb-0.5" style="color: var(--hg-text-secondary);">7 Days</p>
                  <p class="text-lg font-bold" style="color: var(--hg-text-primary);">{{ formatCost(aiConfig.usageSummary()!.total_cost_7d) }}</p>
                </div>
                <div class="card card-p-sm text-center">
                  <p class="text-[10px] mb-0.5" style="color: var(--hg-text-secondary);">30 Days</p>
                  <p class="text-lg font-bold" style="color: var(--hg-brand);">{{ formatCost(aiConfig.usageSummary()!.total_cost_30d) }}</p>
                  <p class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ aiConfig.usageSummary()!.total_calls_30d }} calls</p>
                </div>
              </div>

              <!-- Daily Cost Sparkline -->
              @if (getCostSparklineData().length > 1) {
                <div class="card card-p-sm">
                  <div class="flex items-center justify-between mb-2">
                    <p class="text-[11px] font-semibold" style="color: var(--hg-text-primary);">Daily Cost (30d)</p>
                    <p class="text-[10px]" style="color: var(--hg-text-tertiary);">Max: {{ formatCost(getMaxDailyCost()) }}/day</p>
                  </div>
                  <app-sparkline [data]="getCostSparklineData()" [width]="screenService.isMobile() ? 280 : 500" [height]="40" color="#8b5cf6" fillColor="#8b5cf6" />
                </div>
              }

              <!-- Usage by Function -->
              @if (aiConfig.usageByFunction().length > 0) {
                <div class="card card-p-sm space-y-2">
                  <p class="text-[11px] font-semibold" style="color: var(--hg-text-primary);">Cost by Function</p>
                  @for (fn of aiConfig.usageByFunction(); track fn.function_name) {
                    <div class="flex items-center gap-2">
                      <span class="text-sm flex-shrink-0">{{ getFunctionIcon(fn.function_name) }}</span>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between mb-0.5">
                          <p class="text-[11px] font-medium truncate" style="color: var(--hg-text-primary);">{{ getFunctionLabel(fn.function_name) }}</p>
                          <span class="text-[11px] font-semibold" style="color: var(--hg-text-primary);">{{ formatCost(fn.total_cost) }}</span>
                        </div>
                        <div class="w-full rounded-full h-1.5" style="background: var(--hg-bg-tertiary);">
                          <div class="h-1.5 rounded-full transition-all bg-[var(--hg-brand)]" [style.width.%]="getCostPercentage(fn.total_cost)"></div>
                        </div>
                        <div class="flex justify-between mt-0.5">
                          <span class="text-[9px]" style="color: var(--hg-text-tertiary);">{{ fn.total_calls }} calls \u00B7 avg {{ formatCost(fn.avg_cost) }}/call</span>
                          <span class="text-[9px]" style="color: var(--hg-text-tertiary);">{{ fn.avg_latency_ms.toFixed(0) }}ms avg</span>
                        </div>
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- Usage by Model -->
              @if (aiConfig.usageByModel().length > 0) {
                <div class="card card-p-sm space-y-2">
                  <p class="text-[11px] font-semibold" style="color: var(--hg-text-primary);">Cost by Model</p>
                  @for (m of aiConfig.usageByModel(); track m.model_id) {
                    <div class="flex items-center gap-2">
                      <div class="w-6 h-6 rounded flex items-center justify-center text-[9px] font-bold flex-shrink-0"
                        [class]="getProviderBg(getProviderFromModelId(m.model_id))">
                        {{ getProviderInitial(getProviderFromModelId(m.model_id)) }}
                      </div>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between">
                          <p class="text-[11px] font-medium truncate" style="color: var(--hg-text-primary);">{{ getShortModelName(m.model_id) }}</p>
                          <span class="text-[11px] font-semibold" style="color: var(--hg-text-primary);">{{ formatCost(m.total_cost) }}</span>
                        </div>
                        <span class="text-[9px]" style="color: var(--hg-text-tertiary);">{{ m.total_calls }} calls \u00B7 {{ (m.total_input_tokens / 1000).toFixed(1) }}K in \u00B7 {{ (m.total_output_tokens / 1000).toFixed(1) }}K out</span>
                      </div>
                    </div>
                  }
                </div>
              }
            } @else {
              <div class="card card-p-lg text-center">
                <p class="text-3xl mb-2">\uD83D\uDCB0</p>
                <p class="text-xs" style="color: var(--hg-text-secondary);">No usage data yet</p>
                <p class="text-[10px] mt-1" style="color: var(--hg-text-tertiary);">AI usage costs will appear here after your first AI-powered action</p>
              </div>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB 2: PROFILE                                -->
      <!-- ============================================ -->
      @if (activeTab() === 'profile') {
        <div class="space-y-4">
          <div>
            <h2 class="text-sm font-bold font-display" style="color: var(--hg-text-primary);">Profile</h2>
            <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Your information is used to personalize AI diagnoses and recommendations</p>
          </div>

          <div class="card card-p-lg space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="form-label">Display Name</label>
                <input type="text" [(ngModel)]="profileForm.full_name" placeholder="Your name"
                  class="form-input w-full text-sm">
              </div>
              <div>
                <label class="form-label">Date of Birth</label>
                <input type="date" [(ngModel)]="profileForm.date_of_birth"
                  class="form-input w-full text-sm">
              </div>
              <div>
                <label class="form-label">Sex</label>
                <select [(ngModel)]="profileForm.sex"
                  class="form-select w-full text-sm">
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="form-label">Blood Type</label>
                <select [(ngModel)]="profileForm.blood_type"
                  class="form-select w-full text-sm">
                  <option value="">Select</option>
                  <option value="A+">A+</option><option value="A-">A-</option>
                  <option value="B+">B+</option><option value="B-">B-</option>
                  <option value="AB+">AB+</option><option value="AB-">AB-</option>
                  <option value="O+">O+</option><option value="O-">O-</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>
              <div>
                <label class="form-label">Height (cm)</label>
                <input type="number" [(ngModel)]="profileForm.height_cm" placeholder="170"
                  class="form-input w-full text-sm">
              </div>
              <div>
                <label class="form-label">Weight (kg)</label>
                <input type="number" [(ngModel)]="profileForm.weight_kg" placeholder="70"
                  class="form-input w-full text-sm">
              </div>
            </div>

            <div class="flex items-start gap-2 p-2 rounded-lg bg-[var(--hg-brand-bg)]">
              <span class="text-xs">ℹ️</span>
              <p class="text-[10px]" style="color: var(--hg-brand);">This info helps our AI provide accurate, age and gender-appropriate health advice.</p>
            </div>

            <div class="flex items-center gap-3">
              <button (click)="saveProfile()" [disabled]="savingProfile()"
                class="btn-primary btn-md">
                {{ savingProfile() ? 'Saving...' : 'Save Profile' }}
              </button>
              @if (profileSaved()) {
                <span class="text-xs text-green-600 font-medium">✅ Saved</span>
              }
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB 3: PREFERENCES                            -->
      <!-- ============================================ -->
      @if (activeTab() === 'preferences') {
        <div class="space-y-4">
          <div>
            <h2 class="text-sm font-bold font-display" style="color: var(--hg-text-primary);">Preferences</h2>
            <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Customize your experience</p>
          </div>

          <!-- Voice Settings -->
          <div class="card card-p-lg space-y-3">
            <h3 class="text-xs font-bold flex items-center gap-1.5" style="color: var(--hg-text-primary);">🎤 Voice Settings</h3>

            <div>
              <label class="form-label">Voice input language</label>
              <div class="flex gap-3">
                @for (lang of ['en', 'hi', 'hinglish']; track lang) {
                  <label class="flex items-center gap-1.5 text-xs cursor-pointer" style="color: var(--hg-text-primary);">
                    <input type="radio" name="voice_language" [value]="lang"
                      [checked]="prefs().voice_language === lang"
                      (change)="updatePref('voice_language', lang)"
                      class="text-primary-600 focus:ring-primary-500">
                    {{ lang === 'en' ? 'English' : lang === 'hi' ? 'Hindi' : 'Hinglish' }}
                  </label>
                }
              </div>
            </div>

            <div>
              <label class="form-label">Dr. Arjun voice speed: {{ prefs().tts_speed }}x</label>
              <input type="range" min="0.5" max="2.0" step="0.1" [value]="prefs().tts_speed"
                (input)="updatePref('tts_speed', +$any($event.target).value)"
                class="w-full accent-primary-600">
              <div class="flex justify-between text-[10px]" style="color: var(--hg-text-tertiary);">
                <span>0.5x Slow</span>
                <span>1.0x Normal</span>
                <span>2.0x Fast</span>
              </div>
            </div>

            <div>
              <label class="form-label">Speech recognition language</label>
              <div class="flex gap-3">
                @for (lang of ['en', 'hi']; track lang) {
                  <label class="flex items-center gap-1.5 text-xs cursor-pointer" style="color: var(--hg-text-primary);">
                    <input type="radio" name="stt_language" [value]="lang"
                      [checked]="prefs().stt_language === lang"
                      (change)="updatePref('stt_language', lang)"
                      class="text-primary-600 focus:ring-primary-500">
                    {{ lang === 'en' ? 'English' : 'Hindi' }}
                  </label>
                }
              </div>
            </div>
          </div>

          <!-- Dashboard Widgets -->
          <div class="card card-p-lg space-y-3">
            <h3 class="text-xs font-bold flex items-center gap-1.5" style="color: var(--hg-text-primary);">📊 Dashboard Widgets</h3>
            <p class="text-[10px]" style="color: var(--hg-text-tertiary);">Choose which widgets appear on your dashboard</p>

            @for (widget of widgetList; track widget.key) {
              <label class="flex items-center justify-between cursor-pointer py-1">
                <span class="text-xs" style="color: var(--hg-text-primary);">{{ widget.label }}</span>
                <div class="relative">
                  <input type="checkbox" [checked]="prefs().dashboard_widgets[widget.key]"
                    (change)="toggleWidget(widget.key)"
                    class="sr-only peer">
                  <div class="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:bg-primary-600 transition-colors"></div>
                  <div class="absolute left-[2px] top-[2px] bg-white w-4 h-4 rounded-full shadow transition-transform peer-checked:translate-x-4"></div>
                </div>
              </label>
            }
          </div>

          <!-- Diary Settings -->
          <div class="card card-p-lg space-y-3">
            <h3 class="text-xs font-bold flex items-center gap-1.5" style="color: var(--hg-text-primary);">📝 Diary Settings</h3>

            <div>
              <label class="form-label">Default input mode</label>
              <div class="flex gap-3">
                @for (mode of ['text', 'voice', 'photo']; track mode) {
                  <label class="flex items-center gap-1.5 text-xs cursor-pointer" style="color: var(--hg-text-primary);">
                    <input type="radio" name="diary_default_input" [value]="mode"
                      [checked]="prefs().diary_default_input === mode"
                      (change)="updatePref('diary_default_input', mode)"
                      class="text-primary-600 focus:ring-primary-500">
                    {{ mode === 'text' ? '⌨️ Text' : mode === 'voice' ? '🎤 Voice' : '📸 Photo' }}
                  </label>
                }
              </div>
            </div>
          </div>

          <!-- Units -->
          <div class="card card-p-lg space-y-3">
            <h3 class="text-xs font-bold flex items-center gap-1.5" style="color: var(--hg-text-primary);">📏 Units</h3>

            <div class="flex items-center gap-6">
              <div>
                <label class="form-label">Weight</label>
                <div class="flex gap-3">
                  @for (unit of ['kg', 'lbs']; track unit) {
                    <label class="flex items-center gap-1.5 text-xs cursor-pointer" style="color: var(--hg-text-primary);">
                      <input type="radio" name="units_weight" [value]="unit"
                        [checked]="prefs().units_weight === unit"
                        (change)="updatePref('units_weight', unit)"
                        class="text-primary-600 focus:ring-primary-500">
                      {{ unit }}
                    </label>
                  }
                </div>
              </div>
              <div>
                <label class="form-label">Height</label>
                <div class="flex gap-3">
                  @for (unit of ['cm', 'ft_in']; track unit) {
                    <label class="flex items-center gap-1.5 text-xs cursor-pointer" style="color: var(--hg-text-primary);">
                      <input type="radio" name="units_height" [value]="unit"
                        [checked]="prefs().units_height === unit"
                        (change)="updatePref('units_height', unit)"
                        class="text-primary-600 focus:ring-primary-500">
                      {{ unit === 'cm' ? 'cm' : 'ft/in' }}
                    </label>
                  }
                </div>
              </div>
            </div>
          </div>

          <!-- Notification Preferences -->
          <div class="card card-p-lg space-y-3">
            <h3 class="text-xs font-bold flex items-center gap-1.5" style="color: var(--hg-text-primary);">🔔 Notification Preferences</h3>
            <p class="text-[10px]" style="color: var(--hg-text-tertiary);">Choose which in-app notifications you receive</p>

            @for (pref of notifPrefList; track pref.key) {
              <label class="flex items-center justify-between cursor-pointer py-1">
                <span class="text-xs" style="color: var(--hg-text-primary);">{{ pref.icon }} {{ pref.label }}</span>
                <div class="relative">
                  <input type="checkbox" [checked]="notifPrefs()[pref.key]"
                    (change)="toggleNotifPref(pref.key)"
                    class="sr-only peer">
                  <div class="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:bg-primary-600 transition-colors"></div>
                  <div class="absolute left-[2px] top-[2px] bg-white w-4 h-4 rounded-full shadow transition-transform peer-checked:translate-x-4"></div>
                </div>
              </label>
            }

            <!-- Browser Notifications -->
            <div class="pt-3 border-t border-[var(--hg-border-subtle)]">
              <div class="flex items-center justify-between">
                <div>
                  <span class="text-xs font-medium" style="color: var(--hg-text-primary);">🌐 Browser Notifications</span>
                  <p class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">Get notified even when the app is in the background</p>
                </div>
                @if (inAppNotifService.browserPermission() === 'granted' && notifPrefs().browser_notifications) {
                  <div class="flex items-center gap-2">
                    <span class="text-[10px] text-green-600 font-medium">✅ Enabled</span>
                    <button (click)="toggleNotifPref('browser_notifications')"
                      class="btn-secondary btn-sm text-[10px]">
                      Disable
                    </button>
                  </div>
                } @else if (inAppNotifService.browserPermission() === 'denied') {
                  <span class="text-[10px] text-red-500 font-medium">🚫 Blocked by browser</span>
                } @else {
                  <button (click)="enableBrowserNotifications()"
                    class="btn-primary btn-sm">
                    Enable
                  </button>
                }
              </div>
              @if (inAppNotifService.browserPermission() === 'denied') {
                <p class="text-[10px] mt-1" style="color: var(--hg-text-tertiary);">To enable, allow notifications for this site in your browser settings.</p>
              }
            </div>
          </div>

          <!-- Save indicator -->
          @if (prefsSaved()) {
            <div class="text-xs text-green-600 font-medium text-right">✓ Saved</div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB: FEATURE MODULES                           -->
      <!-- ============================================ -->
      @if (activeTab() === 'modules') {
        <div class="space-y-4">
          <div>
            <h2 class="text-sm font-bold font-display" style="color: var(--hg-text-primary);">Feature Modules</h2>
            <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Enable or disable features to customize your experience. Disabled modules are hidden from navigation and dashboard. Your data is never deleted.</p>
          </div>

          @for (group of moduleGroups; track group.group) {
            <div class="card card-p-md">
              <h3 class="text-xs font-bold flex items-center gap-1.5 mb-3 uppercase tracking-wider" style="color: var(--hg-text-primary);">
                {{ group.icon }} {{ group.label }}
              </h3>

              <div class="space-y-1">
                @for (mod of group.modules; track mod.key) {
                  <div class="list-item rounded-xl hover:bg-[var(--hg-bg-primary)] transition-colors border-b-0 py-2.5 px-3">
                    <div class="flex items-center gap-3 flex-1 min-w-0">
                      <span class="text-lg">{{ mod.icon }}</span>
                      <div class="min-w-0">
                        <p class="text-[12px] font-medium truncate" style="color: var(--hg-text-primary);">{{ mod.label }}</p>
                        <p class="text-[10px] truncate" style="color: var(--hg-text-tertiary);">{{ mod.description }}</p>
                      </div>
                    </div>

                    <!-- Toggle Switch -->
                    <div class="relative flex-shrink-0 ml-3">
                      <input type="checkbox"
                        [checked]="featureModulesService.modules()[mod.key]"
                        (change)="onModuleToggle(mod.key, !featureModulesService.modules()[mod.key])"
                        class="sr-only peer">
                      <button
                        (click)="onModuleToggle(mod.key, !featureModulesService.modules()[mod.key])"
                        class="w-9 h-5 rounded-full transition-colors"
                        [class]="featureModulesService.modules()[mod.key] ? 'bg-primary-600' : 'bg-gray-200'"
                        role="switch"
                        [attr.aria-checked]="featureModulesService.modules()[mod.key]">
                        <span
                          class="block w-4 h-4 bg-white rounded-full shadow transition-transform"
                          [style.transform]="featureModulesService.modules()[mod.key] ? 'translateX(18px)' : 'translateX(2px)'">
                        </span>
                      </button>
                    </div>
                  </div>

                  <!-- Dependency warning -->
                  @if (mod.dependencies?.length) {
                    @for (dep of mod.dependencies; track dep) {
                      @if (!featureModulesService.modules()[dep]) {
                        <p class="text-[10px] text-amber-500 ml-11 -mt-1 mb-1">
                          ⚠️ Requires {{ featureModulesService.getModuleLabel(dep) }} to be enabled
                        </p>
                      }
                    }
                  }
                }
              </div>
            </div>
          }

          <!-- Reset to defaults -->
          <div class="flex items-center gap-3">
            <button (click)="resetAllModules()"
              class="btn-ghost btn-sm text-[11px]">
              ↺ Reset to defaults
            </button>
            @if (modulesSaved()) {
              <span class="text-[11px] text-green-600 font-medium">✅ Saved</span>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB 4: DATA MANAGEMENT                        -->
      <!-- ============================================ -->
      @if (activeTab() === 'data') {
        <div class="space-y-4">
          <div>
            <h2 class="text-sm font-bold font-display" style="color: var(--hg-text-primary);">Data Management</h2>
            <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Manage your health data and cached analyses</p>
          </div>

          <!-- Samsung Health Import Quick Link -->
          <div class="card card-p-md cursor-pointer hover:shadow-md transition-shadow" (click)="router.navigate(['/samsung-import'])">
            <div class="flex items-center gap-3">
              <span class="text-2xl">\uD83D\uDCF1</span>
              <div class="flex-1">
                <p class="text-sm font-semibold" style="color: var(--hg-text-primary);">Import Samsung Health Data</p>
                <p class="text-[11px]" style="color: var(--hg-text-secondary);">Upload your Samsung Health export ZIP file to import historical health data</p>
              </div>
              <span style="color: var(--hg-text-tertiary);">\u2192</span>
            </div>
          </div>

          <!-- Reprocess Data -->
          <div class="card card-p-lg space-y-4">
            <h3 class="text-xs font-bold flex items-center gap-1.5" style="color: var(--hg-text-primary);">🔄 Reprocess Data</h3>

            <div class="flex items-center justify-between">
              <div>
                <p class="text-xs font-medium" style="color: var(--hg-text-primary);">Backfill Biomarker History</p>
                <p class="text-[10px]" style="color: var(--hg-text-secondary);">Re-extract biomarkers from all blood reports into trend tracking.</p>
              </div>
              <button (click)="backfillBiomarkers()" [disabled]="backfilling()"
                class="btn-secondary btn-sm shrink-0">
                {{ backfilling() ? '🔄 Running...' : '🔄 Rerun Backfill' }}
              </button>
            </div>
          </div>

          <!-- Clear Cached Data -->
          <div class="card card-p-lg space-y-4">
            <h3 class="text-xs font-bold flex items-center gap-1.5" style="color: var(--hg-text-primary);">🗑️ Clear Cached Data</h3>

            <div class="flex items-center justify-between">
              <div>
                <p class="text-xs font-medium" style="color: var(--hg-text-primary);">Clear AI Trend Analysis Cache</p>
                <p class="text-[10px]" style="color: var(--hg-text-secondary);">Forces a fresh AI analysis next time you visit Health Trends.</p>
              </div>
              <button (click)="clearTrendCache()" [disabled]="clearingCache()"
                class="btn-danger btn-sm shrink-0">
                {{ clearingCache() ? '🗑️ Clearing...' : '🗑️ Clear Cache' }}
              </button>
            </div>
          </div>

          <!-- Data Summary -->
          <div class="card card-p-lg space-y-3">
            <h3 class="text-xs font-bold flex items-center gap-1.5" style="color: var(--hg-text-primary);">📊 Data Summary</h3>

            @if (dataSummaryLoading()) {
              <div class="space-y-2">
                @for (i of [1,2,3,4,5]; track i) {
                  <div class="h-4 rounded animate-pulse" style="background: var(--hg-bg-tertiary);"></div>
                }
              </div>
            } @else {
              <div class="grid grid-cols-2 gap-2">
                <div class="flex justify-between items-center text-xs p-2 rounded-lg" style="background: var(--hg-bg-primary);">
                  <span style="color: var(--hg-text-secondary);">🧪 Blood Reports</span>
                  <span class="font-semibold" style="color: var(--hg-text-primary);">{{ dataSummary().medical_records }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 rounded-lg" style="background: var(--hg-bg-primary);">
                  <span style="color: var(--hg-text-secondary);">📈 Biomarkers</span>
                  <span class="font-semibold" style="color: var(--hg-text-primary);">{{ dataSummary().biomarkers }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 rounded-lg" style="background: var(--hg-bg-primary);">
                  <span style="color: var(--hg-text-secondary);">📝 Diary Entries</span>
                  <span class="font-semibold" style="color: var(--hg-text-primary);">{{ dataSummary().diary_entries }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 rounded-lg" style="background: var(--hg-bg-primary);">
                  <span style="color: var(--hg-text-secondary);">✅ Checklist Items</span>
                  <span class="font-semibold" style="color: var(--hg-text-primary);">{{ dataSummary().checklist_items }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 rounded-lg" style="background: var(--hg-bg-primary);">
                  <span style="color: var(--hg-text-secondary);">⌚ Wearable Entries</span>
                  <span class="font-semibold" style="color: var(--hg-text-primary);">{{ dataSummary().wearable_entries }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 rounded-lg" style="background: var(--hg-bg-primary);">
                  <span style="color: var(--hg-text-secondary);">⚖️ Body Comp Scans</span>
                  <span class="font-semibold" style="color: var(--hg-text-primary);">{{ dataSummary().body_comp_scans }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 rounded-lg col-span-2" style="background: var(--hg-bg-primary);">
                  <span style="color: var(--hg-text-secondary);">📸 Photos Captured</span>
                  <span class="font-semibold" style="color: var(--hg-text-primary);">{{ dataSummary().photos_captured }}</span>
                </div>
              </div>

              <div class="pt-2 border-t border-[var(--hg-border-subtle)]">
                <p class="text-[10px]" style="color: var(--hg-text-tertiary);">Supabase: ✅ Connected</p>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class SettingsComponent implements OnInit {
  // Tab
  activeTab = signal<SettingsTab>('api_keys');

  // API Key state
  apiKeyStates = signal<ApiKeyState[]>([]);

  // AI Model state (existing)
  models = signal<AIModel[]>([
    { id: 'anthropic/claude-opus-4.6', name: 'Claude Opus 4.6', provider: 'Anthropic', icon: '\uD83D\uDFE3', status: 'idle', lastTestTime: null, lastResponseMs: null },
    { id: 'anthropic/claude-sonnet-4.5', name: 'Claude Sonnet 4.5', provider: 'Anthropic', icon: '\uD83D\uDFE3', status: 'idle', lastTestTime: null, lastResponseMs: null },
    { id: 'openai/gpt-5.2', name: 'GPT-5.2', provider: 'OpenAI', icon: '\uD83D\uDFE2', status: 'idle', lastTestTime: null, lastResponseMs: null },
    { id: 'google/gemini-3-pro-preview', name: 'Gemini 3 Pro', provider: 'Google', icon: '\uD83D\uDD35', status: 'idle', lastTestTime: null, lastResponseMs: null },
    { id: 'google/gemini-3-flash-preview', name: 'Gemini 3 Flash', provider: 'Google', icon: '\uD83D\uDD35', status: 'idle', lastTestTime: null, lastResponseMs: null },
  ]);
  testingAll = signal(false);
  allTestsComplete = signal(false);
  diagnosticHistory = signal<DiagnosticHistoryEntry[]>([]);
  historyLoading = signal(true);

  // Profile state
  profileForm: Partial<UserProfile> = {};
  savingProfile = signal(false);
  profileSaved = signal(false);

  // Preferences state
  prefs = signal<UserSettings>({
    voice_language: 'en', tts_speed: 1.0, stt_language: 'en',
    dashboard_widgets: { show_wearable: true, show_body_comp: true, show_diary: true, show_checklist: true, show_health_trends: true, show_quick_snap: true, show_recent_activity: true },
    diary_default_input: 'text', notifications_enabled: true, checklist_reminder_times: ['08:00', '13:00', '20:00'],
    units_weight: 'kg', units_height: 'cm',
  });
  prefsSaved = signal(false);
  private saveDebounceTimer: any;

  // Data management state
  dataSummary = signal<DataSummary>({ medical_records: 0, biomarkers: 0, diary_entries: 0, checklist_items: 0, wearable_entries: 0, body_comp_scans: 0, photos_captured: 0 });
  dataSummaryLoading = signal(true);
  backfilling = signal(false);
  clearingCache = signal(false);

  // Widget list for toggle display
  widgetList: { key: keyof DashboardWidgetPrefs; label: string }[] = [
    { key: 'show_wearable', label: '⌚ Wearable Snapshot' },
    { key: 'show_body_comp', label: '⚖️ Body Composition' },
    { key: 'show_diary', label: '📝 Lifestyle Diary' },
    { key: 'show_checklist', label: '✅ Daily Checklist' },
    { key: 'show_health_trends', label: '📈 Health Trends' },
    { key: 'show_quick_snap', label: '📸 Quick Health Snap' },
    { key: 'show_recent_activity', label: '🏃 Recent Activity' },
  ];

  // Notification preferences
  notifPrefs = signal<NotificationPreferences>({
    medication_reminder: true, diary_reminder: true, checklist_reminder: true,
    report_processed: true, adherence_warning: true, abnormal_values: true,
    review_suggestions: true, browser_notifications: false,
  });

  notifPrefList: { key: keyof NotificationPreferences; label: string; icon: string }[] = [
    { key: 'medication_reminder', label: 'Medication Reminders', icon: '💊' },
    { key: 'diary_reminder', label: 'Diary Reminders', icon: '📝' },
    { key: 'checklist_reminder', label: 'Checklist Reminders', icon: '✅' },
    { key: 'report_processed', label: 'Report Processed', icon: '📄' },
    { key: 'adherence_warning', label: 'Adherence Warnings', icon: '⚠️' },
    { key: 'abnormal_values', label: 'Abnormal Values', icon: '🔴' },
    { key: 'review_suggestions', label: 'Review Suggestions', icon: '💡' },
  ];

  // AI Configuration Hub state
  modelSearchQuery = '';
  modelFilterProvider = '';
  functionCategories = [
    { key: 'reasoning' as const, label: 'Reasoning (Complex)', icon: '\uD83E\uDDE0' },
    { key: 'fast' as const, label: 'Fast (High-Volume)', icon: '\u26A1' },
    { key: 'vision' as const, label: 'Vision (Image)', icon: '\uD83D\uDCF7' },
  ];

  constructor(
    private supabaseService: SupabaseService,
    private settingsService: SettingsService,
    private profileService: ProfileService,
    private healthProfileService: HealthProfileService,
    private notification: NotificationService,
    public inAppNotifService: InAppNotificationService,
    public aiConfig: AIConfigService,
    public screenService: ScreenService,
    public router: Router,
    public featureModulesService: FeatureModulesService,
  ) {}

  // Feature module toggles
  moduleGroups: { group: string; label: string; icon: string; modules: ModuleInfo[] }[] = [];
  modulesSaved = signal(false);

  ngOnInit(): void {
    this.loadApiKeys();
    this.loadDiagnosticHistory();
    this.loadProfile();
    this.loadPreferences();
    this.loadNotifPreferences();
    this.loadDataSummary();
    // AI Configuration Hub
    this.aiConfig.loadSelectedModels();
    this.aiConfig.loadFunctionMappings();
    this.aiConfig.loadUsageData(30);
    // Feature Modules
    this.moduleGroups = this.featureModulesService.getGroupedModules();
  }

  // ============================
  // API Keys
  // ============================

  async loadApiKeys(): Promise<void> {
    try {
      const keys = await this.settingsService.getApiKeys();
      this.apiKeyStates.set(API_KEY_CONFIGS.map(cfg => {
        const info = keys.find(k => k.key_name === cfg.keyName) || { key_name: cfg.keyName, is_set: false, is_active: false, last_test_result: 'untested' };
        return { ...cfg, info, inputValue: '', isEditing: false, isTesting: false, testResult: null };
      }));
    } catch {
      this.apiKeyStates.set(API_KEY_CONFIGS.map(cfg => ({
        ...cfg, info: { key_name: cfg.keyName, is_set: false, is_active: false, last_test_result: 'untested' },
        inputValue: '', isEditing: false, isTesting: false, testResult: null,
      })));
    }
  }

  async testAndSaveKey(key: ApiKeyState): Promise<void> {
    if (!key.inputValue) return;
    key.isTesting = true;
    key.testResult = null;
    try {
      // Try testing the key via edge function
      let testPassed = false;
      try {
        const result = await this.settingsService.testApiKey(key.keyName, key.inputValue);
        key.testResult = result;
        testPassed = result.success;
      } catch (edgeFnErr) {
        // Edge function not deployed or network error — save anyway with a warning
        console.warn('[Settings] test-api-key edge function unavailable, saving key without test:', edgeFnErr);
        key.testResult = { success: true, message: 'Key saved (test endpoint unavailable — key will be validated on first use)' };
        testPassed = true;
      }

      if (testPassed) {
        await this.settingsService.setApiKey(key.keyName, key.inputValue);
        key.info = { ...key.info, is_set: true, is_active: true, last_test_result: key.testResult?.message?.includes('unavailable') ? 'untested' : 'success', last_tested_at: new Date().toISOString() };
        key.isEditing = false;
        key.inputValue = '';
        this.notification.show(`${key.label} key saved successfully!`, 'success');
      }
    } catch (err) {
      key.testResult = { success: false, message: (err as Error).message };
    } finally {
      key.isTesting = false;
    }
  }

  async testSavedKey(key: ApiKeyState): Promise<void> {
    key.isTesting = true;
    key.testResult = null;
    try {
      const result = await this.settingsService.testApiKey(key.keyName);
      key.testResult = result;
      if (result.success) {
        key.info = { ...key.info, last_test_result: 'success', last_tested_at: new Date().toISOString() };
      } else {
        key.info = { ...key.info, last_test_result: 'failed', last_tested_at: new Date().toISOString() };
      }
    } catch (err) {
      const errMsg = (err as Error).message || '';
      // Edge function not deployed
      if (errMsg.includes('FunctionsFetchError') || errMsg.includes('Failed to send') || errMsg.includes('FunctionsHttpError') || errMsg.includes('fetch')) {
        key.testResult = { success: false, message: 'Test endpoint not available — deploy the test-api-key edge function to enable testing' };
      } else {
        key.testResult = { success: false, message: errMsg };
      }
    } finally {
      key.isTesting = false;
    }
  }

  async removeKey(key: ApiKeyState): Promise<void> {
    if (!confirm(`Remove your ${key.label} API key? You'll need to add a new one to use ${key.label} features.`)) return;
    try {
      await this.settingsService.removeApiKey(key.keyName);
      key.info = { ...key.info, is_set: false, is_active: false, last_test_result: 'untested' };
      key.testResult = null;
      this.notification.show(`${key.label} key removed`, 'success');
    } catch (err) {
      this.notification.show(`Failed to remove key: ${(err as Error).message}`, 'error');
    }
  }

  // ============================
  // Profile
  // ============================

  async loadProfile(): Promise<void> {
    try {
      const profile = await this.profileService.loadProfile();
      if (profile) {
        this.profileForm = { ...profile };
      }
    } catch {
      // non-fatal
    }
  }

  async saveProfile(): Promise<void> {
    this.savingProfile.set(true);
    this.profileSaved.set(false);
    try {
      await this.profileService.saveProfile(this.profileForm);
      this.profileSaved.set(true);
      this.notification.show('Profile saved', 'success');
      setTimeout(() => this.profileSaved.set(false), 3000);
    } catch (err) {
      this.notification.show(`Save failed: ${(err as Error).message}`, 'error');
    } finally {
      this.savingProfile.set(false);
    }
  }

  // ============================
  // Preferences
  // ============================

  async loadPreferences(): Promise<void> {
    try {
      const settings = await this.settingsService.getSettings();
      this.prefs.set(settings);
    } catch {
      // Use defaults
    }
  }

  updatePref(key: string, value: any): void {
    const current = { ...this.prefs() };
    (current as any)[key] = value;
    this.prefs.set(current);
    this.debounceSavePrefs();
  }

  toggleWidget(key: keyof DashboardWidgetPrefs): void {
    const current = { ...this.prefs() };
    current.dashboard_widgets = { ...current.dashboard_widgets, [key]: !current.dashboard_widgets[key] };
    this.prefs.set(current);
    this.debounceSavePrefs();
  }

  // ============================
  // Notification Preferences
  // ============================

  async loadNotifPreferences(): Promise<void> {
    try {
      const settings = await this.settingsService.getSettings();
      if ((settings as any).notification_preferences) {
        this.notifPrefs.set({ ...this.notifPrefs(), ...(settings as any).notification_preferences });
      }
    } catch {
      // Use defaults
    }
  }

  toggleNotifPref(key: keyof NotificationPreferences): void {
    const updated = { ...this.notifPrefs(), [key]: !this.notifPrefs()[key] };
    this.notifPrefs.set(updated);
    // Save to DB via user_settings.notification_preferences JSONB
    this.saveNotifPreferences(updated);
  }

  async enableBrowserNotifications(): Promise<void> {
    const granted = await this.inAppNotifService.requestBrowserPermission();
    if (granted) {
      const updated = { ...this.notifPrefs(), browser_notifications: true };
      this.notifPrefs.set(updated);
      this.saveNotifPreferences(updated);
      this.notification.show('Browser notifications enabled!', 'success');
    } else {
      this.notification.show('Browser notification permission was denied', 'error');
    }
  }

  private async saveNotifPreferences(prefs: NotificationPreferences): Promise<void> {
    try {
      await this.settingsService.saveSettings({ notification_preferences: prefs } as any);
      this.prefsSaved.set(true);
      setTimeout(() => this.prefsSaved.set(false), 2000);
    } catch {
      // non-fatal
    }
  }

  private debounceSavePrefs(): void {
    clearTimeout(this.saveDebounceTimer);
    this.saveDebounceTimer = setTimeout(async () => {
      try {
        await this.settingsService.saveSettings(this.prefs());
        this.prefsSaved.set(true);
        setTimeout(() => this.prefsSaved.set(false), 2000);
      } catch {
        // non-fatal
      }
    }, 300);
  }

  // ============================
  // Data Management
  // ============================

  // ============================
  // Feature Modules
  // ============================

  async onModuleToggle(key: keyof FeatureModules, enabled: boolean): Promise<void> {
    const mod = MODULE_REGISTRY.find(m => m.key === key);

    // If disabling and has dependents — also disable them
    if (!enabled && mod?.dependents?.length) {
      const depNames = mod.dependents
        .map(d => MODULE_REGISTRY.find(m => m.key === d)?.label)
        .filter(Boolean)
        .join(', ');
      if (!confirm(`Disabling ${mod.label} will also disable: ${depNames}. Continue?`)) {
        return;
      }
    }

    // If disabling and has impact note — show warning
    if (!enabled && mod?.impactNote) {
      if (!confirm(`${mod.impactNote}\n\nYou can re-enable it anytime from Settings. Continue?`)) {
        return;
      }
    }

    await this.featureModulesService.toggleModule(key, enabled);
    this.modulesSaved.set(true);
    setTimeout(() => this.modulesSaved.set(false), 2000);
  }

  async resetAllModules(): Promise<void> {
    if (!confirm('Reset all modules to their default state?')) return;
    await this.featureModulesService.saveModules(this.featureModulesService.getDefaults());
    this.modulesSaved.set(true);
    setTimeout(() => this.modulesSaved.set(false), 2000);
  }

  async loadDataSummary(): Promise<void> {
    this.dataSummaryLoading.set(true);
    try {
      const summary = await this.settingsService.getDataSummary();
      this.dataSummary.set(summary);
    } catch {
      // non-fatal
    } finally {
      this.dataSummaryLoading.set(false);
    }
  }

  async backfillBiomarkers(): Promise<void> {
    const profileId = this.healthProfileService.activeProfileId() || '';
    if (!profileId) { this.notification.show('No active profile selected', 'error'); return; }
    this.backfilling.set(true);
    try {
      const session = await this.supabaseService.getSession();
      const userId = session.data.session?.user?.id || '';
      const { data, error } = await this.supabaseService.functions().invoke('backfill-biomarkers', {
        body: { user_id: userId, profile_id: profileId },
      });
      if (error) throw error;
      const count = data?.normalized ?? data?.upserted ?? data?.total ?? 0;
      const recovered = data?.recovered_from_text ?? 0;
      const fixed = data?.source_records_fixed ?? 0;
      let msg = `Backfill complete — ${count} biomarkers processed`;
      if (recovered > 0) msg += `, ${recovered} values recovered from text`;
      if (fixed > 0) msg += `, ${fixed} source records fixed`;
      this.notification.show(msg, 'success');
      this.loadDataSummary();
    } catch (err) {
      this.notification.show(`Backfill failed: ${(err as Error).message}`, 'error');
    } finally {
      this.backfilling.set(false);
    }
  }

  async clearTrendCache(): Promise<void> {
    if (!confirm('Clear AI trend analysis cache? You will need to re-run analysis on the Health Trends page.')) return;
    this.clearingCache.set(true);
    try {
      const cleared = await this.settingsService.clearCachedAnalyses();
      this.notification.show(`Cleared ${cleared} cached analysis`, 'success');
    } catch (err) {
      this.notification.show(`Failed: ${(err as Error).message}`, 'error');
    } finally {
      this.clearingCache.set(false);
    }
  }

  // ============================
  // Model Testing (existing)
  // ============================

  async testModel(modelId: string): Promise<void> {
    this.updateModelStatus(modelId, 'testing');
    this.allTestsComplete.set(false);
    const startTime = Date.now();
    try {
      const { data, error } = await this.supabaseService.functions().invoke('test-models', {
        body: { model_ids: [modelId] },
      });
      const elapsed = Date.now() - startTime;
      if (error) { this.updateModelResult(modelId, 'failed', null); return; }
      const results = data?.results ?? [];
      const result = results.find((r: any) => r.model_id === modelId);
      if (result && result.success) {
        this.updateModelResult(modelId, 'connected', result.response_time_ms ?? elapsed);
      } else {
        this.updateModelResult(modelId, 'failed', null);
      }
    } catch {
      this.updateModelResult(modelId, 'failed', null);
    }
    this.checkAllTestsComplete();
  }

  async testAllModels(): Promise<void> {
    this.testingAll.set(true);
    this.allTestsComplete.set(false);
    this.models.set(this.models().map(m => ({ ...m, status: 'testing' as const })));
    const startTime = Date.now();
    try {
      const { data, error } = await this.supabaseService.functions().invoke('test-models', {
        body: { model_ids: this.models().map(m => m.id) },
      });
      const elapsed = Date.now() - startTime;
      if (error) {
        this.models.set(this.models().map(m => ({ ...m, status: 'failed' as const, lastTestTime: 'just now', lastResponseMs: null })));
        this.testingAll.set(false); this.allTestsComplete.set(true); return;
      }
      const results: any[] = data?.results ?? [];
      this.models.set(this.models().map(m => {
        const result = results.find((r: any) => r.model_id === m.id);
        return result?.success
          ? { ...m, status: 'connected' as const, lastTestTime: 'just now', lastResponseMs: result.response_time_ms ?? elapsed }
          : { ...m, status: 'failed' as const, lastTestTime: 'just now', lastResponseMs: null };
      }));
    } catch {
      this.models.set(this.models().map(m => ({ ...m, status: 'failed' as const, lastTestTime: 'just now', lastResponseMs: null })));
    }
    this.testingAll.set(false);
    this.allTestsComplete.set(true);
  }

  private updateModelStatus(modelId: string, status: AIModel['status']): void {
    this.models.set(this.models().map(m => m.id === modelId ? { ...m, status } : m));
  }

  private updateModelResult(modelId: string, status: AIModel['status'], responseMs: number | null): void {
    this.models.set(this.models().map(m => m.id === modelId ? { ...m, status, lastResponseMs: responseMs, lastTestTime: 'just now' } : m));
  }

  private checkAllTestsComplete(): void {
    if (this.models().every(m => m.status === 'connected' || m.status === 'failed')) {
      this.allTestsComplete.set(true);
    }
  }

  // ============================
  // Diagnostic History
  // ============================

  async loadDiagnosticHistory(): Promise<void> {
    this.historyLoading.set(true);
    try {
      const { data: sessionData } = await this.supabaseService.getSession();
      const userId = sessionData.session?.user?.id ?? '';
      const profileId = this.healthProfileService.activeProfileId() || '';
      const { data, error } = await this.supabaseService
        .from('diagnostic_reports')
        .select('id, created_at, d2_status, d2_models_used, d2_total_cost, d2_started_at, d2_completed_at')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false })
        .limit(5);
      this.diagnosticHistory.set(error ? [] : (data ?? []) as DiagnosticHistoryEntry[]);
    } catch {
      this.diagnosticHistory.set([]);
    } finally {
      this.historyLoading.set(false);
    }
  }

  // ============================
  // Display Helpers
  // ============================

  getModelCardClass(model: AIModel): string {
    switch (model.status) {
      case 'connected': return 'border-green-200 bg-green-50/30';
      case 'failed': return 'border-red-200 bg-red-50/30';
      case 'testing': return 'border-primary-200 bg-primary-50/30';
      default: return '';
    }
  }

  getLatencyColor(ms: number): string {
    if (ms < 1000) return 'text-green-600';
    if (ms < 3000) return 'text-amber-600';
    return 'text-red-600';
  }

  allTestsPassed(): boolean { return this.models().every(m => m.status === 'connected'); }
  getAverageResponseTime(): number {
    const connected = this.models().filter(m => m.status === 'connected' && m.lastResponseMs !== null);
    return connected.length === 0 ? 0 : Math.round(connected.reduce((s, m) => s + (m.lastResponseMs ?? 0), 0) / connected.length);
  }
  getConnectedCount(): number { return this.models().filter(m => m.status === 'connected').length; }

  getHistoryStatusBg(status: string | null): string {
    switch (status) { case 'completed': case 'partial': return 'bg-green-100'; case 'failed': return 'bg-red-100'; case 'processing': return 'bg-primary-100'; default: return 'bg-gray-100'; }
  }
  getHistoryStatusColor(status: string | null): string {
    switch (status) { case 'completed': return 'bg-green-50 text-green-700 border-green-200'; case 'partial': return 'bg-amber-50 text-amber-700 border-amber-200'; case 'failed': return 'bg-red-50 text-red-700 border-red-200'; default: return 'bg-gray-50 text-gray-700 border-gray-200'; }
  }
  getHistoryStatusLabel(status: string | null): string {
    switch (status) { case 'completed': return 'Completed'; case 'partial': return 'Partial'; case 'failed': return 'Failed'; case 'processing': return 'Processing'; default: return 'Pending'; }
  }
  getHistoryDuration(entry: DiagnosticHistoryEntry): string | null {
    if (!entry.d2_started_at || !entry.d2_completed_at) return null;
    return ((new Date(entry.d2_completed_at).getTime() - new Date(entry.d2_started_at).getTime()) / 1000).toFixed(0);
  }
  getModelShortLabel(modelId: string): string {
    if (modelId.includes('anthropic') || modelId.includes('claude')) return 'C';
    if (modelId.includes('openai') || modelId.includes('gpt') || modelId.includes('/o3') || modelId.includes('/o4')) return 'G';
    if (modelId.includes('google') || modelId.includes('gemini')) return 'O';
    if (modelId.includes('z-ai') || modelId.includes('glm')) return 'Z';
    return '?';
  }
  getModelBadgeColor(modelId: string): string {
    if (modelId.includes('anthropic') || modelId.includes('claude')) return 'bg-purple-100 text-purple-700';
    if (modelId.includes('openai') || modelId.includes('gpt') || modelId.includes('/o3') || modelId.includes('/o4')) return 'bg-green-100 text-green-700';
    if (modelId.includes('google') || modelId.includes('gemini')) return 'bg-blue-100 text-blue-700';
    if (modelId.includes('z-ai') || modelId.includes('glm')) return 'bg-amber-100 text-amber-700';
    return 'bg-gray-100 text-gray-700';
  }
  formatCost(cost: number): string { return cost < 0.01 && cost > 0 ? '<$0.01' : '$' + cost.toFixed(2); }

  // ============================
  // Model Registry Helpers
  // ============================

  async discoverModels(): Promise<void> {
    const keys = this.apiKeyStates();
    const orKey = keys.find(k => k.keyName === 'openrouter' && k.info.is_set);
    const gaiKey = keys.find(k => k.keyName === 'google_ai' && k.info.is_set);
    if (!orKey?.info.is_set && !gaiKey?.info.is_set) {
      this.notification.show('Add an OpenRouter or Google AI key first', 'error');
      return;
    }
    // We need to fetch the actual key values from DB since we only have metadata
    let orKeyValue: string | null = null;
    let gaiKeyValue: string | null = null;
    try {
      const { data: sessionData } = await this.supabaseService.getSession();
      const userId = sessionData.session?.user?.id;
      if (userId) {
        if (orKey?.info.is_set) {
          const { data } = await this.supabaseService.from('user_api_keys').select('key_value').eq('user_id', userId).eq('key_name', 'openrouter').eq('is_active', true).maybeSingle();
          orKeyValue = data?.key_value || null;
        }
        if (gaiKey?.info.is_set) {
          const { data } = await this.supabaseService.from('user_api_keys').select('key_value').eq('user_id', userId).eq('key_name', 'google_ai').eq('is_active', true).maybeSingle();
          gaiKeyValue = data?.key_value || null;
        }
      }
    } catch (err) {
      console.warn('[Settings] Key fetch for discovery failed:', err);
    }
    await this.aiConfig.fetchAvailableModels(orKeyValue, gaiKeyValue);
  }

  getFilteredModels(): ModelInfo[] {
    let models = this.aiConfig.availableModels();
    if (this.modelSearchQuery) {
      const q = this.modelSearchQuery.toLowerCase();
      models = models.filter(m => m.model_name.toLowerCase().includes(q) || m.model_id.toLowerCase().includes(q));
    }
    if (this.modelFilterProvider) {
      models = models.filter(m => m.provider === this.modelFilterProvider);
    }
    return models;
  }

  async toggleModel(model: ModelInfo): Promise<void> {
    const isSelected = this.aiConfig.isModelSelected(model);
    await this.aiConfig.toggleModelSelection(model, !isSelected);
  }

  getProviderBg(provider: string): string {
    const map: Record<string, string> = {
      anthropic: 'bg-purple-100 text-purple-700', google: 'bg-blue-100 text-blue-700',
      openai: 'bg-green-100 text-green-700', meta: 'bg-indigo-100 text-indigo-700',
      deepseek: 'bg-cyan-100 text-cyan-700', mistral: 'bg-orange-100 text-orange-700',
      qwen: 'bg-teal-100 text-teal-700', cohere: 'bg-pink-100 text-pink-700',
    };
    return map[provider] || 'bg-gray-100 text-gray-700';
  }

  getProviderInitial(provider: string): string {
    const map: Record<string, string> = {
      anthropic: 'A', google: 'G', openai: 'O', meta: 'M', deepseek: 'D', mistral: 'Mi', qwen: 'Q', cohere: 'C',
    };
    return map[provider] || '?';
  }

  // ============================
  // Function Mapping Helpers
  // ============================

  getFunctionsForCategory(category: 'reasoning' | 'fast' | 'vision'): FunctionMapping[] {
    return this.aiConfig.functionMappings().filter(f => f.category === category);
  }

  /** All unique default models from AI_FUNCTIONS — always available as dropdown options */
  getBuiltInModels(): Array<{ model_id: string; provider_route: string }> {
    const seen = new Set<string>();
    const models: Array<{ model_id: string; provider_route: string }> = [];
    for (const fn of AI_FUNCTIONS) {
      const key = fn.defaultModel + '|' + fn.defaultRoute;
      if (!seen.has(key)) {
        seen.add(key);
        models.push({ model_id: fn.defaultModel, provider_route: fn.defaultRoute });
      }
    }
    return models;
  }

  /** Combined list of all models available for the dropdown: built-in defaults + user-selected */
  getAllDropdownModels(): Array<{ model_id: string; provider_route: string }> {
    const seen = new Set<string>();
    const models: Array<{ model_id: string; provider_route: string }> = [];

    // Add built-in defaults first
    for (const m of this.getBuiltInModels()) {
      const key = m.model_id + '|' + m.provider_route;
      if (!seen.has(key)) {
        seen.add(key);
        models.push(m);
      }
    }

    // Add user-selected models
    for (const sm of this.aiConfig.selectedModels()) {
      const key = sm.model_id + '|' + sm.provider_route;
      if (!seen.has(key)) {
        seen.add(key);
        models.push({ model_id: sm.model_id, provider_route: sm.provider_route });
      }
    }

    return models;
  }

  async onFunctionModelChange(functionName: string, value: string): Promise<void> {
    const [modelId, ...routeParts] = value.split('|');
    const providerRoute = routeParts.join('|');
    await this.aiConfig.updateFunctionModel(functionName, modelId, providerRoute);
  }

  async resetMappings(): Promise<void> {
    if (!confirm('Reset all function mappings to their default models?')) return;
    await this.aiConfig.resetToDefaults();
  }

  getShortModelName(modelId: string): string {
    const name = modelId.split('/').pop() || modelId;
    // Shorten common prefixes
    return name.replace('claude-', '').replace('gemini-', 'Gem ').replace('-preview', '');
  }

  // ============================
  // Cost Dashboard Helpers
  // ============================

  async refreshUsage(): Promise<void> {
    await this.aiConfig.loadUsageData(30);
  }

  getCostSparklineData(): (number | null)[] {
    return this.aiConfig.dailyUsage().map(d => d.total_cost);
  }

  getMaxDailyCost(): number {
    const costs = this.aiConfig.dailyUsage().map(d => d.total_cost);
    return costs.length > 0 ? Math.max(...costs) : 0;
  }

  getCostPercentage(cost: number): number {
    const usageByFn = this.aiConfig.usageByFunction();
    if (usageByFn.length === 0) return 0;
    const maxCost = usageByFn[0]?.total_cost || 1;
    return Math.min(100, (cost / maxCost) * 100);
  }

  getFunctionIcon(fnName: string): string {
    const fn = AI_FUNCTIONS.find(f => f.name === fnName);
    return fn?.icon || '\uD83E\uDD16';
  }

  getFunctionLabel(fnName: string): string {
    const fn = AI_FUNCTIONS.find(f => f.name === fnName);
    return fn?.label || fnName;
  }

  getProviderFromModelId(modelId: string): string {
    if (modelId.includes('claude') || modelId.includes('anthropic')) return 'anthropic';
    if (modelId.includes('gemini') || modelId.includes('google')) return 'google';
    if (modelId.includes('gpt') || modelId.includes('openai')) return 'openai';
    if (modelId.includes('deepseek')) return 'deepseek';
    if (modelId.includes('llama') || modelId.includes('meta')) return 'meta';
    if (modelId.includes('mistral')) return 'mistral';
    if (modelId.includes('qwen')) return 'qwen';
    if (modelId.includes('command')) return 'cohere';
    return 'other';
  }
}
