import {
  Component, signal, OnInit,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  ResearchService,
  ResearchResult,
  ResearchHistoryItem,
  SupplementInteraction,
  QuickResearchCard,
  SearchType,
} from '../../core/services/research.service';
import { NotificationService } from '../../core/services/notification.service';

type ViewState = 'search' | 'results' | 'history' | 'interactions';

const SEARCH_TYPE_LABELS: Record<SearchType, string> = {
  general: 'General',
  supplement: 'Supplements',
  condition: 'Conditions',
  interaction: 'Interactions',
  lifestyle: 'Lifestyle',
  lab_test: 'Lab Tests',
};

const EVIDENCE_COLORS: Record<string, string> = {
  strong: 'bg-green-100 text-green-800',
  moderate: 'bg-blue-100 text-blue-800',
  emerging: 'bg-amber-100 text-amber-800',
  traditional: 'bg-purple-100 text-purple-800',
  weak: 'bg-gray-100 text-gray-600',
  conflicting: 'bg-red-100 text-red-800',
  none: 'bg-gray-100 text-gray-400',
};

const SEVERITY_COLORS: Record<string, string> = {
  critical: 'bg-red-100 text-red-800',
  warning: 'bg-amber-100 text-amber-800',
  info: 'bg-blue-100 text-blue-800',
  positive: 'bg-green-100 text-green-800',
};

const INTERACTION_TYPE_LABELS: Record<string, string> = {
  synergy: 'Synergy',
  conflict: 'Conflict',
  timing: 'Timing',
  absorption: 'Absorption',
  caution: 'Caution',
};

