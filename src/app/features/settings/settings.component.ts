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
import { TimezoneService, TimezoneOption } from '../../core/services/timezone.service';

type SettingsTab = 'api_keys' | 'profile' | 'preferences' | 'modules' | 'data' | 'admin';

interface PendingUser {
  user_id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  account_status: string;
  signed_up_at: string;
  onboarding_completed: boolean;
  approved_at: string | null;
}

interface AIModel {
  id: string;
  name: string;
  provider: string;
  icon: string;
  status: 'idle' | 'testing' | 'connected' | 'failed';
  lastTestTime: string | null;
  lastResponseMs: number | null;
  isCustom?: boolean;
}

const DEFAULT_TEST_MODELS: Pick<AIModel, 'id' | 'name' | 'provider' | 'icon'>[] = [
  { id: 'anthropic/claude-opus-5', name: 'Claude Opus 5', provider: 'Anthropic', icon: '🟣' },
  { id: 'anthropic/claude-sonnet-5', name: 'Claude Sonnet 5', provider: 'Anthropic', icon: '🟣' },
  { id: 'openai/gpt-5.6-sol', name: 'GPT-5.6 Sol', provider: 'OpenAI', icon: '🟢' },
  { id: 'google/gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro', provider: 'Google', icon: '🔵' },
  { id: 'google/gemini-3.7-flash', name: 'Gemini 3.7 Flash', provider: 'Google', icon: '🔵' },
];

