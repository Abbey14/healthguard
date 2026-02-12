import { Component, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../core/services/supabase.service';
import { SettingsService, UserSettings, DashboardWidgetPrefs, ApiKeyInfo, DataSummary } from '../../core/services/settings.service';
import { ProfileService } from '../../core/services/profile.service';
import { UserProfile } from '../../core/models/user-profile.model';
import { NotificationService } from '../../core/services/notification.service';

type SettingsTab = 'api_keys' | 'profile' | 'preferences' | 'data';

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
  { keyName: 'openrouter', label: 'OpenRouter', icon: '🤖', description: 'Powers all AI features: diagnosis, treatment, chat, image classification, research, trend analysis', helpUrl: 'https://openrouter.ai/keys' },
  { keyName: 'deepgram', label: 'Deepgram', icon: '🎤', description: 'Speech-to-text for voice diary entries and Dr. Arjun voice input', helpUrl: 'https://console.deepgram.com' },
  { keyName: 'elevenlabs', label: 'ElevenLabs', icon: '🔊', description: 'Text-to-speech for Dr. Arjun voice responses and voice transcription', helpUrl: 'https://elevenlabs.io' },
];

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [DatePipe, FormsModule],
  template: `
    <div class="space-y-6 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div>
        <h1 class="text-xl font-bold text-gray-900">Settings</h1>
        <p class="text-xs text-gray-500 mt-0.5">
          API keys, profile, preferences, and data management
        </p>
      </div>

      <!-- ============================================ -->
      <!-- Tab Bar                                       -->
      <!-- ============================================ -->
      <div class="flex gap-1 border-b border-gray-200 -mb-px overflow-x-auto">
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
            <h2 class="text-sm font-bold text-gray-800">API Keys & Services</h2>
            <p class="text-[10px] text-gray-500 mt-0.5">Manage your API keys for AI, voice, and speech services</p>
          </div>

          <!-- API Key Cards -->
          @for (key of apiKeyStates(); track key.keyName) {
            <div class="card p-4">
              <div class="flex items-center justify-between mb-2">
                <div class="flex items-center gap-2">
                  <span class="text-lg">{{ key.icon }}</span>
                  <div>
                    <h3 class="text-sm font-bold text-gray-900">{{ key.label }}</h3>
                    <p class="text-[10px] text-gray-500">{{ key.description }}</p>
                  </div>
                </div>
                <span class="text-xs font-medium px-2 py-0.5 rounded-full"
                  [class]="key.info.is_set ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'">
                  {{ key.info.is_set ? '✅ Active' : '⚠️ Not Set' }}
                </span>
              </div>

              <!-- Status info -->
              @if (key.info.is_set) {
                <div class="text-[10px] text-gray-400 mb-2">
                  @if (key.info.last_tested_at) {
                    Last tested: {{ key.info.last_tested_at | date:'MMM d, h:mm a' }} —
                    <span [class]="key.info.last_test_result === 'success' ? 'text-green-600' : key.info.last_test_result === 'failed' ? 'text-red-500' : 'text-gray-400'">
                      {{ key.info.last_test_result === 'success' ? '✅ Valid' : key.info.last_test_result === 'failed' ? '❌ Failed' : '⏳ Untested' }}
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
                    class="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent">
                  <button (click)="testAndSaveKey(key)"
                    [disabled]="!key.inputValue || key.isTesting"
                    class="px-3 py-2 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 disabled:opacity-50">
                    {{ key.isTesting ? '🔄 Testing...' : '🧪 Test & Save' }}
                  </button>
                  <button (click)="key.isEditing = false; key.inputValue = ''; key.testResult = null"
                    class="px-3 py-2 bg-gray-100 text-gray-600 rounded-lg text-xs font-medium border border-gray-200 hover:bg-gray-200">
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
                      class="px-3 py-1.5 text-[11px] font-medium border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 disabled:opacity-50">
                      {{ key.isTesting ? '🔄...' : '🧪 Test Key' }}
                    </button>
                    <button (click)="key.isEditing = true; key.inputValue = ''; key.testResult = null"
                      class="px-3 py-1.5 text-[11px] font-medium border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50">
                      🔄 Change Key
                    </button>
                    <button (click)="removeKey(key)"
                      class="px-3 py-1.5 text-[11px] font-medium border border-red-200 text-red-600 rounded-lg hover:bg-red-50">
                      🗑️ Remove
                    </button>
                  } @else {
                    <button (click)="key.isEditing = true; key.inputValue = ''; key.testResult = null"
                      class="px-3 py-1.5 text-[11px] font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700">
                      ➕ Add Key
                    </button>
                  }
                </div>

                @if (!key.info.is_set) {
                  <p class="text-[10px] text-gray-400 mt-2">💡 Get a key at <a [href]="key.helpUrl" target="_blank" class="text-primary-600 hover:underline">{{ key.helpUrl }}</a></p>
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
              <h2 class="text-sm font-bold text-gray-800 flex items-center gap-2">
                <svg class="w-4 h-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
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
                <div class="card p-4 transition-all" [class]="getModelCardClass(model)">
                  <div class="flex items-center justify-between mb-3">
                    <div class="flex items-center gap-2">
                      <span class="text-xl">{{ model.icon }}</span>
                      <div>
                        <h3 class="text-sm font-bold text-gray-900">{{ model.name }}</h3>
                        <p class="text-[10px] text-gray-400">{{ model.provider }}</p>
                      </div>
                    </div>
                    <span class="text-sm">
                      @if (model.status === 'connected') { ✅ }
                      @else if (model.status === 'failed') { ❌ }
                      @else if (model.status === 'testing') { ⏳ }
                      @else { <span class="inline-block w-2.5 h-2.5 rounded-full bg-gray-300"></span> }
                    </span>
                  </div>
                  <div class="mb-3 px-2 py-1.5 bg-gray-50 rounded-lg border border-gray-100">
                    <p class="text-[10px] font-mono text-gray-500 break-all">{{ model.id }}</p>
                  </div>
                  <div class="mb-3">
                    @if (model.lastResponseMs !== null) {
                      <span class="text-[11px] text-gray-600">Response: <span class="font-semibold" [class]="getLatencyColor(model.lastResponseMs)">{{ model.lastResponseMs }}ms</span></span>
                    } @else if (model.status === 'failed') {
                      <span class="text-[11px] text-red-600">Connection failed</span>
                    } @else {
                      <p class="text-[11px] text-gray-400 italic">Not yet tested</p>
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
            <h2 class="text-sm font-bold text-gray-800 flex items-center gap-2">
              <svg class="w-4 h-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
              </svg>
              Diagnostic History
            </h2>

            @if (historyLoading()) {
              <div class="space-y-2">
                @for (i of [1,2,3]; track i) {
                  <div class="card p-4"><div class="h-8 bg-gray-100 rounded animate-pulse"></div></div>
                }
              </div>
            } @else if (diagnosticHistory().length === 0) {
              <div class="card p-6 text-center">
                <p class="text-xs text-gray-500">No diagnostic runs yet</p>
              </div>
            } @else {
              <div class="card overflow-hidden divide-y divide-gray-100">
                @for (entry of diagnosticHistory(); track entry.id) {
                  <div class="px-4 py-3 flex items-center gap-3 hover:bg-gray-50 transition-colors">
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
                        <span class="text-xs font-semibold text-gray-800">{{ entry.created_at | date:'MMM d, y - h:mm a' }}</span>
                        <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold border" [class]="getHistoryStatusColor(entry.d2_status)">{{ getHistoryStatusLabel(entry.d2_status) }}</span>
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
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB 2: PROFILE                                -->
      <!-- ============================================ -->
      @if (activeTab() === 'profile') {
        <div class="space-y-4">
          <div>
            <h2 class="text-sm font-bold text-gray-800">Profile</h2>
            <p class="text-[10px] text-gray-500 mt-0.5">Your information is used to personalize AI diagnoses and recommendations</p>
          </div>

          <div class="card p-5 space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="text-[11px] font-medium text-gray-500 block mb-1">Display Name</label>
                <input type="text" [(ngModel)]="profileForm.full_name" placeholder="Your name"
                  class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent">
              </div>
              <div>
                <label class="text-[11px] font-medium text-gray-500 block mb-1">Date of Birth</label>
                <input type="date" [(ngModel)]="profileForm.date_of_birth"
                  class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent">
              </div>
              <div>
                <label class="text-[11px] font-medium text-gray-500 block mb-1">Sex</label>
                <select [(ngModel)]="profileForm.sex"
                  class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 bg-white">
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="text-[11px] font-medium text-gray-500 block mb-1">Blood Type</label>
                <select [(ngModel)]="profileForm.blood_type"
                  class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 bg-white">
                  <option value="">Select</option>
                  <option value="A+">A+</option><option value="A-">A-</option>
                  <option value="B+">B+</option><option value="B-">B-</option>
                  <option value="AB+">AB+</option><option value="AB-">AB-</option>
                  <option value="O+">O+</option><option value="O-">O-</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>
              <div>
                <label class="text-[11px] font-medium text-gray-500 block mb-1">Height (cm)</label>
                <input type="number" [(ngModel)]="profileForm.height_cm" placeholder="170"
                  class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent">
              </div>
              <div>
                <label class="text-[11px] font-medium text-gray-500 block mb-1">Weight (kg)</label>
                <input type="number" [(ngModel)]="profileForm.weight_kg" placeholder="70"
                  class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent">
              </div>
            </div>

            <div class="flex items-start gap-2 p-2 bg-blue-50 rounded-lg">
              <span class="text-xs">ℹ️</span>
              <p class="text-[10px] text-blue-700">This info helps our AI provide accurate, age and gender-appropriate health advice.</p>
            </div>

            <div class="flex items-center gap-3">
              <button (click)="saveProfile()" [disabled]="savingProfile()"
                class="px-4 py-2 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 disabled:opacity-50">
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
            <h2 class="text-sm font-bold text-gray-800">Preferences</h2>
            <p class="text-[10px] text-gray-500 mt-0.5">Customize your experience</p>
          </div>

          <!-- Voice Settings -->
          <div class="card p-5 space-y-3">
            <h3 class="text-xs font-bold text-gray-700 flex items-center gap-1.5">🎤 Voice Settings</h3>

            <div>
              <label class="text-[11px] font-medium text-gray-500 block mb-1.5">Voice input language</label>
              <div class="flex gap-3">
                @for (lang of ['en', 'hi', 'hinglish']; track lang) {
                  <label class="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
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
              <label class="text-[11px] font-medium text-gray-500 block mb-1.5">Dr. Arjun voice speed: {{ prefs().tts_speed }}x</label>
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
              <label class="text-[11px] font-medium text-gray-500 block mb-1.5">Speech recognition language</label>
              <div class="flex gap-3">
                @for (lang of ['en', 'hi']; track lang) {
                  <label class="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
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
          <div class="card p-5 space-y-3">
            <h3 class="text-xs font-bold text-gray-700 flex items-center gap-1.5">📊 Dashboard Widgets</h3>
            <p class="text-[10px] text-gray-400">Choose which widgets appear on your dashboard</p>

            @for (widget of widgetList; track widget.key) {
              <label class="flex items-center justify-between cursor-pointer py-1">
                <span class="text-xs text-gray-700">{{ widget.label }}</span>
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
          <div class="card p-5 space-y-3">
            <h3 class="text-xs font-bold text-gray-700 flex items-center gap-1.5">📝 Diary Settings</h3>

            <div>
              <label class="text-[11px] font-medium text-gray-500 block mb-1.5">Default input mode</label>
              <div class="flex gap-3">
                @for (mode of ['text', 'voice', 'photo']; track mode) {
                  <label class="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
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
          <div class="card p-5 space-y-3">
            <h3 class="text-xs font-bold text-gray-700 flex items-center gap-1.5">📏 Units</h3>

            <div class="flex items-center gap-6">
              <div>
                <label class="text-[11px] font-medium text-gray-500 block mb-1.5">Weight</label>
                <div class="flex gap-3">
                  @for (unit of ['kg', 'lbs']; track unit) {
                    <label class="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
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
                <label class="text-[11px] font-medium text-gray-500 block mb-1.5">Height</label>
                <div class="flex gap-3">
                  @for (unit of ['cm', 'ft_in']; track unit) {
                    <label class="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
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

          <!-- Save indicator -->
          @if (prefsSaved()) {
            <div class="text-xs text-green-600 font-medium text-right">✓ Saved</div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- TAB 4: DATA MANAGEMENT                        -->
      <!-- ============================================ -->
      @if (activeTab() === 'data') {
        <div class="space-y-4">
          <div>
            <h2 class="text-sm font-bold text-gray-800">Data Management</h2>
            <p class="text-[10px] text-gray-500 mt-0.5">Manage your health data and cached analyses</p>
          </div>

          <!-- Reprocess Data -->
          <div class="card p-5 space-y-4">
            <h3 class="text-xs font-bold text-gray-700 flex items-center gap-1.5">🔄 Reprocess Data</h3>

            <div class="flex items-center justify-between">
              <div>
                <p class="text-xs text-gray-800 font-medium">Backfill Biomarker History</p>
                <p class="text-[10px] text-gray-500">Re-extract biomarkers from all blood reports into trend tracking.</p>
              </div>
              <button (click)="backfillBiomarkers()" [disabled]="backfilling()"
                class="px-3 py-1.5 text-[11px] font-medium border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 disabled:opacity-50 shrink-0">
                {{ backfilling() ? '🔄 Running...' : '🔄 Rerun Backfill' }}
              </button>
            </div>
          </div>

          <!-- Clear Cached Data -->
          <div class="card p-5 space-y-4">
            <h3 class="text-xs font-bold text-gray-700 flex items-center gap-1.5">🗑️ Clear Cached Data</h3>

            <div class="flex items-center justify-between">
              <div>
                <p class="text-xs text-gray-800 font-medium">Clear AI Trend Analysis Cache</p>
                <p class="text-[10px] text-gray-500">Forces a fresh AI analysis next time you visit Health Trends.</p>
              </div>
              <button (click)="clearTrendCache()" [disabled]="clearingCache()"
                class="px-3 py-1.5 text-[11px] font-medium border border-red-200 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50 shrink-0">
                {{ clearingCache() ? '🗑️ Clearing...' : '🗑️ Clear Cache' }}
              </button>
            </div>
          </div>

          <!-- Data Summary -->
          <div class="card p-5 space-y-3">
            <h3 class="text-xs font-bold text-gray-700 flex items-center gap-1.5">📊 Data Summary</h3>

            @if (dataSummaryLoading()) {
              <div class="space-y-2">
                @for (i of [1,2,3,4,5]; track i) {
                  <div class="h-4 bg-gray-100 rounded animate-pulse"></div>
                }
              </div>
            } @else {
              <div class="grid grid-cols-2 gap-2">
                <div class="flex justify-between items-center text-xs p-2 bg-gray-50 rounded-lg">
                  <span class="text-gray-500">🧪 Blood Reports</span>
                  <span class="font-semibold text-gray-800">{{ dataSummary().medical_records }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 bg-gray-50 rounded-lg">
                  <span class="text-gray-500">📈 Biomarkers</span>
                  <span class="font-semibold text-gray-800">{{ dataSummary().biomarkers }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 bg-gray-50 rounded-lg">
                  <span class="text-gray-500">📝 Diary Entries</span>
                  <span class="font-semibold text-gray-800">{{ dataSummary().diary_entries }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 bg-gray-50 rounded-lg">
                  <span class="text-gray-500">✅ Checklist Items</span>
                  <span class="font-semibold text-gray-800">{{ dataSummary().checklist_items }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 bg-gray-50 rounded-lg">
                  <span class="text-gray-500">⌚ Wearable Entries</span>
                  <span class="font-semibold text-gray-800">{{ dataSummary().wearable_entries }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 bg-gray-50 rounded-lg">
                  <span class="text-gray-500">⚖️ Body Comp Scans</span>
                  <span class="font-semibold text-gray-800">{{ dataSummary().body_comp_scans }}</span>
                </div>
                <div class="flex justify-between items-center text-xs p-2 bg-gray-50 rounded-lg col-span-2">
                  <span class="text-gray-500">📸 Photos Captured</span>
                  <span class="font-semibold text-gray-800">{{ dataSummary().photos_captured }}</span>
                </div>
              </div>

              <div class="pt-2 border-t border-gray-100">
                <p class="text-[10px] text-gray-400">Supabase: ✅ Connected</p>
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
    { id: 'openai/gpt-5.2', name: 'GPT-5.2', provider: 'OpenAI', icon: '\uD83D\uDFE2', status: 'idle', lastTestTime: null, lastResponseMs: null },
    { id: 'google/gemini-3-pro-preview', name: 'Gemini 3 Pro', provider: 'Google', icon: '\uD83D\uDD35', status: 'idle', lastTestTime: null, lastResponseMs: null },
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

  constructor(
    private supabaseService: SupabaseService,
    private settingsService: SettingsService,
    private profileService: ProfileService,
    private notification: NotificationService,
  ) {}

  ngOnInit(): void {
    this.loadApiKeys();
    this.loadDiagnosticHistory();
    this.loadProfile();
    this.loadPreferences();
    this.loadDataSummary();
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
    this.backfilling.set(true);
    try {
      const { data, error } = await this.supabaseService.functions().invoke('backfill-biomarkers', { body: {} });
      if (error) throw error;
      const count = data?.processed ?? data?.total ?? 0;
      this.notification.show(`Backfill complete — ${count} biomarkers processed`, 'success');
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
      const { data, error } = await this.supabaseService
        .from('diagnostic_reports')
        .select('id, created_at, d2_status, d2_models_used, d2_total_cost, d2_started_at, d2_completed_at')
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
    const map: Record<string, string> = { 'anthropic/claude-opus-4.6': 'C', 'anthropic/claude-opus-4.5': 'C', 'openai/gpt-5.2': 'G', 'google/gemini-3-pro-preview': 'O' };
    return map[modelId] ?? '?';
  }
  getModelBadgeColor(modelId: string): string {
    const map: Record<string, string> = { 'anthropic/claude-opus-4.6': 'bg-purple-100 text-purple-700', 'anthropic/claude-opus-4.5': 'bg-purple-100 text-purple-700', 'openai/gpt-5.2': 'bg-green-100 text-green-700', 'google/gemini-3-pro-preview': 'bg-blue-100 text-blue-700' };
    return map[modelId] ?? 'bg-gray-100 text-gray-700';
  }
  formatCost(cost: number): string { return '$' + cost.toFixed(2); }
}