@Component({
  selector: 'app-research',
  standalone: true,
  imports: [FormsModule],
  template: `
    <!-- Page Header -->
    <div class="mb-6">
      <div class="bg-gradient-to-r from-primary-600 to-blue-600 rounded-2xl p-5 text-white">
        <h1 class="font-display text-2xl font-bold">Research Radar</h1>
        <p class="text-sm text-white/80 mt-1">Search medical research and get AI-powered evidence synthesis</p>
      </div>
    </div>

    <!-- Tab Navigation -->
    <div class="flex gap-2 mb-6 overflow-x-auto pb-1 -mx-1 px-1">
      <button (click)="switchTab('search')"
        [class]="viewState() === 'search' || viewState() === 'results' ? 'min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-full bg-primary-600 text-white shadow-md transition-all' : 'min-h-[44px] px-5 py-2.5 text-sm font-medium rounded-full bg-white text-gray-600 border border-gray-200 hover:border-primary-300 hover:text-primary-600 transition-all'">
        <span class="flex items-center gap-2">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
          Search
        </span>
      </button>
      <button (click)="switchTab('interactions')"
        [class]="viewState() === 'interactions' ? 'min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-full bg-primary-600 text-white shadow-md transition-all' : 'min-h-[44px] px-5 py-2.5 text-sm font-medium rounded-full bg-white text-gray-600 border border-gray-200 hover:border-primary-300 hover:text-primary-600 transition-all'">
        <span class="flex items-center gap-2">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
          Interactions
        </span>
      </button>
      <button (click)="switchTab('history')"
        [class]="viewState() === 'history' ? 'min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-full bg-primary-600 text-white shadow-md transition-all' : 'min-h-[44px] px-5 py-2.5 text-sm font-medium rounded-full bg-white text-gray-600 border border-gray-200 hover:border-primary-300 hover:text-primary-600 transition-all'">
        <span class="flex items-center gap-2">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          History
        </span>
      </button>
    </div>

    <!-- ==================== SEARCH TAB ==================== -->
    @if (viewState() === 'search' || viewState() === 'results') {
      <!-- Search Bar -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-6">
        <div class="flex flex-col sm:flex-row gap-3">
          <div class="flex-1 relative">
            <svg class="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
            <input type="text" [(ngModel)]="searchQuery" (keyup.enter)="performSearch()"
              placeholder="Search medical research... e.g., 'Vitamin D deficiency treatment India'"
              class="w-full pl-12 pr-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-gray-50" />
          </div>
          <div class="flex gap-3">
            <select [(ngModel)]="searchType" class="min-h-[44px] px-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-600 focus:outline-none focus:ring-2 focus:ring-primary-500 bg-gray-50">
              <option value="general">General</option>
              <option value="supplement">Supplements</option>
              <option value="condition">Conditions</option>
              <option value="interaction">Interactions</option>
              <option value="lifestyle">Lifestyle</option>
              <option value="lab_test">Lab Tests</option>
            </select>
            <button (click)="performSearch()" [disabled]="searching() || !searchQuery.trim()"
              class="min-h-[44px] px-6 py-3 bg-primary-600 text-white rounded-xl text-sm font-semibold hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shadow-sm">
              @if (searching()) {
                <span class="flex items-center gap-2">
                  <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Searching...
                </span>
              } @else { Search }
            </button>
          </div>
        </div>
      </div>

      <!-- Loading State -->
      @if (searching()) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center">
          <div class="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <h3 class="text-lg font-bold text-gray-800 mb-1">Researching...</h3>
          <p class="text-sm text-gray-500">Searching PubMed and synthesizing findings with AI</p>
          <p class="text-xs text-gray-400 mt-2">This usually takes 10-20 seconds</p>
        </div>
      }

      <!-- Error -->
      @else if (searchError()) {
        <div class="bg-red-50 border border-red-100 rounded-2xl p-6 mb-6">
          <div class="flex items-start gap-3">
            <svg class="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            <div>
              <h4 class="text-sm font-semibold text-red-800">Research Failed</h4>
              <p class="text-sm text-red-600 mt-1">{{ searchError() }}</p>
              <button (click)="searchError.set('')" class="text-xs text-red-500 underline mt-2">Dismiss</button>
            </div>
          </div>
        </div>
      }

      <!-- Results -->
      @if (result() && !searching()) {
        <div class="space-y-5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3 flex-wrap">
              <h2 class="text-lg font-bold text-gray-900">Results for "{{ result()!.query }}"</h2>
              <span [class]="'px-2.5 py-0.5 rounded-full text-xs font-medium ' + getEvidenceColor(result()!.synthesis.evidence_strength)">
                {{ capitalizeFirst(result()!.synthesis.evidence_strength) }} Evidence
              </span>
              @if (result()!.cached) {
                <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">Cached</span>
              }
            </div>
            <div class="flex items-center gap-2 text-xs text-gray-400">
              <span>{{ result()!.papersFound }} papers</span>
              <span>&bull;</span>
              <span>{{ result()!.elapsedSeconds }}s</span>
            </div>
          </div>

          <!-- Summary -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h3 class="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
              <div class="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center flex-shrink-0">
                <svg class="w-4 h-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
              </div>
              Research Summary
            </h3>
            <div class="text-sm text-gray-600 leading-relaxed whitespace-pre-line">{{ result()!.synthesis.summary }}</div>
          </div>

          <!-- Personalized Interpretation -->
          @if (result()!.synthesis.personalized_interpretation) {
            <div class="bg-gradient-to-r from-primary-50 to-blue-50 rounded-2xl border border-primary-100 p-5">
              <h3 class="text-sm font-bold text-primary-800 mb-3 flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                </div>
                For You
              </h3>
              <p class="text-sm text-primary-700 leading-relaxed">{{ result()!.synthesis.personalized_interpretation }}</p>
            </div>
          }

          <!-- Key Findings -->
          @if (result()!.synthesis.key_findings.length > 0) {
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h3 class="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>
                </div>
                Key Findings
              </h3>
              <div class="space-y-3">
                @for (finding of result()!.synthesis.key_findings; track $index) {
                  <div class="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                    <span [class]="'mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ' + (finding.confidence === 'high' ? 'bg-green-500' : finding.confidence === 'moderate' ? 'bg-blue-500' : 'bg-amber-500')"></span>
                    <div class="flex-1 min-w-0">
                      <p class="text-sm text-gray-700">{{ finding.finding }}</p>
                      <div class="flex items-center gap-2 mt-1.5 text-xs text-gray-400 flex-wrap">
                        <span class="px-1.5 py-0.5 bg-white rounded text-gray-500">{{ finding.study_type }}</span>
                        @if (finding.sample_size) { <span>{{ finding.sample_size }}</span> }
                        <span>PMID: {{ finding.source_pmids.join(', ') }}</span>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Dosage Insights -->
          @if (result()!.synthesis.dosage_insights.length > 0) {
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h3 class="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/></svg>
                </div>
                Dosage Insights
              </h3>
              <div class="space-y-3">
                @for (dosage of result()!.synthesis.dosage_insights; track $index) {
                  <div class="p-3 bg-green-50 rounded-lg border border-green-100">
                    <div class="flex items-center justify-between mb-1">
                      <span class="text-sm font-medium text-green-900">{{ dosage.substance }}</span>
                      <span class="text-xs text-green-600">{{ dosage.dosage_range }}</span>
                    </div>
                    <div class="grid grid-cols-2 gap-2 mt-2 text-xs text-green-700">
                      @if (dosage.optimal_form) { <div><span class="text-green-500">Form:</span> {{ dosage.optimal_form }}</div> }
                      @if (dosage.timing) { <div><span class="text-green-500">Timing:</span> {{ dosage.timing }}</div> }
                      @if (dosage.duration) { <div><span class="text-green-500">Duration:</span> {{ dosage.duration }}</div> }
                    </div>
                    @if (dosage.indian_brands.length > 0) {
                      <div class="mt-2 text-xs text-green-600">
                        <span class="text-green-500">Indian brands:</span> {{ dosage.indian_brands.join(', ') }}
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
          }

          <!-- Synergies & Conflicts -->
          @if (result()!.synthesis.synergies.length > 0 || result()!.synthesis.conflicts.length > 0) {
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              @if (result()!.synthesis.synergies.length > 0) {
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                  <h3 class="text-sm font-bold text-green-700 mb-3 flex items-center gap-2">
                    <div class="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center flex-shrink-0">
                      <svg class="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/></svg>
                    </div>
                    Synergies
                  </h3>
                  @for (syn of result()!.synthesis.synergies; track $index) {
                    <div class="p-2.5 bg-green-50 rounded-lg mb-2 last:mb-0">
                      <p class="text-xs font-medium text-green-800">{{ syn.items.join(' + ') }}</p>
                      <p class="text-xs text-green-600 mt-1">{{ syn.benefit }}</p>
                    </div>
                  }
                </div>
              }
              @if (result()!.synthesis.conflicts.length > 0) {
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                  <h3 class="text-sm font-bold text-red-700 mb-3 flex items-center gap-2">
                    <div class="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
                      <svg class="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                    </div>
                    Conflicts
                  </h3>
                  @for (conf of result()!.synthesis.conflicts; track $index) {
                    <div [class]="'p-2.5 rounded-lg mb-2 last:mb-0 ' + (conf.severity === 'high' ? 'bg-red-50' : conf.severity === 'moderate' ? 'bg-amber-50' : 'bg-gray-50')">
                      <div class="flex items-center justify-between">
                        <p class="text-xs font-medium text-gray-800">{{ conf.items.join(' + ') }}</p>
                        <span [class]="'px-1.5 py-0.5 rounded text-[10px] font-medium ' + (conf.severity === 'high' ? 'bg-red-100 text-red-700' : conf.severity === 'moderate' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600')">{{ conf.severity }}</span>
                      </div>
                      <p class="text-xs text-gray-600 mt-1">{{ conf.risk }}</p>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Indian Studies -->
          @if (result()!.synthesis.indian_studies.length > 0) {
            <div class="bg-gradient-to-r from-orange-50 to-amber-50 rounded-2xl border border-orange-100 p-5">
              <h3 class="text-sm font-bold text-orange-800 mb-3 flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-orange-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                </div>
                Indian Studies
              </h3>
              @for (study of result()!.synthesis.indian_studies; track $index) {
                <div class="p-2.5 bg-white/60 rounded-lg mb-2 last:mb-0">
                  <p class="text-xs text-orange-800">{{ study.finding }}</p>
                  <p class="text-xs text-orange-600 mt-1">{{ study.relevance }}</p>
                  <p class="text-[10px] text-orange-400 mt-1">PMID: {{ study.pmid }}</p>
                </div>
              }
            </div>
          }

          <!-- Limitations -->
          @if (result()!.synthesis.limitations.length > 0) {
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h3 class="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                </div>
                Limitations
              </h3>
              <ul class="space-y-1">
                @for (lim of result()!.synthesis.limitations; track $index) {
                  <li class="text-xs text-gray-500 flex items-start gap-2">
                    <span class="text-gray-300 mt-0.5 flex-shrink-0">&bull;</span>
                    <span>{{ lim }}</span>
                  </li>
                }
              </ul>
            </div>
          }

          <!-- Sources -->
          @if (result()!.synthesis.sources.length > 0) {
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h3 class="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
                </div>
                Sources ({{ result()!.synthesis.sources.length }})
              </h3>
              <div class="space-y-2">
                @for (src of result()!.synthesis.sources; track src.pmid) {
                  <div class="flex items-start justify-between p-2.5 bg-gray-50 rounded-lg">
                    <div class="flex-1 min-w-0">
                      <p class="text-xs font-medium text-gray-700 truncate">{{ src.title }}</p>
                      <p class="text-[10px] text-gray-400 mt-0.5">{{ src.authors }} &bull; {{ src.journal }} ({{ src.year }})</p>
                    </div>
                    <div class="flex items-center gap-2 ml-3 flex-shrink-0">
                      <span class="px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-500">{{ src.study_type }}</span>
                      <a [href]="'https://pubmed.ncbi.nlm.nih.gov/' + src.pmid" target="_blank" rel="noopener"
                        class="text-[10px] text-primary-500 hover:text-primary-700 underline">PMID:{{ src.pmid }}</a>
                    </div>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Back to search -->
          @if (viewState() === 'results') {
            <div class="text-center pt-4">
              <button (click)="backToSearch()" class="min-h-[44px] px-6 py-2.5 text-sm text-primary-600 hover:text-primary-700 font-semibold hover:bg-primary-50 rounded-xl transition-colors">
                &larr; New Search
              </button>
            </div>
          }
        </div>
      }

      <!-- Quick Research Cards -->
      @if (!result() && !searching() && !searchError() && viewState() === 'search') {
        @if (loadingCards()) {
          <div class="flex items-center justify-center py-8">
            <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-600"></div>
          </div>
        } @else if (quickCards().length > 0) {
          <div class="mb-6">
            <h3 class="text-sm font-bold text-gray-700 mb-3">Suggested Research Topics</h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              @for (card of quickCards(); track card.query) {
                <button (click)="searchFromCard(card)"
                  class="text-left bg-white rounded-2xl border border-gray-100 shadow-sm p-5 hover:border-primary-200 hover:shadow-md transition-all group min-h-[80px]">
                  <div class="flex items-center gap-2 mb-2">
                    <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-50 to-blue-50 flex items-center justify-center text-lg">{{ card.icon }}</div>
                    <span [class]="'px-2.5 py-0.5 rounded-full text-[10px] font-medium ' + getCardBadgeColor(card.source)">
                      {{ getCardSourceLabel(card.source) }}
                    </span>
                  </div>
                  <p class="text-sm font-semibold text-gray-800 group-hover:text-primary-700 transition-colors">{{ card.title }}</p>
                  <p class="text-[10px] text-gray-400 mt-1">{{ getSearchTypeLabel(card.searchType) }}</p>
                </button>
              }
            </div>
          </div>
        }

        <!-- How it works -->
        <div class="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
          <h3 class="text-sm font-bold text-gray-800 mb-4">How Research Radar Works</h3>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div class="flex gap-3">
              <div class="w-10 h-10 bg-gradient-to-br from-primary-500 to-primary-600 rounded-xl flex items-center justify-center text-sm font-bold text-white flex-shrink-0 shadow-sm">1</div>
              <div>
                <p class="text-sm font-semibold text-gray-800">PubMed Search</p>
                <p class="text-xs text-gray-500 mt-1 leading-relaxed">Searches the world's largest medical research database</p>
              </div>
            </div>
            <div class="flex gap-3">
              <div class="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center text-sm font-bold text-white flex-shrink-0 shadow-sm">2</div>
              <div>
                <p class="text-sm font-semibold text-gray-800">AI Synthesis</p>
                <p class="text-xs text-gray-500 mt-1 leading-relaxed">AI analyzes papers and extracts key evidence with confidence levels</p>
              </div>
            </div>
            <div class="flex gap-3">
              <div class="w-10 h-10 bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl flex items-center justify-center text-sm font-bold text-white flex-shrink-0 shadow-sm">3</div>
              <div>
                <p class="text-sm font-semibold text-gray-800">Personalized</p>
                <p class="text-xs text-gray-500 mt-1 leading-relaxed">Results are interpreted based on your health profile and conditions</p>
              </div>
            </div>
          </div>
        </div>
      }
    }

    <!-- ==================== INTERACTIONS TAB ==================== -->
    @if (viewState() === 'interactions') {
      <div class="space-y-4">
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div class="flex flex-col sm:flex-row gap-3">
            <div class="flex-1 relative">
              <svg class="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/></svg>
              <input type="text" [(ngModel)]="interactionFilter" (ngModelChange)="filterInteractions()"
                placeholder="Filter by supplement or medication... e.g., 'Vitamin D', 'Iron'"
                class="w-full pl-12 pr-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-gray-50" />
            </div>
            <div class="flex gap-2 flex-wrap">
              @for (type of interactionTypes; track type) {
                <button (click)="toggleInteractionType(type)"
                  [class]="selectedInteractionType() === type ? 'min-h-[44px] px-4 py-2.5 text-xs font-semibold rounded-full bg-primary-600 text-white shadow-sm transition-all' : 'min-h-[44px] px-4 py-2.5 text-xs font-medium rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 transition-all'">
                  {{ getInteractionTypeLabel(type) }}
                </button>
              }
            </div>
          </div>
        </div>

        @if (loadingInteractions()) {
          <div class="flex items-center justify-center py-8">
            <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-600"></div>
          </div>
        }

        @if (!loadingInteractions() && filteredInteractions().length > 0) {
          <div class="text-xs text-gray-400 mb-2">{{ filteredInteractions().length }} interactions</div>
          <div class="space-y-3">
            @for (interaction of filteredInteractions(); track interaction.id) {
              <div [class]="'bg-white rounded-2xl border shadow-sm p-5 ' + getSeverityBorder(interaction.severity)">
                <div class="flex items-center justify-between mb-2">
                  <div class="flex items-center gap-2">
                    <span class="text-sm font-semibold text-gray-800">{{ interaction.item_a }}</span>
                    <span class="text-xs text-gray-400">+</span>
                    <span class="text-sm font-semibold text-gray-800">{{ interaction.item_b }}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span [class]="'px-2 py-0.5 rounded-full text-[10px] font-medium ' + getSeverityColor(interaction.severity)">
                      {{ capitalizeFirst(interaction.severity) }}
                    </span>
                    <span [class]="'px-2 py-0.5 rounded-full text-[10px] font-medium ' + getInteractionTypeBadge(interaction.interaction_type)">
                      {{ getInteractionTypeLabel(interaction.interaction_type) }}
                    </span>
                  </div>
                </div>
                <p class="text-sm text-gray-600 mb-2">{{ interaction.description }}</p>
                @if (interaction.mechanism) {
                  <p class="text-xs text-gray-400 mb-2"><span class="font-medium text-gray-500">Mechanism:</span> {{ interaction.mechanism }}</p>
                }
                @if (interaction.recommendation) {
                  <div class="mt-2 p-2.5 bg-gray-50 rounded-lg">
                    <p class="text-xs text-gray-600"><span class="font-medium">Recommendation:</span> {{ interaction.recommendation }}</p>
                  </div>
                }
                <div class="flex items-center gap-2 mt-2">
                  <span class="text-[10px] text-gray-400">Evidence: {{ interaction.evidence_level }}</span>
                </div>
              </div>
            }
          </div>
        }

        @if (!loadingInteractions() && filteredInteractions().length === 0 && allInteractions().length > 0) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
            <p class="text-sm text-gray-500">No interactions found{{ interactionFilter ? ' for "' + interactionFilter + '"' : '' }}.</p>
            @if (interactionFilter || selectedInteractionType() !== 'all') {
              <button (click)="clearInteractionFilters()" class="text-xs text-primary-600 mt-2 underline">Clear filters</button>
            }
          </div>
        }
      </div>
    }

    <!-- ==================== HISTORY TAB ==================== -->
    @if (viewState() === 'history') {
      @if (loadingHistory()) {
        <div class="flex items-center justify-center py-8">
          <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-600"></div>
        </div>
      } @else if (historyItems().length === 0) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
          <p class="text-sm text-gray-500">No research history yet. Start by searching for a topic.</p>
        </div>
      } @else {
        <div class="space-y-3">
          @for (item of historyItems(); track item.id) {
            <button (click)="loadFromHistory(item.id)"
              class="w-full text-left bg-white rounded-2xl border border-gray-100 shadow-sm p-5 hover:border-primary-200 hover:shadow-md transition-all min-h-[60px]">
              <div class="flex items-center justify-between">
                <div class="flex-1 min-w-0">
                  <p class="text-sm font-medium text-gray-800 truncate">{{ item.query }}</p>
                  <div class="flex items-center gap-2 mt-1">
                    <span class="text-xs text-gray-400">{{ item.papers_found }} papers</span>
                    <span [class]="'px-1.5 py-0.5 rounded text-[10px] font-medium ' + getEvidenceColor(item.evidence_strength)">
                      {{ item.evidence_strength }}
                    </span>
                    <span class="text-xs text-gray-400">{{ getRelativeTime(item.created_at) }}</span>
                  </div>
                </div>
                <svg class="w-4 h-4 text-gray-300 flex-shrink-0 ml-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
              </div>
            </button>
          }
        </div>
      }
    }
  `,
  styles: [],
})
export class ResearchComponent implements OnInit {
  viewState = signal<ViewState>('search');
  searching = signal(false);
  searchError = signal('');
  loadingCards = signal(false);
  loadingHistory = signal(false);
  loadingInteractions = signal(false);