const TEST_MODELS_STORAGE_KEY = 'docaway_test_models';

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
  { keyName: 'google_ai', label: 'Google AI (Gemini)', icon: '\uD83D\uDD37', description: 'Gemini models for vision, documents & fast tasks', helpUrl: 'https://aistudio.google.com/apikey' },
  { keyName: 'anthropic', label: 'Anthropic (Claude)', icon: '\uD83D\uDFE0', description: 'Claude models for reasoning, text & medical analysis', helpUrl: 'https://console.anthropic.com/settings/keys' },
  { keyName: 'openai', label: 'OpenAI (ChatGPT)', icon: '\uD83E\uDD16', description: 'GPT-4o, o1, o3 & other OpenAI models', helpUrl: 'https://platform.openai.com/api-keys' },
  { keyName: 'sarvam', label: 'Sarvam AI', icon: '\uD83C\uDDEE\uD83C\uDDF3', description: 'Voice — TTS (bulbul:v3) + STT (saaras:v3) for Indian languages', helpUrl: 'https://www.sarvam.ai' },
];

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [DatePipe, FormsModule, SparklineComponent],
  template: `
    <div class="space-y-5 animate-fade-in pb-8">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div class="pt-2">
        <h1 class="font-display text-2xl font-bold text-gray-900">Settings</h1>
        <p class="text-sm mt-0.5 text-gray-500">
          Customize your experience
        </p>
      </div>

      <!-- ============================================ -->
      <!-- Tab Bar                                       -->
      <!-- ============================================ -->
      <div class="flex gap-1 overflow-x-auto -mb-px">
        @if (isAdmin()) {
          <button (click)="activeTab.set('api_keys')"
            class="px-4 py-2.5 text-xs font-medium whitespace-nowrap rounded-xl transition-all"
            [class]="activeTab() === 'api_keys' ? 'bg-primary-50 text-primary-700 font-semibold' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'">
            🔑 API Keys
          </button>
        }
        <button (click)="activeTab.set('profile')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap rounded-xl transition-all"
          [class]="activeTab() === 'profile' ? 'bg-primary-50 text-primary-700 font-semibold' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'">
          👤 Profile
        </button>
        <button (click)="activeTab.set('preferences')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap rounded-xl transition-all"
          [class]="activeTab() === 'preferences' ? 'bg-primary-50 text-primary-700 font-semibold' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'">
          ⚙️ Preferences
        </button>
        <button (click)="activeTab.set('modules')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap rounded-xl transition-all"
          [class]="activeTab() === 'modules' ? 'bg-primary-50 text-primary-700 font-semibold' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'">
          🧩 Modules
        </button>
        <button (click)="activeTab.set('data')"
          class="px-4 py-2.5 text-xs font-medium whitespace-nowrap rounded-xl transition-all"
          [class]="activeTab() === 'data' ? 'bg-primary-50 text-primary-700 font-semibold' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'">
          📊 Data
        </button>
        @if (isAdmin()) {
          <button (click)="activeTab.set('admin'); loadPendingUsers()"
            class="px-4 py-2.5 text-xs font-medium whitespace-nowrap rounded-xl transition-all"
            [class]="activeTab() === 'admin' ? 'bg-red-50 text-red-700 font-semibold' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'">
            🛡️ Admin
          </button>
        }
      </div>

      <!-- ============================================ -->
      <!-- TAB 1: API KEYS & SERVICES                    -->
      <!-- ============================================ -->
      @if (activeTab() === 'api_keys') {
        <div class="space-y-4">
          <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">API Keys & Services</p>

          <!-- API Key Cards -->
          @for (key of apiKeyStates(); track key.keyName) {
            <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-4">
              <div class="flex items-center justify-between mb-3">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-lg">{{ key.icon }}</div>
                  <div>
                    <h3 class="text-sm font-semibold text-gray-900">{{ key.label }}</h3>
                    <p class="text-xs text-gray-500">{{ key.description }}</p>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-xs font-medium"
                  [class]="key.info.is_set ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'">
                  {{ key.info.is_set ? 'Active' : 'Not Set' }}
                </span>
              </div>

              <!-- Status info -->
              @if (key.info.is_set) {
                <div class="text-[10px] mb-2 text-gray-400">
                  @if (key.info.last_tested_at) {
                    Last tested: {{ key.info.last_tested_at | date:'MMM d, h:mm a' }} —
                    <span [class]="key.info.last_test_result === 'success' ? 'text-green-600' : key.info.last_test_result === 'failed' ? 'text-red-500' : 'text-gray-400'">
                      {{ key.info.last_test_result === 'success' ? 'Valid' : key.info.last_test_result === 'failed' ? 'Failed' : 'Untested' }}
                    </span>
                  } @else {
                    <span class="text-gray-400">Not yet tested</span>
                  }
                </div>
              }

              <!-- Edit Mode -->
              @if (key.isEditing) {
                <div class="flex gap-2 mt-3">
                  <input [type]="'password'"
                    [(ngModel)]="key.inputValue"
                    placeholder="Paste your API key here"
                    class="flex-1 px-3 py-2 text-xs font-mono rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
                  <button (click)="testAndSaveKey(key)"
                    [disabled]="!key.inputValue || key.isTesting"
                    class="px-4 py-2 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-primary-600 to-primary-500 disabled:opacity-50 transition-all">
                    {{ key.isTesting ? 'Testing...' : 'Test & Save' }}
                  </button>
                  <button (click)="key.isEditing = false; key.inputValue = ''; key.testResult = null"
                    class="px-4 py-2 rounded-xl text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors">
                    Cancel
                  </button>
                </div>

                @if (key.testResult) {
                  <div class="mt-2 p-3 rounded-xl text-xs"
                    [class]="key.testResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'">
                    {{ key.testResult.success ? '✅' : '❌' }} {{ key.testResult.message }}
                    @if (key.testResult.details?.tts_model) {
                      <br>TTS: {{ key.testResult.details.tts_model }} | STT: {{ key.testResult.details.stt_model }}
                    }
                  </div>
                }
              } @else {
                <!-- Action Buttons -->
                <div class="flex gap-2 mt-2">
                  @if (key.info.is_set) {
                    <button (click)="testSavedKey(key)" [disabled]="key.isTesting"
                      class="px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors">
                      {{ key.isTesting ? 'Testing...' : '🧪 Test Key' }}
                    </button>
                    <button (click)="key.isEditing = true; key.inputValue = ''; key.testResult = null"
                      class="px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors">
                      Change Key
                    </button>
                    <button (click)="removeKey(key)"
                      class="px-3 py-1.5 rounded-xl text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 transition-colors">
                      Remove
                    </button>
                  } @else {
                    <button (click)="key.isEditing = true; key.inputValue = ''; key.testResult = null"
                      class="px-4 py-2 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-primary-600 to-primary-500 transition-all">
                      Add Key
                    </button>
                  }
                </div>

                @if (!key.info.is_set) {
                  <p class="text-[10px] mt-2 text-gray-400">Get a key at <a [href]="key.helpUrl" target="_blank" class="text-primary-600 hover:underline">{{ key.helpUrl }}</a></p>
                }

                @if (key.testResult) {
                  <div class="mt-2 p-3 rounded-xl text-xs"
                    [class]="key.testResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'">
                    {{ key.testResult.success ? '✅' : '❌' }} {{ key.testResult.message }}
                  </div>
                }
              }
            </div>
          }

          <!-- AI Model Testing -->
          <div class="space-y-3 mt-6">
            <div class="flex items-center justify-between">
              <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">AI Model Testing</p>
              <div class="flex items-center gap-2">
                <button (click)="resetModelsToDefault()" title="Reset to defaults"
                  class="px-3 py-2 rounded-xl text-[10px] font-medium text-gray-500 border border-gray-200 hover:bg-gray-50 transition-all">
                  Reset Defaults
                </button>
                <button (click)="testAllModels()" [disabled]="testingAll()"
                  class="px-4 py-2 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-primary-600 to-primary-500 disabled:opacity-50 flex items-center gap-1.5 transition-all">
                  @if (testingAll()) {
                    <div class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Testing All...
                  } @else {
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
                    Test All Models
                  }
                </button>
              </div>
            </div>

            <p class="text-[10px] text-gray-400 -mt-1">Edit model IDs directly to test new models. Use format: <span class="font-mono">provider/model-name</span></p>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              @for (model of models(); track $index) {
                <div class="relative group rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-4 transition-all" [class]="getModelCardClass(model)">
                  <!-- Remove button -->
                  @if (models().length > 1) {
                    <button (click)="removeModelAt($index)" title="Remove model"
                      class="absolute top-2 right-2 w-5 h-5 rounded-full bg-gray-100 hover:bg-red-100 text-gray-400 hover:text-red-500 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-all z-10">×</button>
                  }
                  <div class="flex items-center justify-between mb-3">
                    <div class="flex items-center gap-2">
                      <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-xl">{{ model.icon }}</div>
                      <div>
                        <h3 class="text-sm font-semibold text-gray-900">{{ model.name }}</h3>
                        <p class="text-[10px] text-gray-400">{{ model.provider || 'Enter model ID below' }}</p>
                      </div>
                    </div>
                    <span class="text-sm">
                      @if (model.status === 'connected') { ✅ }
                      @else if (model.status === 'failed') { ❌ }
                      @else if (model.status === 'testing') { ⏳ }
                      @else { <span class="inline-block w-2.5 h-2.5 rounded-full bg-gray-300"></span> }
                    </span>
                  </div>
                  <div class="mb-3 px-3 py-2 rounded-xl bg-gray-50/80 border border-gray-100">
                    <input type="text" [value]="model.id"
                      class="model-id-input w-full text-[10px] font-mono break-all text-gray-500 bg-transparent border-0 border-b border-dashed border-transparent focus:border-primary-400 outline-none px-0 py-0.5 transition-colors"
                      placeholder="e.g. google/gemini-3.1-pro"
                      (blur)="onModelIdChange($index, $event)"
                      (keydown.enter)="$any($event.target).blur()" />
                  </div>
                  @if (model.id.length > 0 && !isValidProvider(model.id)) {
                    <p class="text-[9px] text-amber-500 -mt-2 mb-2 px-1">⚠️ Must start with anthropic/, google/, or openai/</p>
                  }
                  <div class="mb-3">
                    @if (model.lastResponseMs !== null) {
                      <span class="text-[11px] text-gray-500">Response: <span class="font-semibold" [class]="getLatencyColor(model.lastResponseMs)">{{ model.lastResponseMs }}ms</span></span>
                    } @else if (model.status === 'failed') {
                      <span class="text-[11px] text-red-500">Connection failed</span>
                    } @else {
                      <p class="text-[11px] italic text-gray-400">Not yet tested</p>
                    }
                  </div>
                  <button (click)="testModel(model.id)" [disabled]="model.status === 'testing' || !model.id"
                    class="w-full py-2 px-3 rounded-xl text-xs font-medium border transition-all flex items-center justify-center gap-1.5"
                    [class]="model.status === 'testing' ? 'bg-gray-50 border-gray-200 text-gray-400' : !model.id ? 'bg-gray-50 border-gray-200 text-gray-300 cursor-not-allowed' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'">
                    @if (model.status === 'testing') {
                      <div class="w-3 h-3 border-2 border-primary-500 border-t-transparent rounded-full animate-spin"></div> Testing...
                    } @else { Test Connection }
                  </button>
                </div>
              }

              <!-- Add Model Card -->
              <button (click)="addModel()"
                class="rounded-2xl border-2 border-dashed border-gray-200 hover:border-primary-300 bg-white/40 hover:bg-white/70 p-4 flex flex-col items-center justify-center gap-2 transition-all min-h-[180px] cursor-pointer group">
                <div class="w-10 h-10 rounded-xl bg-gray-100 group-hover:bg-primary-50 flex items-center justify-center text-xl transition-colors">
                  <svg class="w-5 h-5 text-gray-400 group-hover:text-primary-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                </div>
                <span class="text-xs font-medium text-gray-400 group-hover:text-primary-600 transition-colors">Add Model</span>
              </button>
            </div>

            @if (allTestsComplete()) {
              <div class="rounded-2xl p-3 flex items-center gap-3"
                [class]="allTestsPassed() ? 'bg-green-50/80 border border-green-200/60' : 'bg-amber-50/80 border border-amber-200/60'">
                <p class="text-xs font-semibold" [class]="allTestsPassed() ? 'text-green-800' : 'text-amber-800'">
                  {{ allTestsPassed() ? '✅ All models connected — avg ' + getAverageResponseTime() + 'ms' : '⚠️ ' + getConnectedCount() + '/' + models().length + ' models connected' }}
                </p>
              </div>
            }
          </div>

          <!-- Diagnostic History -->
          <div class="space-y-3">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Diagnostic History</p>

            @if (historyLoading()) {
              <div class="space-y-2">
                @for (i of [1,2,3]; track i) {
                  <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-4"><div class="h-8 rounded-xl animate-pulse bg-gray-100"></div></div>
                }
              </div>
            } @else if (diagnosticHistory().length === 0) {
              <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-6 text-center">
                <p class="text-xs text-gray-500">No diagnostic runs yet</p>
              </div>
            } @else {
              <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 overflow-hidden divide-y divide-gray-100">
                @for (entry of diagnosticHistory(); track entry.id) {
                  <div class="px-4 py-3 flex items-center gap-3 hover:bg-gray-50/50 transition-colors">
                    <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" [class]="getHistoryStatusBg(entry.d2_status)">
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
                        <span class="text-xs font-semibold text-gray-900">{{ entry.created_at | date:'MMM d, y - h:mm a' }}</span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-medium" [class]="getHistoryStatusColor(entry.d2_status)">{{ getHistoryStatusLabel(entry.d2_status) }}</span>
                      </div>
                      <div class="flex items-center gap-3 mt-1 flex-wrap">
                        @if (entry.d2_models_used?.length) {
                          <div class="flex items-center gap-1">
                            <span class="text-[10px] text-gray-400">Models:</span>
                            @for (modelId of entry.d2_models_used; track modelId) {
                              <span class="inline-flex items-center justify-center w-4 h-4 rounded text-[8px] font-bold" [class]="getModelBadgeColor(modelId)">{{ getModelShortLabel(modelId) }}</span>
                            }
                          </div>
                        }
                        @if (entry.d2_total_cost) { <span class="text-[10px] text-gray-400">Cost: <span class="font-medium text-gray-600">{{ formatCost(entry.d2_total_cost) }}</span></span> }
                        @if (getHistoryDuration(entry); as duration) { <span class="text-[10px] text-gray-400">Duration: <span class="font-medium text-gray-600">{{ duration }}s</span></span> }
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
                <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Model Registry</p>
                <p class="text-[10px] mt-0.5 text-gray-500">Discover and enable models from your API providers</p>
              </div>
              <button (click)="discoverModels()" [disabled]="aiConfig.fetchingModels()"
                class="px-4 py-2 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-primary-600 to-primary-500 disabled:opacity-50 flex items-center gap-1.5 transition-all">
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
                  class="flex-1 px-3 py-2 text-xs rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
                <select [(ngModel)]="modelFilterProvider" class="px-3 py-2 text-xs rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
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
                <p class="text-[10px] text-gray-500">
                  {{ aiConfig.selectedModels().length }} models enabled \u00B7 {{ getFilteredModels().length }} of {{ aiConfig.availableModels().length }} shown
                </p>
              </div>

              <!-- Model grid -->
              <div class="grid grid-cols-1 gap-2 max-h-80 overflow-y-auto pr-1">
                @for (model of getFilteredModels(); track model.model_id) {
                  <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-3 flex items-center gap-3 cursor-pointer transition-all hover:shadow-sm"
                    [class]="aiConfig.isModelSelected(model) ? 'border-primary-300 bg-primary-50/40' : ''"
                    (click)="toggleModel(model)">
                    <div class="flex-shrink-0">
                      <div class="w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold"
                        [class]="getProviderBg(model.provider)">
                        {{ getProviderInitial(model.provider) }}
                      </div>
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-1.5">
                        <p class="text-xs font-semibold truncate text-gray-900">{{ model.model_name }}</p>
                        @if (model.supports_vision) { <span class="text-[8px] px-1 py-0.5 bg-blue-100 text-blue-600 rounded font-bold">\uD83D\uDC41</span> }
                        @if (model.supports_tools) { <span class="text-[8px] px-1 py-0.5 bg-purple-100 text-purple-600 rounded font-bold">\uD83D\uDD27</span> }
                      </div>
                      <p class="text-[10px] font-mono truncate text-gray-400">{{ model.model_id }}</p>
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
              <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-8 text-center">
                <p class="text-3xl mb-2">\uD83D\uDD0D</p>
                <p class="text-xs text-gray-500">Click "Discover Models" to fetch available models from your API providers</p>
                <p class="text-[10px] mt-1 text-gray-400">Requires at least one active API key (Google AI, Anthropic, or OpenAI)</p>
              </div>
            }
          </div>

          <!-- ============================================ -->
          <!-- PART 3: FUNCTION \u2192 MODEL MAPPING             -->
          <!-- ============================================ -->
          <div class="space-y-3 mt-6">
            <div class="flex items-center justify-between">
              <div>
                <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Function \u2192 Model Mapping</p>
                <p class="text-[10px] mt-0.5 text-gray-500">Assign which AI model powers each feature</p>
              </div>
              <button (click)="resetMappings()"
                class="px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors">
                \u21BA Reset Defaults
              </button>
            </div>

            @for (category of functionCategories; track category.key) {
              <div class="space-y-2">
                <h3 class="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-gray-400">
                  {{ category.icon }} {{ category.label }}
                </h3>

                @for (fn of getFunctionsForCategory(category.key); track fn.function_name) {
                  <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-3">
                    <div class="flex items-center gap-3">
                      <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-lg flex-shrink-0">{{ fn.icon }}</div>
                      <div class="flex-1 min-w-0">
                        <p class="text-xs font-semibold text-gray-900">{{ fn.label }}</p>
                        <p class="text-[10px] text-gray-400">{{ fn.description }}</p>
                      </div>
                      <div class="flex-shrink-0 w-52">
                        <select [ngModel]="fn.model_id + '|' + fn.provider_route"
                          (ngModelChange)="onFunctionModelChange(fn.function_name, $event)"
                          class="w-full px-2 py-1.5 text-[11px] rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300 appearance-auto cursor-pointer">
                          <!-- Default option for this function -->
                          <option [value]="fn.default_model_id + '|' + fn.default_provider_route">
                            {{ getShortModelName(fn.default_model_id) }} (default)
                          </option>
                          <!-- All available models: built-in defaults + user-selected -->
                          @for (m of getAllDropdownModels(); track m.model_id + m.provider_route) {
                            @if (m.model_id !== fn.default_model_id || m.provider_route !== fn.default_provider_route) {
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
                <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">AI Cost Dashboard</p>
                <p class="text-[10px] mt-0.5 text-gray-500">Track your AI usage and costs across all features</p>
              </div>
              <button (click)="refreshUsage()" [disabled]="aiConfig.loadingUsage()"
                class="px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors">
                {{ aiConfig.loadingUsage() ? '\uD83D\uDD04...' : '\uD83D\uDD04 Refresh' }}
              </button>
            </div>

            @if (aiConfig.loadingUsage()) {
              <div class="space-y-2">
                @for (i of [1,2,3]; track i) {
                  <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-4"><div class="h-12 rounded-xl animate-pulse bg-gray-100"></div></div>
                }
              </div>
            } @else if (aiConfig.usageSummary()) {
              <!-- Cost Summary Cards -->
              <div class="grid grid-cols-3 gap-2">
                <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-3 text-center">
                  <p class="text-[10px] mb-0.5 text-gray-500">Today</p>
                  <p class="text-lg font-bold text-gray-900">{{ formatCost(aiConfig.usageSummary()!.total_cost_today) }}</p>
                  <p class="text-[10px] text-gray-400">{{ aiConfig.usageSummary()!.total_calls_today }} calls</p>
                </div>
                <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-3 text-center">
                  <p class="text-[10px] mb-0.5 text-gray-500">7 Days</p>
                  <p class="text-lg font-bold text-gray-900">{{ formatCost(aiConfig.usageSummary()!.total_cost_7d) }}</p>
                </div>
                <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-3 text-center">
                  <p class="text-[10px] mb-0.5 text-gray-500">30 Days</p>
                  <p class="text-lg font-bold text-primary-600">{{ formatCost(aiConfig.usageSummary()!.total_cost_30d) }}</p>
                  <p class="text-[10px] text-gray-400">{{ aiConfig.usageSummary()!.total_calls_30d }} calls</p>
                </div>
              </div>

              <!-- Daily Cost Sparkline -->
              @if (getCostSparklineData().length > 1) {
                <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-3">
                  <div class="flex items-center justify-between mb-2">
                    <p class="text-[11px] font-semibold text-gray-900">Daily Cost (30d)</p>
                    <p class="text-[10px] text-gray-400">Max: {{ formatCost(getMaxDailyCost()) }}/day</p>
                  </div>
                  <app-sparkline [data]="getCostSparklineData()" [width]="screenService.isMobile() ? 280 : 500" [height]="40" color="#8b5cf6" fillColor="#8b5cf6" />
                </div>
              }

              <!-- Usage by Function -->
              @if (aiConfig.usageByFunction().length > 0) {
                <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-3 space-y-2">
                  <p class="text-[11px] font-semibold text-gray-900">Cost by Function</p>
                  @for (fn of aiConfig.usageByFunction(); track fn.function_name) {
                    <div class="flex items-center gap-2">
                      <div class="w-8 h-8 rounded-xl bg-gray-100 flex items-center justify-center text-sm flex-shrink-0">{{ getFunctionIcon(fn.function_name) }}</div>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between mb-0.5">
                          <p class="text-[11px] font-medium truncate text-gray-900">{{ getFunctionLabel(fn.function_name) }}</p>
                          <span class="text-[11px] font-semibold text-gray-900">{{ formatCost(fn.total_cost) }}</span>
                        </div>
                        <div class="w-full rounded-full h-1.5 bg-gray-100">
                          <div class="h-1.5 rounded-full transition-all bg-primary-500" [style.width.%]="getCostPercentage(fn.total_cost)"></div>
                        </div>
                        <div class="flex justify-between mt-0.5">
                          <span class="text-[9px] text-gray-400">{{ fn.total_calls }} calls \u00B7 avg {{ formatCost(fn.avg_cost) }}/call</span>
                          <span class="text-[9px]" style="color: var(--hg-text-tertiary);">{{ fn.avg_latency_ms.toFixed(0) }}ms avg</span>
                        </div>
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- Usage by Model -->
              @if (aiConfig.usageByModel().length > 0) {
                <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-3 space-y-2">
                  <p class="text-[11px] font-semibold text-gray-900">Cost by Model</p>
                  @for (m of aiConfig.usageByModel(); track m.model_id) {
                    <div class="flex items-center gap-2">
                      <div class="w-8 h-8 rounded-xl flex items-center justify-center text-[9px] font-bold flex-shrink-0"
                        [class]="getProviderBg(getProviderFromModelId(m.model_id))">
                        {{ getProviderInitial(getProviderFromModelId(m.model_id)) }}
                      </div>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between">
                          <p class="text-[11px] font-medium truncate text-gray-900">{{ getShortModelName(m.model_id) }}</p>
                          <span class="text-[11px] font-semibold text-gray-900">{{ formatCost(m.total_cost) }}</span>
                        </div>
                        <span class="text-[9px]" style="color: var(--hg-text-tertiary);">{{ m.total_calls }} calls \u00B7 {{ (m.total_input_tokens / 1000).toFixed(1) }}K in \u00B7 {{ (m.total_output_tokens / 1000).toFixed(1) }}K out</span>
                      </div>
                    </div>
                  }
                </div>
              }
            } @else {
              <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-8 text-center">
                <p class="text-3xl mb-2">\uD83D\uDCB0</p>
                <p class="text-xs text-gray-500">No usage data yet</p>
                <p class="text-[10px] mt-1 text-gray-400">AI usage costs will appear here after your first AI-powered action</p>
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
          <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Profile</p>
          <p class="text-xs text-gray-500 -mt-2">Your information is used to personalize AI diagnoses and recommendations</p>

          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">Display Name</label>
                <input type="text" [(ngModel)]="profileForm.full_name" placeholder="Your name"
                  class="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">Date of Birth</label>
                <input type="date" [(ngModel)]="profileForm.date_of_birth"
                  class="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">Sex</label>
                <select [(ngModel)]="profileForm.sex"
                  class="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">Blood Type</label>
                <select [(ngModel)]="profileForm.blood_type"
                  class="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
                  <option value="">Select</option>
                  <option value="A+">A+</option><option value="A-">A-</option>
                  <option value="B+">B+</option><option value="B-">B-</option>
                  <option value="AB+">AB+</option><option value="AB-">AB-</option>
                  <option value="O+">O+</option><option value="O-">O-</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">Height (cm)</label>
                <input type="number" [(ngModel)]="profileForm.height_cm" placeholder="170"
                  class="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">Weight (kg)</label>
                <input type="number" [(ngModel)]="profileForm.weight_kg" placeholder="70"
                  class="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-300">
              </div>
            </div>

            <div class="flex items-start gap-2 p-3 rounded-xl bg-primary-50/50">
              <span class="text-xs">ℹ️</span>
              <p class="text-[10px] text-primary-600">This info helps our AI provide accurate, age and gender-appropriate health advice.</p>
            </div>

            <div class="flex items-center gap-3">
              <button (click)="saveProfile()" [disabled]="savingProfile()"
                class="px-6 py-2.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-primary-600 to-primary-500 disabled:opacity-50 shadow-lg shadow-primary-500/25 transition-all">
                {{ savingProfile() ? 'Saving...' : 'Save Profile' }}
              </button>
              @if (profileSaved()) {
                <span class="text-xs text-green-600 font-medium">Saved</span>
              }
            </div>
          </div>

          <!-- Timezone -->
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-3">
            <div class="flex items-center gap-3 mb-1">
              <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-lg">🌍</div>
              <div>
                <p class="text-sm font-semibold text-gray-900">Timezone</p>
                <p class="text-[10px] text-gray-400">All diary times, meal logs, and reminders use this timezone</p>
              </div>
            </div>

            <div>
              <select
                class="w-full text-xs rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-gray-900 focus:border-primary-400 focus:ring-1 focus:ring-primary-400 transition-colors"
                [value]="prefs().timezone || timezoneService.timezone()"
                (change)="onTimezoneChange($any($event.target).value)">
                <optgroup label="Common Timezones">
                  @for (tz of commonTimezones; track tz.id) {
                    <option [value]="tz.id" [selected]="(prefs().timezone || timezoneService.timezone()) === tz.id">
                      {{ tz.label }} ({{ tz.offset }})
                    </option>
                  }
                </optgroup>
                <optgroup label="All Timezones">
                  @for (tz of allTimezones; track tz.id) {
                    <option [value]="tz.id" [selected]="(prefs().timezone || timezoneService.timezone()) === tz.id">
                      {{ tz.id.replace('_', ' ') }} ({{ tz.offset }})
                    </option>
                  }
                </optgroup>
              </select>
              <p class="text-[10px] mt-1.5 text-gray-400">
                Current: {{ timezoneService.timezoneLabel() }}
              </p>
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB 3: PREFERENCES                            -->
      <!-- ============================================ -->
      @if (activeTab() === 'preferences') {
        <div class="space-y-4">
          <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Preferences</p>

          <!-- Voice Settings -->
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-4">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Voice Settings</p>

            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1.5">Voice input language</label>
              <div class="flex gap-3">
                @for (lang of ['en', 'hi', 'hinglish']; track lang) {
                  <label class="flex items-center gap-1.5 text-xs cursor-pointer text-gray-900">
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
              <label class="block text-xs font-medium text-gray-600 mb-1.5">Dr. Arjun voice speed: {{ prefs().tts_speed }}x</label>
              <input type="range" min="0.5" max="2.0" step="0.1" [value]="prefs().tts_speed"
                (input)="updatePref('tts_speed', +$any($event.target).value)"
                class="w-full accent-primary-600">
              <div class="flex justify-between text-[10px] text-gray-400">
                <span>0.5x Slow</span>
                <span>1.0x Normal</span>
                <span>2.0x Fast</span>
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1.5">Speech recognition language</label>
              <div class="flex gap-3">
                @for (lang of ['en', 'hi']; track lang) {
                  <label class="flex items-center gap-1.5 text-xs cursor-pointer text-gray-900">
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
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-3">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Dashboard Widgets</p>
            <p class="text-[10px] text-gray-400">Choose which widgets appear on your dashboard</p>

            @for (widget of widgetList; track widget.key) {
              <div class="flex items-center justify-between py-2 cursor-pointer" (click)="toggleWidget(widget.key)">
                <span class="text-xs text-gray-900">{{ widget.label }}</span>
                <button
                  class="w-12 h-7 rounded-full transition-colors relative"
                  [class]="prefs().dashboard_widgets[widget.key] ? 'bg-primary-500' : 'bg-gray-300'"
                  role="switch"
                  [attr.aria-checked]="prefs().dashboard_widgets[widget.key]">
                  <span
                    class="absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform"
                    [style.transform]="prefs().dashboard_widgets[widget.key] ? 'translateX(20px)' : 'translateX(0)'">
                  </span>
                </button>
              </div>
            }
          </div>

          <!-- Diary Settings -->
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-3">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Diary Settings</p>

            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1.5">Default input mode</label>
              <div class="flex gap-3">
                @for (mode of ['text', 'voice', 'photo']; track mode) {
                  <label class="flex items-center gap-1.5 text-xs cursor-pointer text-gray-900">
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
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-3">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Units</p>

            <div class="flex items-center gap-6">
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1.5">Weight</label>
                <div class="flex gap-3">
                  @for (unit of ['kg', 'lbs']; track unit) {
                    <label class="flex items-center gap-1.5 text-xs cursor-pointer text-gray-900">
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
                <label class="block text-xs font-medium text-gray-600 mb-1.5">Height</label>
                <div class="flex gap-3">
                  @for (unit of ['cm', 'ft_in']; track unit) {
                    <label class="flex items-center gap-1.5 text-xs cursor-pointer text-gray-900">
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
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-3">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Notifications</p>
            <p class="text-[10px] text-gray-400">Choose which in-app notifications you receive</p>

            @for (pref of notifPrefList; track pref.key) {
              <div class="flex items-center justify-between py-2 cursor-pointer" (click)="toggleNotifPref(pref.key)">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-sm">{{ pref.icon }}</div>
                  <span class="text-xs text-gray-900">{{ pref.label }}</span>
                </div>
                <button
                  class="w-12 h-7 rounded-full transition-colors relative"
                  [class]="notifPrefs()[pref.key] ? 'bg-primary-500' : 'bg-gray-300'"
                  role="switch"
                  [attr.aria-checked]="notifPrefs()[pref.key]">
                  <span
                    class="absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform"
                    [style.transform]="notifPrefs()[pref.key] ? 'translateX(20px)' : 'translateX(0)'">
                  </span>
                </button>
              </div>
            }

            <!-- Browser Notifications -->
            <div class="pt-3 border-t border-gray-100">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-sm">🌐</div>
                  <div>
                    <span class="text-xs font-medium text-gray-900">Browser Notifications</span>
                    <p class="text-[10px] mt-0.5 text-gray-400">Get notified even when the app is in the background</p>
                  </div>
                </div>
                @if (inAppNotifService.browserPermission() === 'granted' && notifPrefs().browser_notifications) {
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-700">Enabled</span>
                    <button (click)="toggleNotifPref('browser_notifications')"
                      class="px-3 py-1.5 rounded-xl text-[10px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors">
                      Disable
                    </button>
                  </div>
                } @else if (inAppNotifService.browserPermission() === 'denied') {
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-100 text-red-600">Blocked</span>
                } @else {
                  <button (click)="enableBrowserNotifications()"
                    class="px-4 py-2 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-primary-600 to-primary-500 transition-all">
                    Enable
                  </button>
                }
              </div>
              @if (inAppNotifService.browserPermission() === 'denied') {
                <p class="text-[10px] mt-1 text-gray-400 ml-13">To enable, allow notifications for this site in your browser settings.</p>
              }
            </div>
          </div>

          <!-- Save indicator -->
          @if (prefsSaved()) {
            <div class="text-xs text-green-600 font-medium text-right">Saved</div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB: FEATURE MODULES                           -->
      <!-- ============================================ -->
      @if (activeTab() === 'modules') {
        <div class="space-y-4">
          <div>
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Feature Modules</p>
            <p class="text-xs mt-1 text-gray-500">Enable or disable features to customize your experience. Disabled modules are hidden from navigation and dashboard. Your data is never deleted.</p>
          </div>

          @for (group of moduleGroups; track group.group) {
            <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-4">
              <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                {{ group.icon }} {{ group.label }}
              </p>

              <div class="space-y-1">
                @for (mod of group.modules; track mod.key) {
                  <div class="flex items-center rounded-xl hover:bg-gray-50/50 transition-colors py-3 px-3">
                    <div class="flex items-center gap-3 flex-1 min-w-0">
                      <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-lg shrink-0">{{ mod.icon }}</div>
                      <div class="min-w-0">
                        <p class="text-xs font-medium truncate text-gray-900">{{ mod.label }}</p>
                        <p class="text-[10px] truncate text-gray-400">{{ mod.description }}</p>
                      </div>
                    </div>

                    <!-- Toggle Switch -->
                    <div class="flex-shrink-0 ml-3">
                      <button
                        (click)="onModuleToggle(mod.key, !featureModulesService.modules()[mod.key])"
                        class="w-12 h-7 rounded-full transition-colors relative"
                        [class]="featureModulesService.modules()[mod.key] ? 'bg-primary-500' : 'bg-gray-300'"
                        role="switch"
                        [attr.aria-checked]="featureModulesService.modules()[mod.key]">
                        <span
                          class="absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform"
                          [style.transform]="featureModulesService.modules()[mod.key] ? 'translateX(20px)' : 'translateX(0)'">
                        </span>
                      </button>
                    </div>
                  </div>

                  <!-- Dependency warning -->
                  @if (mod.dependencies?.length) {
                    @for (dep of mod.dependencies; track dep) {
                      @if (!featureModulesService.modules()[dep]) {
                        <p class="text-[10px] text-amber-500 ml-16 -mt-1 mb-1">
                          Requires {{ featureModulesService.getModuleLabel(dep) }} to be enabled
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
              class="px-3 py-1.5 rounded-xl text-[11px] font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors">
              Reset to defaults
            </button>
            @if (modulesSaved()) {
              <span class="text-[11px] text-green-600 font-medium">Saved</span>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB 4: DATA MANAGEMENT                        -->
      <!-- ============================================ -->
      @if (activeTab() === 'data') {
        <div class="space-y-4">
          <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Data Management</p>

          <!-- Samsung Health Import Quick Link -->
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-4 cursor-pointer hover:shadow-md transition-shadow" (click)="router.navigate(['/samsung-import'])">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-xl">\uD83D\uDCF1</div>
              <div class="flex-1">
                <p class="text-sm font-semibold text-gray-900">Import Samsung Health Data</p>
                <p class="text-[11px] text-gray-500">Upload your Samsung Health export ZIP file to import historical health data</p>
              </div>
              <svg class="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
            </div>
          </div>

          <!-- Reprocess Data -->
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-4">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Reprocess Data</p>

            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-sm">🔄</div>
                <div>
                  <p class="text-xs font-medium text-gray-900">Backfill Biomarker History</p>
                  <p class="text-[10px] text-gray-500">Re-extract biomarkers from all blood reports into trend tracking.</p>
                </div>
              </div>
              <button (click)="backfillBiomarkers()" [disabled]="backfilling()"
                class="px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 disabled:opacity-50 transition-colors shrink-0">
                {{ backfilling() ? 'Running...' : 'Rerun Backfill' }}
              </button>
            </div>
          </div>

          <!-- Clear Cached Data -->
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-4">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Clear Cached Data</p>

            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-sm">🗑️</div>
                <div>
                  <p class="text-xs font-medium text-gray-900">Clear AI Trend Analysis Cache</p>
                  <p class="text-[10px] text-gray-500">Forces a fresh AI analysis next time you visit Health Trends.</p>
                </div>
              </div>
              <button (click)="clearTrendCache()" [disabled]="clearingCache()"
                class="px-3 py-1.5 rounded-xl text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 disabled:opacity-50 transition-colors shrink-0">
                {{ clearingCache() ? 'Clearing...' : 'Clear Cache' }}
              </button>
            </div>
          </div>

          <!-- Data Summary -->
          <div class="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/60 p-5 space-y-3">
            <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Data Summary</p>

            @if (dataSummaryLoading()) {
              <div class="space-y-2">
                @for (i of [1,2,3,4,5]; track i) {
                  <div class="h-4 rounded-xl animate-pulse bg-gray-100"></div>
                }
              </div>
            } @else {
              <div class="grid grid-cols-2 gap-2">
                <div class="flex justify-between items-center text-xs p-3 rounded-xl bg-gray-50/80">
                  <span class="text-gray-500">🧪 Blood Reports</span>
                  <span class="font-semibold text-gray-900">{{ dataSummary().medical_records }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-3 rounded-xl bg-gray-50/80">
                  <span class="text-gray-500">📈 Biomarkers</span>
                  <span class="font-semibold text-gray-900">{{ dataSummary().biomarkers }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-3 rounded-xl bg-gray-50/80">
                  <span class="text-gray-500">📝 Diary Entries</span>
                  <span class="font-semibold text-gray-900">{{ dataSummary().diary_entries }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-3 rounded-xl bg-gray-50/80">
                  <span class="text-gray-500">✅ Checklist Items</span>
                  <span class="font-semibold text-gray-900">{{ dataSummary().checklist_items }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-3 rounded-xl bg-gray-50/80">
                  <span class="text-gray-500">⌚ Wearable Entries</span>
                  <span class="font-semibold text-gray-900">{{ dataSummary().wearable_entries }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-3 rounded-xl bg-gray-50/80">
                  <span class="text-gray-500">⚖️ Body Comp Scans</span>
                  <span class="font-semibold text-gray-900">{{ dataSummary().body_comp_scans }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-3 rounded-xl bg-gray-50/80 col-span-2">
                  <span class="text-gray-500">📸 Photos Captured</span>
                  <span class="font-semibold text-gray-900">{{ dataSummary().photos_captured }}</span>
                </div>
              </div>

              <div class="pt-3 border-t border-gray-100">
                <p class="text-[10px] text-gray-400">Supabase: Connected</p>
              </div>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB: ADMIN (visible to admins only)           -->
      <!-- ============================================ -->
      @if (activeTab() === 'admin' && isAdmin()) {
        <div class="space-y-4">
          <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">User Management</p>

          @if (adminLoading()) {
            <div class="text-center py-8 text-gray-400 text-sm">Loading users...</div>
          } @else {
            <!-- Pending Users -->
            @for (user of pendingUsers(); track user.user_id) {
              <div class="bg-white rounded-2xl border p-4 flex items-center gap-4"
                   [class.border-amber-200]="user.account_status === 'pending'"
                   [class.border-green-200]="user.account_status === 'approved'"
                   [class.border-red-200]="user.account_status === 'rejected'">
                <!-- Avatar -->
                <div class="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
                     [style.background-color]="user.account_status === 'approved' ? '#22c55e' : user.account_status === 'rejected' ? '#ef4444' : '#f59e0b'">
                  @if (user.avatar_url) {
                    <img [src]="user.avatar_url" class="w-10 h-10 rounded-full object-cover" alt="">
                  } @else {
                    {{ (user.name || user.email || '?')[0].toUpperCase() }}
                  }
                </div>

                <!-- Info -->
                <div class="flex-1 min-w-0">
                  <p class="font-semibold text-sm text-gray-900 truncate">{{ user.name || 'Unknown' }}</p>
                  <p class="text-xs text-gray-500 truncate">{{ user.email }}</p>
                  <p class="text-[10px] text-gray-400 mt-0.5">
                    Signed up: {{ user.signed_up_at | date:'dd MMM yyyy' }}
                    @if (user.account_status === 'approved') {
                      · Approved {{ user.approved_at | date:'dd MMM' }}
                    }
                  </p>
                </div>

                <!-- Status Badge + Actions -->
                <div class="flex items-center gap-2 shrink-0">
                  @if (user.account_status === 'pending') {
                    <button (click)="approveUser(user.user_id, 'approve')"
                      [disabled]="approvingUserId() === user.user_id"
                      class="px-3 py-1.5 text-xs font-semibold bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50">
                      Approve
                    </button>
                    <button (click)="approveUser(user.user_id, 'reject')"
                      [disabled]="approvingUserId() === user.user_id"
                      class="px-3 py-1.5 text-xs font-semibold bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50">
                      Reject
                    </button>
                  } @else if (user.account_status === 'approved') {
                    <span class="px-2 py-1 text-[10px] font-semibold bg-green-100 text-green-700 rounded-full">Approved</span>
                  } @else if (user.account_status === 'rejected') {
                    <span class="px-2 py-1 text-[10px] font-semibold bg-red-100 text-red-700 rounded-full">Rejected</span>
                    <button (click)="approveUser(user.user_id, 'approve')"
                      [disabled]="approvingUserId() === user.user_id"
                      class="px-3 py-1.5 text-xs font-semibold bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50">
                      Approve
                    </button>
                  }
                </div>
              </div>
            } @empty {
              <div class="text-center py-8 text-gray-400 text-sm">No users found</div>
            }
          }
        </div>
      }

      <!-- Version Footer -->
      <div class="text-center py-4">
        <p class="text-[10px] text-gray-400">DocAway v1.0</p>
      </div>
    </div>
  `,
})
export class SettingsComponent implements OnInit {
  // Tab + Admin
  isAdmin = signal(false);
  activeTab = signal<SettingsTab>('profile');
  pendingUsers = signal<PendingUser[]>([]);
  adminLoading = signal(false);
  approvingUserId = signal<string | null>(null);