  searchQuery = '';
  searchType: SearchType = 'general';

  result = signal<ResearchResult | null>(null);
  quickCards = signal<QuickResearchCard[]>([]);
  historyItems = signal<ResearchHistoryItem[]>([]);

  allInteractions = signal<SupplementInteraction[]>([]);
  filteredInteractions = signal<SupplementInteraction[]>([]);
  interactionFilter = '';
  selectedInteractionType = signal<string>('all');
  interactionTypes = ['all', 'synergy', 'conflict', 'timing', 'absorption', 'caution'];

  constructor(
    private researchService: ResearchService,
    private notification: NotificationService,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.loadQuickCards();

    // Handle incoming query param (from "View full research →" links)
    const q = this.route.snapshot.queryParamMap.get('q');
    if (q) {
      this.searchQuery = q;
      this.performSearch();
    }
  }

  switchTab(tab: ViewState): void {
    this.viewState.set(tab);
    if (tab === 'history' && this.historyItems().length === 0) this.loadHistory();
    if (tab === 'interactions' && this.allInteractions().length === 0) this.loadInteractions();
    if (tab === 'search') { this.result.set(null); this.searchError.set(''); }
  }

  async performSearch(): Promise<void> {
    const query = this.searchQuery.trim();
    if (!query || query.length < 3) {
      this.notification.show('Please enter at least 3 characters', 'warning');
      return;
    }
    this.searching.set(true);
    this.searchError.set('');
    this.result.set(null);
    this.viewState.set('results');
    try {
      const result = await this.researchService.research(query, this.searchType, true);
      this.result.set(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.searchError.set(msg);
      console.error('[ResearchComponent] search error:', msg);
    } finally {
      this.searching.set(false);
    }
  }

  searchFromCard(card: QuickResearchCard): void {
    this.searchQuery = card.query;
    this.searchType = card.searchType as SearchType;
    this.performSearch();
  }

  backToSearch(): void {
    this.viewState.set('search');
    this.result.set(null);
    this.searchError.set('');
    this.searchQuery = '';
  }

  async loadQuickCards(): Promise<void> {
    this.loadingCards.set(true);
    try {
      const cards = await this.researchService.getQuickResearchCards();
      this.quickCards.set(cards);
    } catch (err) {
      console.warn('[ResearchComponent] loadQuickCards error:', err);
    } finally {
      this.loadingCards.set(false);
    }
  }

  async loadHistory(): Promise<void> {
    this.loadingHistory.set(true);
    try {
      const items = await this.researchService.getResearchHistory(30);
      this.historyItems.set(items);
    } catch (err) {
      console.warn('[ResearchComponent] loadHistory error:', err);
    } finally {
      this.loadingHistory.set(false);
    }
  }

  async loadFromHistory(id: string): Promise<void> {
    this.searching.set(true);
    this.viewState.set('results');
    this.searchError.set('');
    try {
      const result = await this.researchService.getResearchById(id);
      if (result) {
        this.result.set(result);
        this.searchQuery = result.query;
        this.searchType = result.searchType as SearchType;
      } else {
        this.searchError.set('Research result not found');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.searchError.set(msg);
    } finally {
      this.searching.set(false);
    }
  }

  async loadInteractions(): Promise<void> {
    this.loadingInteractions.set(true);
    try {
      const interactions = await this.researchService.getSupplementInteractions();
      this.allInteractions.set(interactions);
      this.filteredInteractions.set(interactions);
    } catch (err) {
      console.warn('[ResearchComponent] loadInteractions error:', err);
    } finally {
      this.loadingInteractions.set(false);
    }
  }

  filterInteractions(): void {
    let items = this.allInteractions();
    if (this.interactionFilter.trim()) {
      const lower = this.interactionFilter.toLowerCase();
      items = items.filter(i =>
        i.item_a.toLowerCase().includes(lower) ||
        i.item_b.toLowerCase().includes(lower) ||
        i.description.toLowerCase().includes(lower)
      );
    }
    if (this.selectedInteractionType() !== 'all') {
      items = items.filter(i => i.interaction_type === this.selectedInteractionType());
    }
    this.filteredInteractions.set(items);
  }

  toggleInteractionType(type: string): void {
    this.selectedInteractionType.set(type === this.selectedInteractionType() ? 'all' : type);
    this.filterInteractions();
  }

  clearInteractionFilters(): void {
    this.interactionFilter = '';
    this.selectedInteractionType.set('all');
    this.filterInteractions();
  }

  capitalizeFirst(str: string): string {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  getEvidenceColor(strength: string): string {
    return EVIDENCE_COLORS[strength] ?? EVIDENCE_COLORS['none'];
  }

  getSeverityColor(severity: string): string {
    return SEVERITY_COLORS[severity] ?? SEVERITY_COLORS['info'];
  }

  getSeverityBorder(severity: string): string {
    const m: Record<string, string> = { critical: 'border-red-200', warning: 'border-amber-200', info: 'border-blue-200', positive: 'border-green-200' };
    return m[severity] ?? 'border-gray-100';
  }

  getInteractionTypeLabel(type: string): string {
    if (type === 'all') return 'All';
    return INTERACTION_TYPE_LABELS[type] ?? type;
  }

  getInteractionTypeBadge(type: string): string {
    const m: Record<string, string> = { synergy: 'bg-green-100 text-green-700', conflict: 'bg-red-100 text-red-700', timing: 'bg-blue-100 text-blue-700', absorption: 'bg-purple-100 text-purple-700', caution: 'bg-amber-100 text-amber-700' };
    return m[type] ?? 'bg-gray-100 text-gray-600';
  }

  getSearchTypeLabel(type: string): string {
    return SEARCH_TYPE_LABELS[type as SearchType] ?? type;
  }

  getCardBadgeColor(source: string): string {
    const m: Record<string, string> = { diagnosis: 'bg-blue-100 text-blue-700', treatment: 'bg-green-100 text-green-700', medication: 'bg-purple-100 text-purple-700', general: 'bg-gray-100 text-gray-600' };
    return m[source] ?? 'bg-gray-100 text-gray-600';
  }

  getCardSourceLabel(source: string): string {
    const m: Record<string, string> = { diagnosis: 'From Diagnosis', treatment: 'From Treatment', medication: 'Your Medication', general: 'Suggested' };
    return m[source] ?? source;
  }

  getRelativeTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
}