  // API Key state
  apiKeyStates = signal<ApiKeyState[]>([]);

  // AI Model state — loaded from localStorage, falls back to defaults
  models = signal<AIModel[]>(this.loadTestModels());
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
    units_weight: 'kg', units_height: 'cm', timezone: 'Asia/Kolkata',
  });
  prefsSaved = signal(false);
  private saveDebounceTimer: any;

  // Timezone (initialized in ngOnInit after DI is ready)
  commonTimezones: TimezoneOption[] = [];
  allTimezones: TimezoneOption[] = [];
  timezoneSearchMode = signal(false);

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
    public timezoneService: TimezoneService,
  ) {}

  // Feature module toggles
  moduleGroups: { group: string; label: string; icon: string; modules: ModuleInfo[] }[] = [];
  modulesSaved = signal(false);

  ngOnInit(): void {
    this.checkAdminStatus();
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
    // Timezone lists
    this.commonTimezones = this.timezoneService.getCommonTimezones();
    this.allTimezones = this.timezoneService.getAllTimezones();

    // Check for ?tab=admin query param (from notification links)
    const urlParams = new URLSearchParams(window.location.search);
    const tabParam = urlParams.get('tab');
    if (tabParam === 'admin') this.activeTab.set('admin');
  }

  private async checkAdminStatus(): Promise<void> {
    try {
      const { data } = await this.supabaseService.getSession();
      if (!data.session) return;
      const { data: admin } = await this.supabaseService
        .from('app_admins')
        .select('user_id')
        .eq('user_id', data.session.user.id)
        .maybeSingle();
      this.isAdmin.set(!!admin);
      if (admin) {
        this.activeTab.set('api_keys');
        this.loadPendingUsers();
      }
    } catch { /* ignore */ }
  }

  async loadPendingUsers(): Promise<void> {
    this.adminLoading.set(true);
    try {
      const { data, error } = await this.supabaseService.functions().invoke('list-pending-users', {});
      if (error) throw error;
      this.pendingUsers.set(data?.users || []);
    } catch (err) {
      console.error('[Settings] loadPendingUsers error:', err);
    } finally {
      this.adminLoading.set(false);
    }
  }

  async approveUser(userId: string, action: 'approve' | 'reject'): Promise<void> {
    this.approvingUserId.set(userId);
    try {
      const { data, error } = await this.supabaseService.functions().invoke('approve-user', {
        body: { action, target_user_id: userId },
      });
      if (error) throw error;
      this.notification.show(`User ${action === 'approve' ? 'approved' : 'rejected'}`, 'success');
      await this.loadPendingUsers();
    } catch (err) {
      this.notification.show(`Failed to ${action} user: ${(err as Error).message}`, 'error');
    } finally {
      this.approvingUserId.set(null);
    }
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
      // Sync timezone with TimezoneService
      if (settings.timezone) {
        this.timezoneService.initFromSettings(settings.timezone);
      }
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

  onTimezoneChange(tz: string): void {
    this.timezoneService.setTimezone(tz);
    this.updatePref('timezone', tz);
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
    const validModels = this.models().filter(m => m.id.trim().length > 0);
    this.models.set(this.models().map(m => m.id.trim() ? { ...m, status: 'testing' as const } : m));
    const startTime = Date.now();
    try {
      const { data, error } = await this.supabaseService.functions().invoke('test-models', {
        body: { model_ids: validModels.map(m => m.id) },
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
  // Model Persistence & Editing
  // ============================

  private loadTestModels(): AIModel[] {
    try {
      const saved = localStorage.getItem(TEST_MODELS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Pick<AIModel, 'id' | 'name' | 'provider' | 'icon'>[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map(m => ({ ...m, status: 'idle' as const, lastTestTime: null, lastResponseMs: null }));
        }
      }
    } catch { /* fall through to defaults */ }
    return DEFAULT_TEST_MODELS.map(m => ({ ...m, status: 'idle' as const, lastTestTime: null, lastResponseMs: null }));
  }

  private saveTestModels(): void {
    const stripped = this.models().map(m => ({ id: m.id, name: m.name, provider: m.provider, icon: m.icon }));
    localStorage.setItem(TEST_MODELS_STORAGE_KEY, JSON.stringify(stripped));
  }

  private deriveModelMeta(modelId: string): { name: string; provider: string; icon: string } {
    const provider = modelId.startsWith('anthropic/') ? 'Anthropic'
      : modelId.startsWith('google/') ? 'Google'
      : modelId.startsWith('openai/') ? 'OpenAI' : 'Unknown';
    const icon = provider === 'Anthropic' ? '🟣' : provider === 'Google' ? '🔵' : provider === 'OpenAI' ? '🟢' : '⚪';
    const rawName = modelId.split('/').pop() || modelId;
    const name = rawName.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    return { name, provider, icon };
  }

  onModelIdChange(index: number, event: Event): void {
    const newId = (event.target as HTMLInputElement).value.trim();
    const current = this.models()[index];
    if (!current || (!newId && !current.id) || newId === current.id) return;
    if (!newId) {
      // User cleared the field — keep empty
      this.models.update(models => models.map((m, i) =>
        i === index ? { ...m, id: '', name: 'New Model', provider: '', icon: '⚪', status: 'idle' as const, lastTestTime: null, lastResponseMs: null } : m
      ));
    } else {
      const meta = this.deriveModelMeta(newId);
      this.models.update(models => models.map((m, i) =>
        i === index ? { ...m, id: newId, ...meta, status: 'idle' as const, lastTestTime: null, lastResponseMs: null } : m
      ));
    }
    this.saveTestModels();
  }

  addModel(): void {
    const newModel: AIModel = {
      id: '', name: 'New Model', provider: '', icon: '⚪',
      status: 'idle', lastTestTime: null, lastResponseMs: null, isCustom: true,
    };
    this.models.update(m => [...m, newModel]);
    setTimeout(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>('.model-id-input');
      inputs[inputs.length - 1]?.focus();
    }, 50);
  }

  removeModelAt(index: number): void {
    if (this.models().length <= 1) return;
    this.models.update(m => m.filter((_, i) => i !== index));
    this.saveTestModels();
  }

  isValidProvider(modelId: string): boolean {
    return modelId.startsWith('anthropic/') || modelId.startsWith('google/') || modelId.startsWith('openai/');
  }

  resetModelsToDefault(): void {
    this.models.set(DEFAULT_TEST_MODELS.map(m => ({ ...m, status: 'idle' as const, lastTestTime: null, lastResponseMs: null })));
    this.saveTestModels();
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
    const gaiKey = keys.find(k => k.keyName === 'google_ai' && k.info.is_set);
    const oaiKey = keys.find(k => k.keyName === 'openai' && k.info.is_set);
    if (!gaiKey?.info.is_set && !oaiKey?.info.is_set) {
      this.notification.show('Add a Google AI or OpenAI key first', 'error');
      return;
    }
    // Fetch actual key values from DB since we only have metadata
    let gaiKeyValue: string | null = null;
    let oaiKeyValue: string | null = null;
    try {
      const { data: sessionData } = await this.supabaseService.getSession();
      const userId = sessionData.session?.user?.id;
      if (userId) {
        if (gaiKey?.info.is_set) {
          const { data } = await this.supabaseService.from('user_api_keys').select('key_value').eq('user_id', userId).eq('key_name', 'google_ai').eq('is_active', true).maybeSingle();
          gaiKeyValue = data?.key_value || null;
        }
        if (oaiKey?.info.is_set) {
          const { data } = await this.supabaseService.from('user_api_keys').select('key_value').eq('user_id', userId).eq('key_name', 'openai').eq('is_active', true).maybeSingle();
          oaiKeyValue = data?.key_value || null;
        }
      }
    } catch (err) {
      console.warn('[Settings] Key fetch for discovery failed:', err);
    }
    await this.aiConfig.fetchAvailableModels(gaiKeyValue, oaiKeyValue);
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

  /** Well-known models that should always appear in the dropdown, organized by provider */
  private readonly WELL_KNOWN_MODELS: Array<{ model_id: string; provider_route: string }> = [
    // Anthropic
    { model_id: 'anthropic/claude-opus-5', provider_route: 'anthropic_direct' },
    { model_id: 'anthropic/claude-sonnet-5', provider_route: 'anthropic_direct' },
    { model_id: 'anthropic/claude-haiku-4.5', provider_route: 'anthropic_direct' },
    // OpenAI
    { model_id: 'openai/gpt-5.6-sol', provider_route: 'openai_direct' },
    { model_id: 'openai/gpt-5.6-terra', provider_route: 'openai_direct' },
    { model_id: 'openai/gpt-4o', provider_route: 'openai_direct' },
    { model_id: 'openai/o3', provider_route: 'openai_direct' },
    { model_id: 'openai/o4-mini', provider_route: 'openai_direct' },
    // Google
    { model_id: 'google/gemini-3.1-pro-preview', provider_route: 'google_ai' },
    { model_id: 'google/gemini-3.7-flash', provider_route: 'google_ai' },
    { model_id: 'google/gemini-2.5-pro', provider_route: 'google_ai' },
  ];

  /** Combined list of all models available for the dropdown: well-known + built-in defaults + user-selected + test cards */
  getAllDropdownModels(): Array<{ model_id: string; provider_route: string }> {
    const seen = new Set<string>();
    const models: Array<{ model_id: string; provider_route: string }> = [];

    const addModel = (m: { model_id: string; provider_route: string }) => {
      const key = m.model_id + '|' + m.provider_route;
      if (!seen.has(key)) {
        seen.add(key);
        models.push(m);
      }
    };

    // 1. Add well-known models first (includes OpenAI, Anthropic, Google)
    for (const m of this.WELL_KNOWN_MODELS) addModel(m);

    // 2. Add built-in defaults from AI_FUNCTIONS
    for (const m of this.getBuiltInModels()) addModel(m);

    // 3. Add user-selected models from the Model Hub
    for (const sm of this.aiConfig.selectedModels()) {
      addModel({ model_id: sm.model_id, provider_route: sm.provider_route });
    }

    // 4. Add models from test cards (user may have added custom ones)
    for (const tm of this.models()) {
      if (tm.id && tm.id.includes('/')) {
        const route = tm.id.startsWith('anthropic/') ? 'anthropic_direct'
          : tm.id.startsWith('google/') ? 'google_ai'
          : tm.id.startsWith('openai/') && tm.id.endsWith('-pro') ? 'openai_responses'
          : tm.id.startsWith('openai/') ? 'openai_direct'
          : 'unknown';
        addModel({ model_id: tm.id, provider_route: route });
      }
    }

    // Sort: Anthropic first, then OpenAI, then Google, then others
    models.sort((a, b) => {
      const order = (id: string) => id.startsWith('anthropic/') ? 0 : id.startsWith('openai/') ? 1 : id.startsWith('google/') ? 2 : 3;
      return order(a.model_id) - order(b.model_id) || a.model_id.localeCompare(b.model_id);
    });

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
    // Format display names for each provider
    if (modelId.startsWith('anthropic/')) {
      // claude-opus-4.6 → Claude Opus 4.6, claude-haiku-4.5 → Claude Haiku 4.5
      return name.replace('claude-', '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }
    if (modelId.startsWith('openai/')) {
      // gpt-5.2-pro → GPT-5.2 Pro, o3 → O3, o4-mini → O4 Mini
      return name.replace(/^gpt-/, 'GPT-').replace(/^o(\d)/, 'O$1').replace(/-/g, ' ').replace(/\b(pro|mini|sol|terra|luna)\b/gi, m => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
    }
    if (modelId.startsWith('google/')) {
      // gemini-3.1-pro-preview → Gemini 3.1 Pro, gemini-3.7-flash → Gemini 3 Flash
      return name.replace('gemini-', 'Gemini ').replace('-preview', '').replace(/-/g, ' ').replace(/\b(pro|flash|ultra)\b/gi, m => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
    }
    return name;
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
