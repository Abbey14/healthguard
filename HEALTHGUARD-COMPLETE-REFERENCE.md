# HEALTHGUARD — Complete Application Reference

> **Version:** 0.3.0
> **Generated:** 2026-02-19
> **Purpose:** Comprehensive developer reference — sufficient to understand, maintain, or rebuild the entire application.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Project Structure](#3-project-structure)
4. [Database Schema](#4-database-schema)
5. [Authentication & Authorization](#5-authentication--authorization)
6. [Feature Modules](#6-feature-modules)
7. [AI System Architecture](#7-ai-system-architecture)
8. [Data Flows & Cross-System Connections](#8-data-flows--cross-system-connections)
9. [UI/UX Design System](#9-uiux-design-system)
10. [Environment & Configuration](#10-environment--configuration)
11. [Security](#11-security)
12. [Known Issues & Limitations](#12-known-issues--limitations)
13. [Migration History](#13-migration-history)
14. [Codebase Statistics](#14-codebase-statistics)
15. [Edge Function API Payloads](#15-edge-function-api-payloads)
16. [Entity Relationship Diagram](#16-entity-relationship-diagram)
17. [Status Engine & Classification Rules](#17-status-engine--classification-rules)

---

## 1. Project Overview

### 1.1 What is HealthGuard?

HealthGuard is an **AI-powered personal health intelligence platform** built for the Indian market. It enables users to:

- Upload and process medical lab reports (PDFs/images) with AI-powered data extraction
- Receive multi-specialist AI diagnosis with consensus-based findings
- Track medications, supplements, and treatment plans with negotiation workflows
- Monitor biomarkers longitudinally across multiple lab reports
- Chat with an AI doctor that has full patient context
- Track lifestyle habits via a diary system with AI pattern recognition
- Monitor body composition, wearable data, and Samsung Health imports
- Screen for preventive tests based on age, sex, and medical history
- Track women's health (menstrual cycles, perimenopause)
- Monitor continuous glucose (CGM) data
- Manage family health profiles under one account

### 1.2 Key Design Principles

- **India-first**: All costs in INR, Indian brand medications, Indian lab reference ranges
- **Preventive health focus**: Not a diagnostic tool — focuses on screening, trends, and early detection
- **Multi-profile support**: One auth account can manage multiple health profiles (self, family)
- **AI-augmented, not AI-replaced**: AI provides analysis; users make decisions
- **Privacy-first**: Row-level security on every table, no data sharing between users
- **Offline-resilient**: Supabase client handles connectivity gracefully

### 1.3 Application Version History

| Version | Milestone |
|---------|-----------|
| 0.1.0 | Initial commit: 14 core modules |
| 0.2.0 | Multi-profile, Samsung Health, CGM, gamification |
| 0.3.0 | Women's health, routine system, AI insights, health scores |

---

## 2. Technology Stack

### 2.1 Frontend

| Technology | Version | Purpose |
|-----------|---------|---------|
| Angular | 19.2.0 | SPA framework (standalone components, signals) |
| TypeScript | 5.7.2 | Type safety |
| Tailwind CSS | 4.1.18 | Utility-first styling (v4 with `@theme` directive) |
| RxJS | 7.8.0 | Reactive streams (minimal use — mostly signals) |
| Chart.js | 4.5.1 | Data visualization (biomarker charts, trends) |
| Marked | 17.0.1 | Markdown rendering (AI chat responses) |
| PapaParse | 5.5.3 | CSV parsing (Samsung Health imports) |
| PDFMake | 0.3.3 | PDF generation (health reports) |
| JSZip | 3.10.1 | ZIP file handling (Samsung Health export) |
| Zone.js | 0.15.0 | Angular change detection |

**No Angular Material** — the entire UI is custom-built with Tailwind CSS.

### 2.2 Backend

| Technology | Purpose |
|-----------|---------|
| Supabase (PostgreSQL) | Database, Auth, Storage, Edge Functions, RLS |
| Supabase Auth | Email/password + Google OAuth (PKCE flow) |
| Supabase Edge Functions | Deno-based serverless functions (47 functions) |
| Supabase Storage | Medical record PDFs, chat attachments, health images |
| OpenRouter | AI gateway — routes to multiple LLM providers |

### 2.3 AI Models (via OpenRouter)

| Model Alias | Model ID | Use Case | Cost (per M tokens) |
|------------|----------|----------|---------------------|
| VISION_MODEL | google/gemini-3-flash-preview | Image/vision tasks (OCR, photo classification) | $0.50 in / $3.00 out |
| TEXT_MODEL | anthropic/claude-sonnet-4.6 | Text tasks (diary extraction, consensus) | $3.00 in / $15.00 out |
| DOCUMENT_MODEL | google/gemini-3-pro-preview | PDF extraction, medical reports | $2.00 in / $12.00 out |
| REASONING_MODEL | anthropic/claude-opus-4.6 | Complex medical reasoning (diagnosis, specialists) | $5.00 in / $25.00 out |
| FAST_MODEL | google/gemini-3-flash-preview | High-volume tasks (checklists, patterns) | $0.50 in / $3.00 out |

### 2.4 Deployment

| Component | Platform | Config |
|-----------|----------|--------|
| Frontend | Firebase Hosting | Project: `india-import-manager`, SPA rewrite to index.html |
| Backend | Supabase Cloud | Project ref: `uzyxzlntgsgcwsxpxbru` |
| Edge Functions | Supabase Edge Runtime | Deno, deployed via `supabase functions deploy` |

### 2.5 Build Configuration

- **Output path**: `dist/healthguard/browser`
- **Bundle budgets**: 500kB warning, 1MB error (initial), 4kB/8kB (component styles)
- **Environment file replacement**: `environment.ts` → `environment.prod.ts` in production
- **CSS processing**: PostCSS 8.5.6 + @tailwindcss/postcss 4.1.18
- **Font stack**: `'DM Sans', 'Inter', system-ui, -apple-system, sans-serif`

---

## 3. Project Structure

### 3.1 Root Directory

```
healthguard/
├── angular.json                 # Angular CLI configuration
├── package.json                 # Dependencies (Angular 19, Tailwind 4, Chart.js, etc.)
├── firebase.json                # Firebase Hosting config (SPA rewrite)
├── .firebaserc                  # Firebase project: india-import-manager
├── tsconfig.json                # TypeScript config
├── tsconfig.app.json            # App-specific TS config
├── tsconfig.spec.json           # Test TS config
├── src/                         # Frontend source
│   ├── main.ts                  # Bootstrap entry
│   ├── index.html               # SPA shell
│   ├── styles.css               # Global styles (Tailwind @theme + design tokens)
│   └── app/                     # Angular application
└── supabase/                    # Backend
    ├── functions/               # 47 Edge Functions + _shared utilities
    └── migrations/              # 57 SQL migration files
```

### 3.2 Frontend Application Structure

```
src/app/
├── app.routes.ts                # Root route configuration (lazy-loaded feature modules)
├── app.component.ts             # Root component
├── app.config.ts                # App providers configuration
├── environments/
│   ├── environment.ts           # Dev environment (Supabase URL + anon key)
│   └── environment.prod.ts      # Prod environment (same Supabase instance)
├── core/
│   ├── guards/
│   │   └── auth.guard.ts        # Auth + profile initialization + feature module gating
│   ├── models/                  # 24 TypeScript model/interface files
│   │   ├── allergy.model.ts
│   │   ├── body-composition.model.ts
│   │   ├── chat.model.ts
│   │   ├── checklist.model.ts
│   │   ├── cycle-tracking.model.ts
│   │   ├── diagnostic.model.ts
│   │   ├── diary-categories.model.ts
│   │   ├── family-history.model.ts
│   │   ├── health-event.model.ts
│   │   ├── health-profile.model.ts
│   │   ├── lifestyle.model.ts
│   │   ├── longitudinal.model.ts
│   │   ├── medical-condition.model.ts
│   │   ├── medical-record.model.ts
│   │   ├── medication.model.ts
│   │   ├── medication-adherence.model.ts
│   │   ├── medication-tip.model.ts
│   │   ├── medicine.model.ts
│   │   ├── screening.model.ts
│   │   ├── surgical-history.model.ts
│   │   ├── treatment.model.ts
│   │   ├── user-profile.model.ts
│   │   ├── wearable.model.ts
│   │   └── womens-health.model.ts
│   ├── services/                # 48 Angular services
│   │   ├── supabase.service.ts          # Core Supabase client wrapper
│   │   ├── health-profile.service.ts    # Multi-profile management
│   │   ├── feature-modules.service.ts   # Feature toggle system
│   │   ├── screen.service.ts            # Responsive breakpoint detection
│   │   ├── dashboard.service.ts         # Dashboard data aggregation
│   │   ├── records.service.ts           # Medical records CRUD + upload
│   │   ├── diagnostic.service.ts        # Diagnosis pipeline orchestration
│   │   ├── treatment.service.ts         # Treatment plan management
│   │   ├── chat.service.ts              # AI doctor chat with full context
│   │   ├── medications.service.ts       # Medication tracker
│   │   ├── screening.service.ts         # Screening test management
│   │   ├── screening-engine.service.ts  # Rule-based screening recommendations
│   │   ├── screening-data.service.ts    # Screening test catalog data
│   │   ├── longitudinal.service.ts      # Biomarker trend analysis
│   │   ├── body-composition.service.ts  # Body comp tracking
│   │   ├── wearable.service.ts          # Wearable data management
│   │   ├── diary.service.ts             # Lifestyle diary
│   │   ├── diary-categories.service.ts  # Diary category configuration
│   │   ├── checklist.service.ts         # Daily health checklist
│   │   ├── health-events.service.ts     # Health event logging
│   │   ├── profile.service.ts           # User profile wizard
│   │   ├── chat-navigation.service.ts   # Chat context navigation
│   │   ├── pdf-generator.service.ts     # PDF report generation
│   │   ├── report-export.service.ts     # Multi-format export
│   │   ├── csv-export.service.ts        # CSV export utility
│   │   ├── settings.service.ts          # User settings & API keys
│   │   ├── health-camera.service.ts     # Camera capture for health images
│   │   ├── camera.service.ts            # Base camera service
│   │   ├── audio.service.ts             # Voice recording
│   │   ├── research.service.ts          # PubMed research integration
│   │   ├── gamification.service.ts      # Achievements & health scores
│   │   ├── health-score.service.ts      # 5-pillar health score computation
│   │   ├── ai-health-insights.service.ts # AI-generated health insights
│   │   ├── lifestyle-insights.service.ts # Lifestyle pattern analysis
│   │   ├── in-app-notification.service.ts # Notification system
│   │   ├── notification.service.ts      # Browser notifications
│   │   ├── quick-tap.service.ts         # Quick-tap patterns for diary
│   │   ├── medication-adherence.service.ts # Med adherence tracking
│   │   ├── medication-review.service.ts # AI medication review
│   │   ├── medicines-database.service.ts # Medicine database search
│   │   ├── status-engine.service.ts     # Biomarker status classification
│   │   ├── cgm.service.ts              # CGM data management
│   │   ├── cycle-tracking.service.ts    # Menstrual cycle tracking
│   │   ├── samsung-health-data.service.ts # Samsung Health data
│   │   ├── samsung-health-import.service.ts # Samsung Health ZIP import
│   │   ├── routine.service.ts           # Daily routine management
│   │   ├── routine-auto-log.service.ts  # Auto-log routine items
│   │   └── ai-config.service.ts         # AI model configuration
│   ├── constants/
│   │   └── screening-tests.ts           # Screening test definitions
│   ├── data/                            # Static data files
│   └── utils/                           # Utility functions
│       └── date.utils.ts                # Date formatting utilities
├── features/                    # 30 lazy-loaded feature modules
│   ├── achievements/            # Gamification & achievements
│   ├── auth/                    # Login, signup, OAuth callback
│   ├── biomarker-master/        # Master biomarker data view
│   ├── body-composition/        # Body composition tracking
│   ├── chat/                    # AI doctor chat interface
│   ├── checklist/               # Daily health checklist
│   ├── dashboard/               # Main dashboard (health pillars, scores)
│   ├── diagnosis/               # AI diagnosis viewer
│   ├── diary/                   # Lifestyle diary
│   ├── export/                  # Report export (PDF, CSV)
│   ├── glucose/                 # CGM / glucose monitoring
│   ├── insights/                # AI lifestyle insights
│   ├── longitudinal/            # Biomarker trend analysis
│   ├── medications/             # Medication management
│   ├── medicine-database/       # Medicine search & lookup
│   ├── onboarding/              # New user onboarding flow
│   ├── profile/                 # Health profile wizard (6 steps)
│   ├── profiles/                # Family profile management
│   ├── records/                 # Medical record upload & viewing
│   ├── research/                # PubMed research radar
│   ├── results/                 # (Redirect to records)
│   ├── routine/                 # Daily routine tracking
│   ├── samsung-dashboard/       # Samsung Health dashboard
│   ├── samsung-import/          # Samsung Health ZIP import
│   ├── screening/               # Preventive screening tests
│   ├── settings/                # App settings & AI config
│   ├── timeline/                # Health event timeline
│   ├── treatment/               # Treatment plan viewer & negotiation
│   ├── wearable-data/           # Wearable data dashboard
│   └── womens-health/           # Women's health & cycle tracking
└── shared/
    └── components/
        ├── layout/
        │   ├── layout.component.ts      # Main layout shell
        │   ├── header.component.ts      # Top bar (greeting, notifications, avatar)
        │   ├── sidebar.component.ts     # Desktop sidebar navigation (5 groups)
        │   └── bottom-nav.component.ts  # Mobile bottom navigation
        ├── diary-fab/
        │   └── diary-fab.component.ts   # Floating diary action button
        ├── health-camera/
        │   └── health-camera.component.ts # Camera capture overlay
        ├── mini-chart/                  # Mini chart components
        ├── searchable-select/           # Searchable dropdown component
        ├── sparkline/
        │   └── sparkline.component.ts   # Inline sparkline chart
        └── ui/
            └── toast.component.ts       # Toast notification component
```

### 3.3 Backend Structure

```
supabase/
├── functions/
│   ├── _shared/                         # Shared utilities (13 files)
│   │   ├── openrouter.ts                # OpenRouter API client (retry, timeout, cost tracking)
│   │   ├── ai-router.ts                 # AI model routing utilities
│   │   ├── model-config.ts              # Model IDs, costs, selection helpers
│   │   ├── voting-engine.ts             # Multi-model voting system
│   │   ├── consensus-builder.ts         # Consensus building from multiple model responses
│   │   ├── prompt-builder.ts            # Patient context → prompt construction
│   │   ├── specialist-prompts.ts        # Specialist system prompts (8 types)
│   │   ├── specialist-types.ts          # TypeScript types for specialist outputs
│   │   ├── build-patient-context.ts     # 10+ context builder functions
│   │   ├── biomarker-units.ts           # Biomarker unit normalization
│   │   └── json-parser.ts              # Robust JSON extraction from AI responses
│   ├── ai-doctor-chat/                  # AI chat endpoint
│   ├── ai-health-summary/              # Health summary generation
│   ├── analyze-glucose/                 # CGM data analysis
│   ├── analyze-routine/                 # Routine analysis
│   ├── analyze-trends/                  # Biomarker trend analysis
│   ├── audit-test-statuses/             # Audit biomarker status flags
│   ├── backfill-biomarkers/             # Backfill missing biomarker data
│   ├── build-custom-meal/               # Custom meal builder
│   ├── check-drug-interactions/         # Drug interaction checker
│   ├── classify-health-image/           # Health image classification
│   ├── debug-missing-tests/             # Debug missing test mappings
│   ├── diagnostic-triage/               # D1: Initial diagnostic triage
│   ├── enrich-medicine/                 # Medicine data enrichment
│   ├── extract-body-composition/        # Body comp data extraction
│   ├── extract-cgm-pdf/                 # CGM PDF data extraction
│   ├── extract-diary-entry/             # Natural language diary parsing
│   ├── extract-health-data/             # General health data extraction
│   ├── generate-checklist/              # AI checklist generation
│   ├── generate-health-insights/        # AI health insights
│   ├── generate-lifestyle-insights/     # Lifestyle pattern insights
│   ├── generate-routine-blueprint/      # AI routine generation
│   ├── generate-treatment-alternative/  # Treatment alternative generation
│   ├── identify-medicine/               # Medicine identification from photo
│   ├── interpret-routine-item/          # Routine item interpretation
│   ├── learn-diary-patterns/            # Diary pattern learning
│   ├── process-medical-record/          # Medical record OCR + extraction
│   ├── recognize-food-photo/            # Food photo recognition
│   ├── resolve-unknown-statuses/        # Resolve unknown biomarker statuses
│   ├── run-cmo-synthesis/               # D2: CMO synthesis (final diagnosis)
│   ├── run-full-diagnosis/              # D2: Full diagnosis orchestrator
│   ├── run-medication-review/           # AI medication review
│   ├── run-pharmacologist/              # D2: Pharmacologist review
│   ├── run-specialist-batch/            # D2: Specialist batch runner
│   ├── run-sql-fix/                     # SQL fix execution
│   ├── run-tier-assessment/             # Treatment tier assessment
│   ├── run-treatment-pharmacologist/    # Treatment pharmacologist review
│   ├── run-treatment-specialist/        # Treatment specialist analysis
│   ├── run-treatment-synthesis/         # Treatment plan synthesis
│   ├── search-pubmed/                   # PubMed search
│   ├── speech-to-text/                  # Voice transcription
│   ├── synthesize-research/             # Research synthesis
│   ├── test-api-key/                    # API key validation
│   ├── test-models/                     # Model testing utility
│   ├── text-to-speech/                  # Text to speech
│   ├── transcribe-voice/               # Voice transcription
│   └── validate-test-results/           # Test result validation
└── migrations/                          # 57 SQL migrations (001-041 + timestamped)
```

### 3.4 Route Configuration

All feature modules are lazy-loaded via `loadChildren` in `app.routes.ts`:

| Route | Feature Module | Auth Required | Notes |
|-------|---------------|---------------|-------|
| `/auth` | AuthModule | No | Login/signup/OAuth |
| `/onboarding` | OnboardingModule | Yes | New user flow |
| `/dashboard` | DashboardModule | Yes | Default redirect |
| `/chat` | ChatModule | Yes | AI doctor chat |
| `/profile` | ProfileModule | Yes | Health profile wizard |
| `/timeline` | TimelineModule | Yes | Health event timeline |
| `/records` | RecordsModule | Yes | Medical records |
| `/medications` | MedicationsModule | Yes | Med tracker |
| `/body-composition` | BodyCompositionModule | Yes | Body comp |
| `/wearable-data` | WearableDataModule | Yes | Wearable data |
| `/diary` | DiaryModule | Yes | Lifestyle diary |
| `/checklist` | ChecklistModule | Yes | Daily checklist |
| `/longitudinal` | LongitudinalModule | Yes | Biomarker trends |
| `/insights` | InsightsModule | Yes | AI lifestyle insights |
| `/achievements` | AchievementsModule | Yes | Gamification |
| `/screening` | ScreeningModule | Yes | Screening tests |
| `/my-health-data` | BiomarkerMasterModule | Yes | Master biomarker view |
| `/diagnosis` | DiagnosisModule | Yes | AI diagnosis |
| `/treatment` | TreatmentModule | Yes | Treatment plans |
| `/research` | ResearchModule | Yes | PubMed radar |
| `/medicine-database` | MedicineDatabaseModule | Yes | Medicine search |
| `/export` | ExportModule | Yes | Report export |
| `/profiles` | ProfilesModule | Yes | Family profiles |
| `/samsung-health` | SamsungDashboardModule | Yes | Samsung Health |
| `/samsung-import` | SamsungImportModule | Yes | Samsung import |
| `/glucose` | GlucoseModule | Yes | CGM monitoring |
| `/womens-health` | WomensHealthModule | Yes | Women's health |
| `/my-routine` | RoutineModule | Yes | Daily routine |
| `/settings` | SettingsModule | Yes | App settings |
| `/results` | — | — | Redirects to `/records` |

---

## 4. Database Schema

### 4.1 Overview

The database consists of **57 migration files** creating approximately **60+ tables** across these domains:

- **User & Profile**: user_profiles, health_profiles, lifestyle, womens_health
- **Medical Records**: medical_records, medical_record_results
- **Screening**: screening_plans, test_catalog
- **Chat**: conversations, messages
- **Medications**: medications, medications_tracker, medicines, medication_tips
- **Diagnostics**: diagnostic_reports, diagnostic_knowledge_base, voting_audit_log
- **Treatment**: treatment_plans, treatment_item_status
- **Body Composition**: body_composition_entries
- **Research**: research_bookmarks
- **Diary**: diary_entries
- **Checklist**: daily_checklists, checklist_items
- **Longitudinal**: (computed from medical_record_results)
- **Health Events**: health_events
- **Settings**: user_settings
- **Multi-Profile**: health_profiles
- **Biomarker Units**: biomarker_unit_preferences
- **Medication Adherence**: medication_adherence_logs
- **Medication Reviews**: medication_reviews
- **Onboarding**: onboarding_progress
- **Notifications**: in_app_notifications
- **Lifestyle Patterns**: lifestyle_patterns
- **Gamification**: achievements, user_achievements, daily_health_scores
- **Quick Tap**: quick_tap_patterns
- **AI Configuration**: ai_configurations
- **Samsung Health**: samsung_health_exercises, samsung_health_sleep, samsung_health_heart_rate, samsung_health_steps, samsung_health_body_composition
- **Health Scores**: health_scores
- **Health Insights**: health_insights
- **Women's Health Cycle**: menstrual_cycles, cycle_daily_log, perimenopause_tracking
- **CGM**: cgm_daily_summary, cgm_food_scores, cgm_readings
- **Storage Buckets**: medical-records, chat-attachments, health-images

### 4.2 Core Tables

#### user_profiles
```sql
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  date_of_birth DATE,
  sex TEXT CHECK (sex IN ('male', 'female', 'other')),
  blood_type TEXT CHECK (blood_type IN ('A+','A-','B+','B-','AB+','AB-','O+','O-','unknown')),
  height_cm NUMERIC(5,1),
  weight_kg NUMERIC(5,1),
  waist_cm NUMERIC(5,1),
  bmi NUMERIC(4,1),
  wizard_current_step INTEGER DEFAULT 1,
  wizard_completed BOOLEAN DEFAULT FALSE,
  -- Added by migration 029 (multi-profile):
  profile_id UUID REFERENCES health_profiles(id),
  -- Added by migration 20260215190000:
  cycle_tracking_enabled BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);
-- RLS: Users can CRUD own profile via auth.uid() = user_id
```

#### health_profiles (Multi-Profile System)
```sql
CREATE TABLE health_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL, -- 'self', 'spouse', 'child', 'parent', etc.
  date_of_birth DATE,
  sex TEXT,
  avatar_emoji TEXT DEFAULT '👤',
  color TEXT DEFAULT '#16a34a',
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- All user-facing tables have profile_id FK to this table
```

#### medical_records
```sql
CREATE TABLE medical_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  report_date DATE,
  lab_name TEXT,
  situation_tag TEXT CHECK (situation_tag IN (
    'routine_checkup','specific_illness','pre_surgery','post_surgery',
    'pregnancy_related','follow_up','emergency_hospitalization','other'
  )),
  situation_detail TEXT,
  user_notes TEXT,
  processing_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending','processing','completed','failed')),
  report_type TEXT,
  raw_extraction JSONB,
  error_message TEXT,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### medical_record_results
```sql
CREATE TABLE medical_record_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  test_name_original TEXT NOT NULL,
  test_name_standardized TEXT,
  test_name_extracted TEXT,
  value NUMERIC,
  value_text TEXT,
  unit TEXT,
  reference_range_low NUMERIC,
  reference_range_high NUMERIC,
  reference_range_text TEXT,
  status_flag TEXT CHECK (status_flag IN (
    'normal','low','high','critical_low','critical_high','unknown'
  )),
  test_category TEXT,
  situation_tag TEXT,
  situation_detail TEXT,
  is_situation_related BOOLEAN,
  report_date DATE,
  user_verified BOOLEAN DEFAULT FALSE,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### diagnostic_reports
```sql
CREATE TABLE diagnostic_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing','completed','failed')),
  error_message TEXT,
  -- D1 Triage output
  urgency_level TEXT DEFAULT 'routine'
    CHECK (urgency_level IN ('routine','soon','urgent','emergency')),
  findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT,
  recommended_tests TEXT[] DEFAULT '{}',
  recommended_actions TEXT[] DEFAULT '{}',
  -- D2 Specialist Agent fields (added by migration 017)
  d2_status TEXT DEFAULT 'pending',
  d2_specialist_findings JSONB DEFAULT '[]'::jsonb,
  d2_pharmacologist_review JSONB,
  d2_cmo_synthesis JSONB,
  d2_models_used TEXT[] DEFAULT '{}',
  d2_total_cost NUMERIC DEFAULT 0,
  d2_progress JSONB DEFAULT '{}'::jsonb,
  d2_started_at TIMESTAMPTZ,
  d2_completed_at TIMESTAMPTZ,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Unique: one diagnostic report per medical record
```

#### treatment_plans
```sql
CREATE TABLE treatment_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  diagnostic_report_id UUID REFERENCES diagnostic_reports(id),
  status TEXT NOT NULL DEFAULT 'processing',
  tier_assessments JSONB DEFAULT '[]'::jsonb,
  specialist_recommendations JSONB DEFAULT '[]'::jsonb,
  pharmacologist_review JSONB,
  final_plan JSONB,
  total_cost NUMERIC DEFAULT 0,
  models_used TEXT[] DEFAULT '{}',
  progress JSONB DEFAULT '{}'::jsonb,
  -- Review tracking (migration 020)
  review_status TEXT DEFAULT 'pending',
  finalized_plan JSONB DEFAULT NULL,
  reviewed_at TIMESTAMPTZ DEFAULT NULL,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### treatment_item_status
```sql
CREATE TABLE treatment_item_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  treatment_plan_id UUID NOT NULL REFERENCES treatment_plans(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('lifestyle','supplement','medication')),
  item_key TEXT NOT NULL,
  finding_name TEXT NOT NULL,
  original_recommendation JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','declined','alternative_selected','escalated')),
  selected_alternative JSONB,
  decline_reason TEXT,
  escalated_to_tier INTEGER,
  escalation_item JSONB,
  escalation_status TEXT CHECK (escalation_status IN ('pending','accepted','declined')),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### medications_tracker
```sql
CREATE TABLE medications_tracker (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  medicine_id UUID REFERENCES medicines(id),
  medicine_name TEXT NOT NULL,
  dosage TEXT,
  frequency TEXT,
  timing TEXT,
  purpose TEXT,
  prescribing_doctor TEXT,
  start_date DATE,
  end_date DATE,
  is_active BOOLEAN DEFAULT TRUE,
  status TEXT DEFAULT 'current',
  category TEXT DEFAULT 'medication',
  notes TEXT,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### medicines (Self-Growing Database)
```sql
CREATE TABLE medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_name TEXT NOT NULL,
  generic_name TEXT,
  salt_composition TEXT,
  drug_class TEXT,
  manufacturer TEXT,
  form TEXT,
  strength TEXT,
  pack_size TEXT,
  price_inr NUMERIC,
  prescription_required BOOLEAN DEFAULT TRUE,
  uses TEXT,
  side_effects TEXT,
  interactions TEXT,
  contraindications TEXT,
  source TEXT DEFAULT 'user_contributed',
  enriched BOOLEAN DEFAULT FALSE,
  enrichment_data JSONB,
  verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- Unique on LOWER(brand_name)
```

#### conversations & messages (Chat)
```sql
CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT DEFAULT 'New Chat',
  specialist_type TEXT DEFAULT 'general',
  medical_record_id UUID REFERENCES medical_records(id),
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  attachments JSONB DEFAULT '[]'::jsonb,
  voice_url TEXT,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### screening_plans
```sql
CREATE TABLE screening_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  test_id TEXT NOT NULL,
  test_name TEXT NOT NULL,
  category TEXT,
  tier INTEGER DEFAULT 3,
  frequency_months INTEGER,
  recommended_age_start INTEGER,
  status TEXT DEFAULT 'pending'
    CHECK (status IN ('pending','scheduled','completed','overdue','not_applicable')),
  last_completed_date DATE,
  next_due_date DATE,
  notes TEXT,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### health_events
```sql
CREATE TABLE health_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_date DATE NOT NULL,
  description TEXT,
  severity TEXT CHECK (severity IN ('mild','moderate','severe','critical')),
  notes TEXT,
  related_record_id UUID REFERENCES medical_records(id),
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### body_composition_entries
```sql
CREATE TABLE body_composition_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  measurement_date DATE NOT NULL,
  source TEXT DEFAULT 'manual',
  weight_kg NUMERIC(5,1),
  body_fat_pct NUMERIC(4,1),
  muscle_mass_kg NUMERIC(5,1),
  visceral_fat_level NUMERIC(4,1),
  bone_mass_kg NUMERIC(4,1),
  body_water_pct NUMERIC(4,1),
  bmr_kcal INTEGER,
  metabolic_age INTEGER,
  bmi NUMERIC(4,1),
  waist_cm NUMERIC(5,1),
  hip_cm NUMERIC(5,1),
  notes TEXT,
  raw_data JSONB,
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### diary_entries
```sql
CREATE TABLE diary_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT,
  title TEXT,
  content TEXT,
  metrics JSONB DEFAULT '{}'::jsonb,
  mood TEXT,
  energy_level INTEGER,
  ai_extracted BOOLEAN DEFAULT FALSE,
  raw_input TEXT,
  tags TEXT[] DEFAULT '{}',
  profile_id UUID REFERENCES health_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### health_scores
```sql
CREATE TABLE health_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES health_profiles(id),
  score_date DATE NOT NULL,
  overall_score NUMERIC(4,1),
  cardiovascular_score NUMERIC(4,1),
  recovery_sleep_score NUMERIC(4,1),
  physical_fitness_score NUMERIC(4,1),
  stress_mental_score NUMERIC(4,1),
  body_metabolic_score NUMERIC(4,1),
  components JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### Women's Health / Cycle Tracking
```sql
CREATE TABLE menstrual_cycles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES health_profiles(id),
  period_start DATE NOT NULL,
  period_length INTEGER,
  cycle_length INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE cycle_daily_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES health_profiles(id),
  date DATE NOT NULL,
  flow_intensity TEXT,
  mood TEXT,
  energy_level INTEGER,
  symptoms TEXT[] DEFAULT '{}',
  hot_flashes BOOLEAN DEFAULT FALSE,
  night_sweats BOOLEAN DEFAULT FALSE,
  brain_fog BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE perimenopause_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES health_profiles(id),
  estimated_stage TEXT,
  cycle_regularity TEXT,
  symptom_severity JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### Samsung Health Tables
```sql
-- samsung_health_exercises, samsung_health_sleep,
-- samsung_health_heart_rate, samsung_health_steps,
-- samsung_health_body_composition
-- All follow the pattern:
CREATE TABLE samsung_health_<type> (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES health_profiles(id),
  -- Type-specific columns (date, duration, values, etc.)
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### Gamification
```sql
CREATE TABLE achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  category TEXT,
  points INTEGER DEFAULT 10,
  criteria JSONB DEFAULT '{}'::jsonb
);

CREATE TABLE user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id UUID REFERENCES achievements(id),
  profile_id UUID REFERENCES health_profiles(id),
  earned_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 4.3 Storage Buckets

| Bucket | Public | Size Limit | Allowed MIME Types |
|--------|--------|------------|-------------------|
| `medical-records` | No | 10MB | PDF, JPEG, PNG |
| `chat-attachments` | No | 10MB | PDF, JPEG, PNG, WEBP |
| `health-images` | No | 10MB | JPEG, PNG, WEBP |

### 4.4 Row-Level Security Pattern

Every table with user data has RLS enabled with policies following this pattern:
```sql
ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own data" ON <table_name>
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own data" ON <table_name>
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own data" ON <table_name>
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own data" ON <table_name>
  FOR DELETE USING (auth.uid() = user_id);
```

Edge functions use `SUPABASE_SERVICE_ROLE_KEY` to bypass RLS for server-side operations.

---

## 5. Authentication & Authorization

### 5.1 Auth Methods

1. **Email/Password**: Standard Supabase auth with email confirmation
2. **Google OAuth**: PKCE flow with `google` provider, redirect to `/auth/callback`
3. **Password Reset**: Email-based reset link

### 5.2 Auth Flow

```
User → /auth (AuthComponent)
  ├── Google OAuth → Supabase redirects to Google → callback → /auth/callback
  ├── Email Sign Up → Confirmation email → Verify → Auto-login
  └── Email Sign In → Session created → Redirect to /dashboard
```

### 5.3 SupabaseService Configuration

```typescript
createClient(environment.supabaseUrl, environment.supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    storageKey: 'sb-healthguard-auth-token',
    lockAcquireTimeout: 10000,
  }
});
```

### 5.4 Auth Guard

The `authGuard` (CanActivateFn) runs on every protected route:

1. Checks for valid session via `supabase.getSession()`
2. If no session → redirect to `/auth`
3. If session exists:
   - Initializes `HealthProfileService` (loads profiles, sets active profile)
   - Initializes `FeatureModulesService` (loads feature toggle states)
   - Checks if current route's feature module is enabled
   - If module disabled → redirect to `/dashboard`

### 5.5 Multi-Profile System

One `auth.users` account can manage multiple `health_profiles`:

```
auth.users (Supabase managed)
  └── health_profiles (1:N)
       ├── Profile "Self" (is_default: true)
       ├── Profile "Mother"
       └── Profile "Father"
```

All user-facing tables have a `profile_id` column. The active profile ID is stored in `localStorage('activeProfileId')` and managed by `HealthProfileService`.

### 5.6 Feature Module Gating

`FeatureModulesService` loads per-profile feature toggles from `user_settings`:

```typescript
const ROUTE_TO_MODULE: Record<string, string> = {
  '/samsung-health': 'samsung_health',
  '/samsung-import': 'samsung_health',
  '/glucose': 'cgm',
  '/womens-health': 'womens_health',
  '/my-routine': 'routine',
  // ... more mappings
};
```

If a module is disabled, the auth guard blocks navigation and the sidebar hides the nav item.

---

## 6. Feature Modules

### 6.1 Dashboard (`/dashboard`)

**File**: `src/app/features/dashboard/dashboard.component.ts` (~1600 lines)

The main landing page aggregating data from 15+ services:

- **Health Pillar Scores**: 5 pillars (Cardiovascular, Recovery & Sleep, Physical Fitness, Stress & Mental, Body & Metabolic) with overall score ring
- **Quick Actions**: Upload record, Open diary, View medications, Run diagnosis
- **Health Score Sparkline**: 7-day trend
- **AI Health Insights**: Generated summaries with actionable recommendations
- **Active Medications**: Current medications with adherence indicators
- **Daily Checklist Progress**: Today's checklist completion rate
- **Routine Check-ins**: Today's routine items
- **Quick Tap Patterns**: Frequently logged diary items
- **Recent Activity Feed**: Timeline of recent health events
- **CGM Summary**: Today's glucose metrics (if CGM enabled)
- **Cycle Phase**: Current menstrual cycle phase (if cycle tracking enabled)
- **Notifications**: Medication reminders, overdue reviews, diary prompts

**Key Services Injected**: DashboardService, DiagnosticService, TreatmentService, WearableService, DiaryService, ChecklistService, LongitudinalService, SettingsService, HealthProfileService, InAppNotificationService, LifestyleInsightsService, GamificationService, QuickTapService, HealthScoreService, AiHealthInsightsService, CycleTrackingService, RoutineService, CgmService, FeatureModulesService

### 6.2 AI Doctor Chat (`/chat`)

**Files**: `src/app/features/chat/chat.component.ts`, `chat-area.component.ts`

Multi-specialist AI chat with full patient context:

- **Specialist Types**: General, Cardiologist, Endocrinologist, Nutritionist, etc.
- **Context Building**: Automatically assembles patient context from 15+ data sources (profile, medications, lab results, diary, body comp, CGM, cycle data, adherence, wearable data)
- **Voice Input**: Speech-to-text via edge function
- **Image Attachments**: Photos sent for AI analysis
- **Markdown Rendering**: AI responses rendered with `marked`
- **Conversation History**: Persistent conversations stored in `conversations` + `messages` tables
- **Context Panels**: Side panels showing recent lab results, medications, health events

### 6.3 Medical Records (`/records`)

**File**: `src/app/features/records/records.component.ts`

Upload and manage lab reports:

- **Upload**: PDF or image upload to Supabase Storage
- **AI Processing**: `process-medical-record` edge function extracts test results via OCR
- **Situation Tagging**: Tag records with context (routine checkup, specific illness, etc.)
- **Result Viewer**: View extracted biomarker results with status flags
- **Edit/Verify**: Manual correction of AI-extracted values
- **Auto-Diagnosis**: Trigger `diagnostic-triage` after processing

### 6.4 Diagnosis (`/diagnosis`)

**File**: `src/app/features/diagnosis/diagnosis.component.ts`

Two-phase AI diagnosis system:

**Phase 1 (D1) — Triage**:
- Edge function: `diagnostic-triage`
- Single model analysis of lab results
- Outputs: urgency level, findings, summary, recommended actions

**Phase 2 (D2) — Multi-Specialist**:
- Edge function: `run-full-diagnosis` (orchestrator)
- Spawns parallel specialist analyses: `run-specialist-batch`
- Specialists: Cardiologist, Endocrinologist, Hepatologist, Nephrologist, Hematologist, Immunologist, Nutritionist
- Then: `run-pharmacologist` (drug interaction check)
- Then: `run-cmo-synthesis` (final synthesis)
- Progress tracking via `d2_progress` JSONB column

### 6.5 Treatment Plans (`/treatment`)

**File**: `src/app/features/treatment/treatment.component.ts`

AI-generated treatment plans with user negotiation:

- **Tier System**: Findings classified into tiers (1-3) by severity
- **Pipeline**: `run-tier-assessment` → `run-treatment-specialist` → `run-treatment-pharmacologist` → `run-treatment-synthesis`
- **Item Types**: Lifestyle changes, supplements, medications
- **Negotiation**: Users can accept, decline (with reason), or request alternatives
- **Alternative Generation**: `generate-treatment-alternative` creates 2-3 alternatives based on decline reason
- **Decline Reasons**: too_expensive, not_practical, medical_limitation, already_tried, dietary_cultural, other
- **Finalization**: Accepted items compiled into finalized plan

### 6.6 Screening Tests (`/screening`)

**File**: `src/app/features/screening/screening.component.ts`

Preventive screening recommendations:

- **Tier System**: Tier 1 (essential), Tier 2 (recommended), Tier 3 (comprehensive)
- **Rule Engine**: `screening-engine.service.ts` — age/sex-based recommendations
- **Test Catalog**: 100+ screening tests with reference data
- **Status Tracking**: pending, scheduled, completed, overdue
- **Auto-Link**: Links screening tests to lab results when detected

### 6.7 Medications (`/medications`)

**File**: `src/app/features/medications/medications.component.ts`

Medication and supplement tracker:

- **Active/Past**: Toggle between active and past medications
- **Medicine Database Link**: Links to `medicines` table for drug info
- **Adherence Tracking**: Daily adherence logs via `medication_adherence_logs`
- **Categories**: medication, supplement, herbal, otc
- **Timing**: morning, afternoon, evening, night, with_meals, etc.

### 6.8 Biomarker Master View (`/my-health-data`)

**File**: `src/app/features/biomarker-master/biomarker-master.component.ts`

Master view of all biomarker data:

- **Grouped by Category**: CBC, Liver, Kidney, Thyroid, Lipids, Vitamins, etc.
- **Trend Visualization**: Sparkline charts for each biomarker over time
- **Status Badges**: Color-coded status (normal, low, high, critical)
- **Reference Ranges**: Display with current value positioning
- **Export**: CSV/PDF export of biomarker data

### 6.9 Longitudinal Analysis (`/longitudinal`)

**File**: `src/app/features/longitudinal/longitudinal.component.ts`

Biomarker trend analysis across time:

- **AI Trend Analysis**: `analyze-trends` edge function
- **Chart.js Visualizations**: Line charts with reference range bands
- **Multi-Report Comparison**: Compare values across multiple lab reports
- **Direction Indicators**: Improving, stable, worsening trend indicators

### 6.10 Lifestyle Diary (`/diary`)

**File**: `src/app/features/diary/diary.component.ts`

Natural language diary entry system:

- **AI Extraction**: `extract-diary-entry` parses free-text into structured data
- **Categories**: Food, Exercise, Sleep, Symptoms, Medications, Mood, Water, Notes
- **Quick Tap Patterns**: Learned frequent entries for one-tap logging
- **Calendar View**: Browse entries by date
- **AI Pattern Learning**: `learn-diary-patterns` discovers patterns over time

### 6.11 Daily Checklist (`/checklist`)

**File**: `src/app/features/checklist/checklist.component.ts`

AI-generated daily health checklist:

- **AI Generation**: `generate-checklist` creates personalized checklist based on health profile
- **Time Slots**: Morning, Afternoon, Evening, Night
- **Categories**: Medication, Exercise, Diet, Hydration, Sleep, Wellness
- **Completion Tracking**: Check off items throughout the day
- **Streaks**: Track consecutive days of completion

### 6.12 Body Composition (`/body-composition`)

**File**: `src/app/features/body-composition/body-composition.component.ts`

Track body measurements over time:

- **Manual Entry**: Weight, body fat %, muscle mass, visceral fat, etc.
- **Smart Scale Import**: Support for scale data
- **AI Extraction**: `extract-body-composition` from photos/screenshots
- **Trend Charts**: Line charts for key metrics
- **BMI Calculator**: Auto-computed from height/weight

### 6.13 Wearable Data (`/wearable-data`)

**File**: `src/app/features/wearable-data/wearable-data.component.ts`

Wearable device data visualization:

- **Manual Entry**: Heart rate, steps, sleep, SpO2
- **Samsung Health Integration**: Import via ZIP file
- **Daily Summary**: Aggregate daily metrics
- **Charts**: Heart rate trends, step counts, sleep duration

### 6.14 Research Radar (`/research`)

**File**: `src/app/features/research/research.component.ts`

PubMed research integration:

- **Auto-Search**: Based on user's health conditions and abnormal biomarkers
- **AI Synthesis**: `synthesize-research` summarizes relevant papers
- **Bookmark**: Save interesting research
- **Source Links**: Direct links to PubMed

### 6.15 Samsung Health (`/samsung-health`, `/samsung-import`)

**Files**: `samsung-dashboard/`, `samsung-import/`

Samsung Health data integration:

- **ZIP Import**: Parse Samsung Health export ZIP files
- **Data Types**: Exercise, Sleep, Heart Rate, Steps, Body Composition
- **CSV Parsing**: PapaParse processes Samsung's CSV format
- **Dashboard**: Dedicated Samsung Health data visualization

### 6.16 Glucose / CGM (`/glucose`)

**File**: `src/app/features/glucose/glucose.component.ts`

Continuous glucose monitoring:

- **PDF Import**: `extract-cgm-pdf` processes CGM PDF reports
- **AI Analysis**: `analyze-glucose` interprets CGM patterns
- **Daily Summary**: Average glucose, time-in-range, CV, etc.
- **Food Scores**: Glucose response per food item
- **Trend Charts**: Daily glucose patterns

### 6.17 Women's Health (`/womens-health`)

**File**: `src/app/features/womens-health/womens-health.component.ts`

Menstrual cycle and perimenopause tracking:

- **Cycle Logging**: Period start/end, flow intensity, symptoms
- **Phase Calculation**: Menstrual, Follicular, Ovulation, Luteal
- **Daily Log**: Mood, energy, symptoms (hot flashes, night sweats, brain fog)
- **Perimenopause Tracking**: Stage estimation, symptom severity
- **Conditional Visibility**: Only shown when `cycle_tracking_enabled = true`

### 6.18 My Routine (`/my-routine`)

**File**: `src/app/features/routine/routine.component.ts`

Daily routine management:

- **AI Blueprint**: `generate-routine-blueprint` creates personalized routine
- **Check-ins**: Log completion of routine items
- **Auto-Log**: `routine-auto-log.service.ts` auto-logs based on diary entries
- **AI Interpretation**: `interpret-routine-item` analyzes routine data

### 6.19 Settings (`/settings`)

**File**: `src/app/features/settings/settings.component.ts`

App configuration:

- **API Keys**: OpenRouter API key management
- **Dashboard Widgets**: Toggle which widgets appear on dashboard
- **Feature Modules**: Enable/disable Samsung Health, CGM, Women's Health, etc.
- **Export Settings**: Default export format preferences
- **AI Configuration**: Model selection preferences

### 6.20 Family Profiles (`/profiles`)

**File**: `src/app/features/profiles/profiles.component.ts`

Multi-profile management:

- **Create Profile**: Add family member with name, relationship, avatar
- **Switch Profile**: Change active profile (all data scoped)
- **Profile Colors**: Visual distinction between profiles
- **Relationship Types**: Self, Spouse, Child, Parent, Sibling, Other

### 6.21 Achievements (`/achievements`)

**File**: `src/app/features/achievements/achievements.component.ts`

Gamification system:

- **Achievement Badges**: Upload first record, complete profile, 7-day streak, etc.
- **Points System**: Earn points for health activities
- **Daily Health Score**: Composite score based on daily activities

### 6.22 AI Insights (`/insights`)

**File**: `src/app/features/insights/insights.component.ts`

AI-generated lifestyle insights:

- **Pattern Detection**: Correlations between diary entries and health metrics
- **AI Analysis**: `generate-lifestyle-insights` finds actionable patterns
- **Recommendations**: Personalized lifestyle suggestions

### 6.23 Profile Wizard (`/profile`)

**File**: `src/app/features/profile/profile.component.ts`

6-step health profile wizard:

- **Step 1**: Basic Info (name, DOB, sex, blood type, measurements)
- **Step 2**: Medical History (conditions, diagnoses)
- **Step 3**: Surgical History
- **Step 4**: Allergies
- **Step 5**: Women's Health (conditional on sex = female)
- **Step 6**: Review & Complete

Sub-components: `basic-info-step`, `medical-history-step`, `surgical-history-step`, `allergies-step`, `womens-health-step`, `review-step`

### 6.24 Health Timeline (`/timeline`)

**File**: `src/app/features/timeline/timeline.component.ts`

Chronological health event timeline:

- **Event Types**: Lab report, diagnosis, medication change, health event
- **Auto-Generated**: Events created from record uploads, diagnosis completions
- **Manual Entry**: User-added health events
- **Filtering**: By event type, date range

### 6.25 Export (`/export`)

**File**: `src/app/features/export/export.component.ts`

Report export system:

- **PDF Export**: Full health report via PDFMake
- **CSV Export**: Biomarker data in spreadsheet format
- **Date Range**: Select export period
- **Sections**: Choose which data to include

### 6.26 Medicine Database (`/medicine-database`)

**File**: `src/app/features/medicine-database/medicine-database.component.ts`

Searchable medicine database:

- **Search**: By brand name, generic name, salt composition
- **Drug Info**: Uses, side effects, interactions, contraindications
- **Indian Focus**: Indian brands, prices in INR
- **Self-Growing**: User-contributed medicines enriched by AI (`enrich-medicine`)

### 6.27 Onboarding (`/onboarding`)

**File**: `src/app/features/onboarding/`

New user onboarding flow:

- **Welcome Screen**: Introduction to HealthGuard features
- **Profile Setup**: Quick profile creation
- **Feature Selection**: Choose which modules to enable
- **First Record**: Guided first medical record upload

---

## 7. AI System Architecture

### 7.1 Overview

HealthGuard uses a sophisticated multi-model AI system with these key components:

1. **OpenRouter Gateway**: All AI calls route through OpenRouter for model flexibility
2. **Voting Engine**: Multi-model consensus system for critical medical decisions
3. **Specialist Agents**: Domain-specific AI specialists for diagnosis
4. **Patient Context Builder**: Rich context assembly from 15+ data sources
5. **Cost Tracking**: Per-call cost estimation and tracking

### 7.2 Shared Utilities (`supabase/functions/_shared/`)

#### openrouter.ts
- `callOpenRouter()`: Core API call with retry, timeout, streaming support
- Handles rate limiting, circuit breaking, error classification
- Returns structured response with usage stats and cost estimates

#### model-config.ts
- Central model ID definitions (VISION_MODEL, TEXT_MODEL, DOCUMENT_MODEL, REASONING_MODEL, FAST_MODEL)
- Cost tables per model (input/output per million tokens)
- `estimateModelCost()`: Calculate cost from token usage
- `getModelCost()`: Look up model pricing

#### voting-engine.ts
- `runVotingRound()`: Execute prompt against 1-3 models
- Parallel execution with independent timeout per model
- JSON extraction from responses
- Consensus building via callback function
- Returns individual responses + consensus result

#### consensus-builder.ts
- `buildSpecialistConsensus()`: Merge multiple specialist outputs
- Handles finding deduplication and confidence scoring
- Priority-based merge when models disagree

#### prompt-builder.ts
- `buildSpecialistUserPrompt()`: Construct specialist analysis prompt
- `buildPharmacologistUserPrompt()`: Construct pharmacologist prompt
- `PatientContext` interface: profile, medications, conditions, results, findings

#### specialist-prompts.ts
- 8 specialist definitions: Cardiologist, Endocrinologist, Hepatologist, Nephrologist, Hematologist, Immunologist, Nutritionist, Pharmacologist
- Each has: type, name, system prompt, focus areas, output schema

#### build-patient-context.ts
10+ context builder functions:
- `buildBodyCompSection()`: Body composition data
- `buildMedicationAdherenceSection()`: Medication adherence stats
- `buildBiomarkerTrendSection()`: Biomarker trends over time
- `buildCGMSection()`: CGM glucose data (daily summaries + food scores)
- `buildCycleSection()`: Menstrual cycle data (gated by cycle_tracking_enabled)
- `buildAllergyFamilySurgicalSection()`: Allergies, family history, surgical history
- `buildHealthScoreTrendSection()`: Health score trends
- `buildFullPatientBodyContext()`: Combines all builders into one text block

### 7.3 Diagnosis Pipeline

```
Medical Record Upload
       │
       ▼
process-medical-record (DOCUMENT_MODEL)
  - OCR extraction of test results
  - Structured JSON output
       │
       ▼
diagnostic-triage (D1) (REASONING_MODEL)
  - Single-model triage
  - Urgency classification
  - Finding identification
       │
       ▼
run-full-diagnosis (D2 Orchestrator)
  - Background processing
  - Spawns specialists in batches
       │
       ├──► run-specialist-batch (REASONING_MODEL × 7 specialists)
       │     - Cardiologist, Endocrinologist, Hepatologist,
       │       Nephrologist, Hematologist, Immunologist, Nutritionist
       │     - Each analyzes findings in their domain
       │     - Full patient context (10+ builders)
       │
       ├──► run-pharmacologist (REASONING_MODEL)
       │     - Drug interaction check
       │     - Medication-lab result conflicts
       │     - Skip if no medications
       │
       └──► run-cmo-synthesis (REASONING_MODEL)
             - Final synthesis combining all specialist outputs
             - Prioritized finding list
             - Actionable recommendations
```

### 7.4 Treatment Pipeline

```
Diagnosis Complete (D2)
       │
       ▼
run-tier-assessment (TEXT_MODEL)
  - Classify findings into Tier 1/2/3
  - Determine severity and current values
       │
       ▼
run-treatment-specialist (REASONING_MODEL)
  - Generate treatment recommendations per finding
  - Lifestyle changes, supplements, medications
  - Indian brands, costs in INR
       │
       ▼
run-treatment-pharmacologist (REASONING_MODEL)
  - Check treatment-drug interactions
  - Verify safety with existing medications
       │
       ▼
run-treatment-synthesis (REASONING_MODEL)
  - Final treatment plan compilation
  - Prioritized by tier and severity
```

### 7.5 Other AI Functions

| Function | Model | Purpose |
|----------|-------|---------|
| ai-doctor-chat | TEXT_MODEL | Conversational AI doctor |
| ai-health-summary | TEXT_MODEL | Generate health summary |
| analyze-glucose | TEXT_MODEL | CGM data interpretation |
| analyze-routine | TEXT_MODEL | Routine optimization |
| analyze-trends | TEXT_MODEL | Biomarker trend analysis |
| audit-test-statuses | REASONING_MODEL | Audit biomarker classifications |
| build-custom-meal | FAST_MODEL | Custom meal builder |
| classify-health-image | VISION_MODEL | Health image classification |
| extract-body-composition | VISION_MODEL | Extract body comp from image |
| extract-cgm-pdf | DOCUMENT_MODEL | Extract CGM data from PDF |
| extract-diary-entry | TEXT_MODEL | Parse diary natural language |
| extract-health-data | DOCUMENT_MODEL | General health data extraction |
| generate-checklist | FAST_MODEL | Daily checklist generation |
| generate-health-insights | TEXT_MODEL | AI health insights |
| generate-lifestyle-insights | TEXT_MODEL | Lifestyle patterns |
| generate-routine-blueprint | TEXT_MODEL | Personalized routine |
| generate-treatment-alternative | TEXT_MODEL | Treatment alternatives |
| identify-medicine | VISION_MODEL | Medicine photo identification |
| learn-diary-patterns | FAST_MODEL | Diary pattern learning |
| recognize-food-photo | VISION_MODEL | Food photo recognition |
| resolve-unknown-statuses | TEXT_MODEL | Resolve unknown biomarker statuses |
| speech-to-text | — | Voice transcription (Whisper) |
| synthesize-research | TEXT_MODEL | PubMed synthesis |
| validate-test-results | TEXT_MODEL | Validate extracted test results |

---

## 8. Data Flows & Cross-System Connections

### 8.1 Medical Record Upload Flow

```
User uploads PDF/image
  → RecordsService.uploadRecord()
    → Supabase Storage (medical-records bucket)
    → Insert medical_records row (status: pending)
    → Call process-medical-record edge function
      → OCR extraction (DOCUMENT_MODEL)
      → Insert medical_record_results rows
      → Update medical_records (status: completed)
      → Auto-trigger diagnostic-triage (D1)
        → Insert diagnostic_reports row
        → Update with findings, urgency
      → Auto-trigger run-full-diagnosis (D2) if findings present
        → Background: specialists → pharmacologist → CMO synthesis
```

### 8.2 Chat Context Assembly

```
User sends message
  → ChatService.sendMessage()
    → Build patient context:
      1. User profile (age, sex, measurements)
      2. Medical conditions
      3. Current medications (with adherence)
      4. Recent lab results (last 3 records)
      5. Health events
      6. Body composition
      7. Wearable data
      8. Diary entries (last 7 days)
      9. Screening plan status
      10. Longitudinal trends
      11. Diagnostic findings
      12. Treatment plans
      13. CGM data (last 14 days)
      14. Cycle tracking data
      15. Medication adherence stats
    → Call ai-doctor-chat edge function
      → AI response with markdown
    → Save to messages table
```

### 8.3 Health Score Computation

```
HealthScoreService.computeScore()
  → Fetch latest data:
    - Lab results (biomarkers)
    - Body composition
    - Diary entries (exercise, diet, sleep)
    - Medication adherence
    - Wearable data
  → Compute 5 pillar scores (0-100):
    - Cardiovascular: lipids, BP, resting HR
    - Recovery & Sleep: sleep hours, quality, HRV
    - Physical Fitness: exercise frequency, VO2 estimates
    - Stress & Mental: stress level, mood from diary
    - Body & Metabolic: BMI, body fat%, glucose
  → Overall score: weighted average
  → Save to health_scores table
```

### 8.4 Notification System

```
InAppNotificationService.initialize()
  → Load notifications from in_app_notifications table
  → Set up periodic checks:
    - Medication reminders (morning, evening doses)
    - Diary reminder (if no entry today)
    - Checklist reminder (if incomplete)
    - Adherence warnings (missed meds)
    - Treatment staleness (plan > 30 days old)
    - Report processing status
  → Browser notification permission (optional)
  → Group notifications by type and date
```

### 8.5 Multi-Profile Data Isolation

```
User switches profile
  → HealthProfileService.switchProfile(profileId)
    → Update localStorage('activeProfileId')
    → All service queries add .eq('profile_id', activeProfileId)
    → Dashboard reloads with new profile's data
    → Sidebar shows new profile avatar/color
    → Layout top bar shows profile color indicator
```

---

## 9. UI/UX Design System

### 9.1 Design Tokens (CSS Custom Properties)

```css
:root {
  /* Backgrounds */
  --hg-bg-primary: #f8fafc;     /* Page background */
  --hg-bg-secondary: #ffffff;    /* Card/sidebar background */
  --hg-bg-tertiary: #f1f5f9;    /* Tertiary background */

  /* Borders */
  --hg-border-light: #e9ecf1;
  --hg-border-subtle: #f1f5f9;

  /* Text */
  --hg-text-primary: #0f172a;
  --hg-text-secondary: #475569;
  --hg-text-tertiary: #94a3b8;
  --hg-text-muted: #cbd5e1;

  /* Brand */
  --hg-brand: #16a34a;          /* Primary green */
  --hg-brand-light: #dcfce7;
  --hg-brand-bg: #f0fdf4;

  /* Score Colors */
  --hg-score-excellent: #16a34a;
  --hg-score-good: #2563eb;
  --hg-score-fair: #d97706;
  --hg-score-poor: #ea580c;
  --hg-score-critical: #dc2626;

  /* Health Pillar Gradients */
  --hg-pillar-cardio-bg: linear-gradient(135deg, #fff1f2, #fecdd3);
  --hg-pillar-recovery-bg: linear-gradient(135deg, #eef2ff, #e0e7ff);
  --hg-pillar-fitness-bg: linear-gradient(135deg, #f0fdf4, #dcfce7);
  --hg-pillar-stress-bg: linear-gradient(135deg, #fffbeb, #fef3c7);
  --hg-pillar-body-bg: linear-gradient(135deg, #eff6ff, #dbeafe);
}
```

### 9.2 Color Palette (Tailwind @theme)

| Color | Scale | Use |
|-------|-------|-----|
| Primary (Blue) | 50-950 | Auth pages, links, interactive elements |
| Accent (Green) | 50-700 | Brand, health/success indicators |
| Warning (Amber) | 50-800 | Warnings, borderline statuses |
| Danger (Red) | 50-800 | Errors, critical statuses, alerts |

### 9.3 Layout Architecture

**Desktop** (≥1024px):
```
┌──────────────────────────────────────────┐
│ Profile Color Bar (3px)                   │
├─────────┬────────────────────────────────┤
│         │ Header (greeting, notifs, avatar)│
│ Sidebar │────────────────────────────────│
│ (nav    │                                │
│  groups,│     Main Content Area          │
│  profile│     (router-outlet)            │
│  switcher│                               │
│  )      │                                │
├─────────┴────────────────────────────────┤
│ Floating Diary FAB                        │
│ Toast Notifications                       │
└──────────────────────────────────────────┘
```

**Mobile** (<1024px):
```
┌──────────────────────────┐
│ Mobile Header (logo, bell)│
├──────────────────────────┤
│                          │
│   Main Content Area      │
│   (padded for bottom nav)│
│                          │
├──────────────────────────┤
│ Bottom Navigation Bar     │
│ Floating Diary FAB        │
└──────────────────────────┘
```

### 9.4 Navigation Structure

**Sidebar Groups** (5 groups with collapsible sections):

1. **Overview**: Dashboard, Health Timeline, AI Insights, Health Trends
2. **Health Data**: My Health Data, Samsung Health, Glucose/CGM, Medical Records, Lifestyle Diary, Body Composition, Screening Tests
3. **AI Analysis**: Chat with Doctor, Diagnosis, Research Radar
4. **Daily Care**: Medications, Women's Health*, My Routine, Daily Checklist, Treatment
5. **More**: Achievements, Export Report, Medicine Database, Family Profiles, Health Profile

*Women's Health only visible when `cycle_tracking_enabled = true`

**Mobile Bottom Nav**: Dashboard, Records, Chat, Diary, More (5 items)

### 9.5 Component Patterns

- All components are **standalone** (Angular 19 pattern)
- State managed via Angular **signals** (not NgRx/services with BehaviorSubject)
- Templates are **inline** (in the `@Component` decorator)
- Styles are mostly Tailwind utility classes with occasional component `styles: []`
- Loading states use **skeleton animations** (`animate-pulse`)
- Empty states use **emoji + text** patterns
- Cards use `rounded-2xl` with subtle borders

---

## 10. Environment & Configuration

### 10.1 Environment Variables

**Frontend** (`src/app/environments/`):
```typescript
export const environment = {
  production: false, // true in environment.prod.ts
  supabaseUrl: 'https://uzyxzlntgsgcwsxpxbru.supabase.co',
  supabaseAnonKey: 'sb_publishable_H1W5I5zfd7vVdcHO6ic-bw__yQTzeLa',
};
```

**Edge Functions** (Supabase environment):
- `SUPABASE_URL`: Auto-injected by Supabase
- `SUPABASE_SERVICE_ROLE_KEY`: Auto-injected (bypasses RLS)
- `OPENROUTER_API_KEY`: Stored in user_settings table, passed per-request OR from Supabase secrets
- `SUPABASE_ANON_KEY`: Auto-injected

### 10.2 Firebase Configuration

```json
{
  "hosting": {
    "public": "dist/healthguard/browser",
    "rewrites": [{ "source": "**", "destination": "/index.html" }],
    "headers": [
      { "source": "/**", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
      { "source": "**/*.@(js|css|jpg|png|svg|woff2)", "headers": [{ "key": "Cache-Control", "value": "max-age=31536000, immutable" }] }
    ]
  }
}
```

Firebase project: `india-import-manager`

### 10.3 Build Commands

```bash
ng serve                    # Development server
ng build                    # Production build
ng build --watch --configuration development  # Dev watch mode
supabase functions deploy <name> --no-verify-jwt  # Deploy edge function
firebase deploy --only hosting  # Deploy frontend
```

---

## 11. Security

### 11.1 Authentication Security

- **PKCE Flow**: OAuth uses Proof Key for Code Exchange
- **Session Persistence**: Tokens stored via `sb-healthguard-auth-token` key
- **Auto Token Refresh**: Supabase client refreshes tokens automatically
- **Lock Acquisition Timeout**: 10 seconds to prevent deadlocks

### 11.2 Data Security

- **Row-Level Security**: Every table has RLS enabled with `auth.uid() = user_id` policies
- **Service Role Bypass**: Edge functions use service role key for server-side operations
- **Storage RLS**: Files scoped to `{user_id}/` folder path
- **Profile Isolation**: Multi-profile data isolated by `profile_id` column

### 11.3 API Security

- **Edge Functions**: Deployed with `--no-verify-jwt` (JWT verification handled within functions)
- **CORS**: All edge functions include CORS headers (`Access-Control-Allow-Origin: *`)
- **Input Validation**: Request body validation in each edge function
- **Error Handling**: Structured error responses, no stack traces exposed

### 11.4 Client Security

- **No Secrets in Frontend**: Only publishable/anon key used client-side
- **OpenRouter Key**: Stored in `user_settings` table, retrieved per-request
- **No localStorage Secrets**: Only session tokens and profile IDs stored

---

## 12. Known Issues & Limitations

### 12.1 Architecture Limitations

- **No Server-Side Rendering (SSR)**: SPA only, relies on client-side rendering
- **No Offline Support**: Requires internet connection for all operations
- **No Real-Time Subscriptions**: Uses polling/manual refresh instead of Supabase Realtime
- **Bundle Size**: Large SPA with many features — initial load may be heavy
- **Single Region**: Supabase deployed in single region

### 12.2 Data Limitations

- **CGM Tables Missing Migrations**: CGM tables (`cgm_daily_summary`, `cgm_food_scores`, `cgm_readings`) have no SQL migration files — they must exist in the database but were created outside the migration system
- **No Data Backup System**: No automated backup beyond Supabase's built-in backups
- **Test Catalog Coverage**: Test catalog covers common Indian labs but may miss specialized tests

### 12.3 AI Limitations

- **OpenRouter Dependency**: All AI features require OpenRouter API access
- **Cost Per Use**: Each diagnosis cycle costs ~$0.30-1.00 depending on models used
- **Latency**: Full D2 diagnosis takes 60-120 seconds
- **Hallucination Risk**: AI-generated medical advice should always be verified with a doctor
- **No Medical Disclaimer System**: App lacks a formal medical disclaimer workflow

### 12.4 UI/UX Limitations

- **No Dark Mode**: Only light theme supported
- **No Internationalization (i18n)**: English only
- **No Accessibility Audit**: WCAG compliance not verified
- **Mobile Sidebar**: Sidebar hidden on mobile — uses bottom nav instead

---

## 13. Migration History

### 13.1 Migration Sequence

| # | File | Purpose |
|---|------|---------|
| 001 | `001_health_profile.sql` | User profiles, medical conditions, surgical history, family history, lifestyle, women's health, medications, allergies + RLS |
| 002 | `002_screening_plans.sql` | Screening plans table |
| 003 | `003_chat.sql` | Conversations and messages tables |
| 004 | `004_medical_records.sql` | Medical records, results tables + storage bucket |
| 005 | `005_test_catalog.sql` | Test catalog (biomarker reference data) |
| 006 | `006_manual_entries.sql` | Manual test entry support |
| 007 | `007_enhanced_catalog.sql` | Enhanced test catalog with more tests |
| 008 | `008_good_excellent_zero_ideal.sql` | Additional status flags |
| 009 | `009_qualitative_mappings_ai_validation.sql` | Qualitative result mappings |
| 010 | `010_health_events.sql` | Health events table |
| 011 | `011_medications_tracker.sql` | Medications tracker table |
| 012 | `012_medication_tips.sql` | Medication tips table |
| 013 | `013_medicines_database.sql` | Medicines database |
| 013a | `013a_medicines_table_only.sql` | Medicines table creation only |
| 014 | `014_medicines_tracker_link.sql` | Link medications_tracker to medicines |
| 015 | `015_diagnostic_knowledge_bases.sql` | Diagnostic knowledge bases |
| 016 | `016_diagnostic_reports.sql` | Diagnostic reports table |
| 017 | `017_d2_specialist_agents.sql` | D2 specialist agent columns |
| 018 | `018_expand_knowledge_bases.sql` | Expanded knowledge bases |
| 019 | `019_chat_voice_camera.sql` | Chat voice + camera support |
| 020 | `020_treatment_negotiation.sql` | Treatment plans + item status + negotiation |
| 020a | `020a_fix_status_check.sql` | Fix status check constraint |
| 021 | `021_body_composition.sql` | Body composition entries |
| 022 | `022_research_module.sql` | Research bookmarks |
| 023 | `023_lifestyle_diary.sql` | Diary entries |
| 024 | `024_daily_checklist.sql` | Daily checklist items |
| 025 | `025_checklist_patch_fixes.sql` | Checklist fixes |
| 026 | `026_longitudinal_analysis.sql` | Longitudinal analysis support |
| 027 | `027_health_image_captures.sql` | Health image captures |
| 028 | `028_user_settings_api_keys.sql` | User settings + API keys |
| 029 | `029_multi_profile.sql` | Multi-profile system (health_profiles + profile_id on all tables) |
| 030 | `030_biomarker_unit_tracking.sql` | Biomarker unit preferences |
| 031 | `031_medication_adherence.sql` | Medication adherence logs |
| 032 | `032_fix_medication_category_constraint.sql` | Fix medication category |
| 033 | `033_medication_reviews.sql` | Medication reviews |
| 034 | `034_onboarding.sql` | Onboarding progress |
| 035 | `035_notifications.sql` | In-app notifications |
| 036 | `036_lifestyle_patterns.sql` | Lifestyle patterns |
| 037 | `037_gamification.sql` | Gamification (achievements, user_achievements) |
| 038 | `038_quick_tap_patterns.sql` | Quick tap patterns |
| 039 | `039_ai_configuration.sql` | AI configuration |
| 040 | `040_samsung_health_tables.sql` | Samsung Health data tables |
| 041 | `041_samsung_health_add_columns.sql` | Samsung Health additional columns |
| — | `20260207180001_fix_reference_ranges_and_status.sql` | Fix reference ranges |
| — | `20260207180002_medicines_self_growing.sql` | Self-growing medicines |
| — | `20260207180003_medicine_database_and_enrichment.sql` | Medicine enrichment |
| — | `20260212175849_backfill_profile_id_on_existing_data.sql` | Backfill profile_id |
| — | `20260215120000_health_score_tables.sql` | Health scores |
| — | `20260215130000_health_insights.sql` | Health insights |
| — | `20260215140000_fix_adherence_source_constraint.sql` | Fix adherence constraint |
| — | `20260215150000_womens_health_cycle_tracking.sql` | Cycle tracking tables |
| — | `20260215180000_fix_womens_health_columns.sql` | Fix women's health columns |
| — | `20260215190000_fix_user_profiles_columns.sql` | Fix user profile columns |
| — | `20260216_expand_test_catalog_missing.sql` | Expand test catalog |
| — | `20260216_fix_chat_attachments_bucket.sql` | Fix chat attachments bucket |
| — | `20260216_screening_plan_enhancements.sql` | Screening plan enhancements |
| — | `20260217120000_diary_redesign.sql` | Diary redesign |

---

## 14. Codebase Statistics

### 14.1 File Counts

| Category | Count |
|----------|-------|
| TypeScript files (frontend) | 194 |
| TypeScript files (edge functions) | 60 |
| SQL migration files | 57 |
| Feature modules | 30 |
| Core services | 48 |
| Model/interface files | 24 |
| Edge function directories | 47 |
| Shared components | 7 directories |

### 14.2 Line Counts

| Category | Lines |
|----------|-------|
| TypeScript (frontend src/) | ~82,836 |
| TypeScript (edge functions) | ~24,545 |
| SQL migrations | ~10,314 |
| CSS | ~405 |
| **Total code** | **~118,100** |

### 14.3 Dependency Count

| Type | Count |
|------|-------|
| Production dependencies | 11 |
| Dev dependencies | 12 |
| Total | 23 |

---

## 15. Edge Function API Payloads

### 15.1 process-medical-record

**POST** `/functions/v1/process-medical-record`

Request:
```json
{
  "medical_record_id": "uuid",
  "user_id": "uuid",
  "storage_path": "string",
  "profile_id": "uuid (optional)"
}
```

Response:
```json
{
  "success": true,
  "extracted_tests": 45,
  "report_date": "2026-01-15",
  "lab_name": "SRL Diagnostics"
}
```

### 15.2 diagnostic-triage (D1)

**POST** `/functions/v1/diagnostic-triage`

Request:
```json
{
  "medical_record_id": "uuid",
  "user_id": "uuid",
  "profile_id": "uuid (optional)"
}
```

Response:
```json
{
  "success": true,
  "report_id": "uuid",
  "urgency_level": "routine|soon|urgent|emergency",
  "findings_count": 5,
  "summary": "string"
}
```

### 15.3 run-full-diagnosis (D2)

**POST** `/functions/v1/run-full-diagnosis`

Request:
```json
{
  "report_id": "uuid",
  "user_id": "uuid",
  "medical_record_id": "uuid",
  "profile_id": "uuid (optional)"
}
```

Response:
```json
{
  "success": true,
  "message": "D2 diagnosis started in background"
}
```

### 15.4 run-specialist-batch

**POST** `/functions/v1/run-specialist-batch`

Request:
```json
{
  "report_id": "uuid",
  "user_id": "uuid",
  "medical_record_id": "uuid",
  "specialists": ["cardiologist", "endocrinologist", ...],
  "profile_id": "uuid (optional)"
}
```

Response:
```json
{
  "success": true,
  "completed": 7,
  "failed": 0,
  "cost": 0.0234
}
```

### 15.5 ai-doctor-chat

**POST** `/functions/v1/ai-doctor-chat`

Request:
```json
{
  "messages": [
    { "role": "system", "content": "system prompt" },
    { "role": "user", "content": "user message" }
  ],
  "model": "anthropic/claude-sonnet-4.6",
  "user_id": "uuid",
  "conversation_id": "uuid",
  "profile_id": "uuid (optional)"
}
```

Response:
```json
{
  "success": true,
  "content": "AI response markdown",
  "model": "anthropic/claude-sonnet-4.6",
  "usage": { "prompt_tokens": 1234, "completion_tokens": 567 }
}
```

### 15.6 generate-treatment-alternative

**POST** `/functions/v1/generate-treatment-alternative`

Request:
```json
{
  "treatment_plan_id": "uuid",
  "finding_name": "Vitamin D Deficiency",
  "original_item": { "name": "...", "dosage": "...", ... },
  "item_type": "supplement|medication",
  "decline_reason": "too_expensive|not_practical|medical_limitation|already_tried|dietary_cultural|other",
  "profile_id": "uuid (optional)"
}
```

Response:
```json
{
  "success": true,
  "alternatives": [
    { "name": "...", "generic": "...", "dosage": "...", "approx_monthly_cost": "Rs 200" }
  ],
  "elapsed_seconds": 5
}
```

### 15.7 extract-diary-entry

**POST** `/functions/v1/extract-diary-entry`

Request:
```json
{
  "text": "Had 2 rotis with dal for lunch, walked 3km in the evening",
  "user_id": "uuid",
  "profile_id": "uuid (optional)"
}
```

Response:
```json
{
  "success": true,
  "entries": [
    { "category": "food", "title": "Lunch", "content": "2 rotis with dal", "metrics": { "calories_est": 350 } },
    { "category": "exercise", "title": "Walking", "content": "3km evening walk", "metrics": { "distance_km": 3 } }
  ]
}
```

### 15.8 speech-to-text

**POST** `/functions/v1/speech-to-text`

Request: `multipart/form-data` with audio file

Response:
```json
{
  "success": true,
  "text": "transcribed text"
}
```

### 15.9 classify-health-image

**POST** `/functions/v1/classify-health-image`

Request:
```json
{
  "image_url": "string (Supabase storage URL)",
  "user_id": "uuid"
}
```

Response:
```json
{
  "success": true,
  "classification": "lab_report|prescription|body_composition|food|skin|other",
  "confidence": 0.95,
  "description": "string"
}
```

### 15.10 generate-checklist

**POST** `/functions/v1/generate-checklist`

Request:
```json
{
  "user_id": "uuid",
  "date": "2026-02-19",
  "profile_id": "uuid (optional)"
}
```

Response:
```json
{
  "success": true,
  "items": [
    { "category": "medication", "title": "Take morning meds", "time_slot": "morning" }
  ]
}
```

---

## 16. Entity Relationship Diagram

### 16.1 Core Relationships (Text-Based ERD)

```
auth.users (Supabase managed)
  │
  ├──1:N──► health_profiles
  │           │
  │           └──1:N──► (ALL user data tables via profile_id)
  │
  ├──1:1──► user_profiles
  │           └── profile_id → health_profiles
  │
  ├──1:1──► lifestyle
  ├──1:1──► womens_health
  │
  ├──1:N──► medical_conditions
  ├──1:N──► surgical_history
  ├──1:N──► allergies
  ├──1:N──► medications (profile wizard)
  │
  ├──1:N──► family_members
  │           └──1:N──► family_conditions
  │
  ├──1:N──► medical_records
  │           ├──1:N──► medical_record_results
  │           └──1:1──► diagnostic_reports
  │                       ├── d2_specialist_findings (JSONB)
  │                       ├── d2_pharmacologist_review (JSONB)
  │                       ├── d2_cmo_synthesis (JSONB)
  │                       └──1:N──► treatment_plans
  │                                   ├── tier_assessments (JSONB)
  │                                   ├── specialist_recommendations (JSONB)
  │                                   ├── final_plan (JSONB)
  │                                   └──1:N──► treatment_item_status
  │
  ├──1:N──► medications_tracker
  │           └── medicine_id → medicines
  │
  ├──1:N──► conversations
  │           └──1:N──► messages
  │
  ├──1:N──► screening_plans
  ├──1:N──► health_events
  ├──1:N──► body_composition_entries
  ├──1:N──► diary_entries
  ├──1:N──► health_scores
  ├──1:N──► medication_adherence_logs
  ├──1:N──► in_app_notifications
  │
  ├──1:N──► menstrual_cycles
  ├──1:N──► cycle_daily_log
  ├──1:1──► perimenopause_tracking
  │
  ├──1:N──► samsung_health_exercises
  ├──1:N──► samsung_health_sleep
  ├──1:N──► samsung_health_heart_rate
  ├──1:N──► samsung_health_steps
  ├──1:N──► samsung_health_body_composition
  │
  ├──1:N──► user_achievements
  │           └── achievement_id → achievements
  │
  └──1:1──► user_settings

medicines (standalone, self-growing)
  └── Referenced by medications_tracker.medicine_id

test_catalog (standalone reference data)
  └── Used by screening_engine to generate screening_plans

achievements (standalone gamification definitions)
  └── Referenced by user_achievements

voting_audit_log
  └── diagnostic_report_id → diagnostic_reports
```

### 16.2 Key Relationships Summary

| Parent Table | Child Table | Relationship | FK Column |
|-------------|-------------|--------------|-----------|
| auth.users | health_profiles | 1:N | auth_user_id |
| auth.users | user_profiles | 1:1 | user_id |
| auth.users | medical_records | 1:N | user_id |
| medical_records | medical_record_results | 1:N | medical_record_id |
| medical_records | diagnostic_reports | 1:1 | medical_record_id |
| diagnostic_reports | treatment_plans | 1:N | diagnostic_report_id |
| treatment_plans | treatment_item_status | 1:N | treatment_plan_id |
| conversations | messages | 1:N | conversation_id |
| medicines | medications_tracker | 1:N | medicine_id |
| family_members | family_conditions | 1:N | family_member_id |
| achievements | user_achievements | 1:N | achievement_id |
| health_profiles | (all user data) | 1:N | profile_id |

---

## 17. Status Engine & Classification Rules

### 17.1 Biomarker Status Classification

The status engine classifies biomarker values into these categories:

| Status Flag | Meaning | Color |
|-------------|---------|-------|
| `normal` | Within reference range | Green |
| `low` | Below reference range | Amber |
| `high` | Above reference range | Amber |
| `critical_low` | Significantly below range | Red |
| `critical_high` | Significantly above range | Red |
| `unknown` | Cannot determine (missing ref range) | Gray |

**Classification Logic** (`status-engine.service.ts`):

```
If reference_range_low AND reference_range_high are available:
  value < reference_range_low * 0.7  → critical_low
  value < reference_range_low        → low
  value > reference_range_high * 1.3 → critical_high
  value > reference_range_high       → high
  Otherwise                          → normal
```

The 0.7x and 1.3x thresholds define the critical boundary (30% beyond normal range).

### 17.2 Diagnostic Urgency Levels

| Level | Meaning | Response Time |
|-------|---------|--------------|
| `routine` | No urgent concerns | Standard follow-up |
| `soon` | Mild abnormalities | Follow up within 2-4 weeks |
| `urgent` | Significant abnormalities | See doctor within 1 week |
| `emergency` | Critical values detected | Seek immediate medical attention |

### 17.3 Treatment Tier System

| Tier | Severity | Examples |
|------|----------|---------|
| Tier 1 | Mild / preventive | Lifestyle changes, basic supplements |
| Tier 2 | Moderate | Targeted supplements, monitoring |
| Tier 3 | Significant | Medications, specialist referral |

### 17.4 Screening Test Tiers

| Tier | Description | Examples |
|------|-------------|---------|
| Tier 1 | Essential — everyone should get these | CBC, Lipid Profile, Blood Sugar, Thyroid |
| Tier 2 | Recommended — based on age/sex/risk | Vitamin D, B12, HbA1c, PSA (men >50) |
| Tier 3 | Comprehensive — for thorough health check | Cancer markers, hormones, autoimmune |

### 17.5 Health Score Ranges

| Score | Label | Color |
|-------|-------|-------|
| 85-100 | Excellent | `#16a34a` (green) |
| 70-84 | Good | `#2563eb` (blue) |
| 55-69 | Fair | `#d97706` (amber) |
| 40-54 | Poor | `#ea580c` (orange) |
| 0-39 | Critical | `#dc2626` (red) |

### 17.6 Medication Adherence Status

| Status | Calculation |
|--------|-------------|
| Excellent | ≥90% doses taken |
| Good | 70-89% doses taken |
| Fair | 50-69% doses taken |
| Poor | <50% doses taken |

### 17.7 Treatment Item Decision States

```
pending → accepted           (user approves recommendation)
pending → declined            (user rejects with reason)
declined → alternative_selected  (user picks from AI alternatives)
pending → escalated           (auto-escalated to higher tier)
escalated → accepted/declined  (user decides on escalation)
```

### 17.8 Medical Record Processing States

```
pending → processing → completed  (happy path)
pending → processing → failed     (extraction error)
```

### 17.9 Diagnostic Report States

```
processing → completed  (all phases done)
processing → failed     (fatal error in pipeline)
```

D2 Progress Tracking (`d2_progress` JSONB):
```json
{
  "current_phase": "specialists|pharmacologist|cmo_synthesis",
  "total_specialists": 7,
  "completed_specialists": 7,
  "specialists": [
    { "specialist_type": "cardiologist", "status": "completed|failed", "completed_at": "ISO" }
  ]
}
```

---

## Appendix A: Service Quick Reference

| Service | File | Key Responsibility |
|---------|------|--------------------|
| SupabaseService | supabase.service.ts | Supabase client wrapper (auth, DB, storage, functions) |
| HealthProfileService | health-profile.service.ts | Multi-profile management, active profile switching |
| FeatureModulesService | feature-modules.service.ts | Feature toggle system (enable/disable modules) |
| ScreenService | screen.service.ts | Responsive breakpoint detection (isMobile signal) |
| DashboardService | dashboard.service.ts | Dashboard data aggregation |
| RecordsService | records.service.ts | Medical record CRUD, upload, AI processing |
| DiagnosticService | diagnostic.service.ts | Diagnosis pipeline orchestration (D1 + D2) |
| TreatmentService | treatment.service.ts | Treatment plan management + negotiation |
| ChatService | chat.service.ts | AI chat with 15+ context sources |
| MedicationsService | medications.service.ts | Medication tracker CRUD |
| ScreeningService | screening.service.ts | Screening plan management |
| ScreeningEngineService | screening-engine.service.ts | Rule-based screening recommendations |
| LongitudinalService | longitudinal.service.ts | Biomarker trend analysis |
| BodyCompositionService | body-composition.service.ts | Body comp tracking |
| WearableService | wearable.service.ts | Wearable data management |
| DiaryService | diary.service.ts | Lifestyle diary CRUD |
| ChecklistService | checklist.service.ts | Daily checklist management |
| HealthEventsService | health-events.service.ts | Health event CRUD |
| ProfileService | profile.service.ts | User profile wizard management |
| SettingsService | settings.service.ts | User settings & API keys |
| HealthScoreService | health-score.service.ts | 5-pillar health score computation |
| AiHealthInsightsService | ai-health-insights.service.ts | AI health insight generation |
| LifestyleInsightsService | lifestyle-insights.service.ts | Lifestyle pattern analysis |
| InAppNotificationService | in-app-notification.service.ts | Notification system |
| GamificationService | gamification.service.ts | Achievements & scoring |
| QuickTapService | quick-tap.service.ts | Quick diary entry patterns |
| MedicationAdherenceService | medication-adherence.service.ts | Adherence tracking |
| MedicationReviewService | medication-review.service.ts | AI medication review |
| CgmService | cgm.service.ts | CGM data management |
| CycleTrackingService | cycle-tracking.service.ts | Menstrual cycle tracking |
| SamsungHealthDataService | samsung-health-data.service.ts | Samsung Health data |
| SamsungHealthImportService | samsung-health-import.service.ts | Samsung ZIP import |
| RoutineService | routine.service.ts | Daily routine management |
| RoutineAutoLogService | routine-auto-log.service.ts | Auto-log routine items |
| PdfGeneratorService | pdf-generator.service.ts | PDF report generation |
| ReportExportService | report-export.service.ts | Multi-format export |
| CsvExportService | csv-export.service.ts | CSV export |
| ResearchService | research.service.ts | PubMed integration |
| HealthCameraService | health-camera.service.ts | Camera capture |
| StatusEngineService | status-engine.service.ts | Biomarker status classification |
| AiConfigService | ai-config.service.ts | AI model configuration |

---

## Appendix B: Edge Function Quick Reference

| Function | Model | Purpose | Key Tables |
|----------|-------|---------|------------|
| ai-doctor-chat | TEXT_MODEL | AI chat | conversations, messages |
| ai-health-summary | TEXT_MODEL | Health summary | medical_record_results, user_profiles |
| analyze-glucose | TEXT_MODEL | CGM analysis | cgm_daily_summary |
| analyze-routine | TEXT_MODEL | Routine analysis | routine data |
| analyze-trends | TEXT_MODEL | Biomarker trends | medical_record_results |
| audit-test-statuses | REASONING_MODEL | Audit statuses | medical_record_results, test_catalog |
| backfill-biomarkers | — | Data backfill | medical_record_results |
| build-custom-meal | FAST_MODEL | Meal builder | diary_entries |
| check-drug-interactions | TEXT_MODEL | Drug interactions | medicines |
| classify-health-image | VISION_MODEL | Image classification | health_image_captures |
| diagnostic-triage | REASONING_MODEL | D1 triage | diagnostic_reports, medical_record_results |
| enrich-medicine | TEXT_MODEL | Medicine enrichment | medicines |
| extract-body-composition | VISION_MODEL | Body comp OCR | body_composition_entries |
| extract-cgm-pdf | DOCUMENT_MODEL | CGM PDF extraction | cgm_daily_summary |
| extract-diary-entry | TEXT_MODEL | Diary NLP | diary_entries |
| extract-health-data | DOCUMENT_MODEL | Health data OCR | medical_record_results |
| generate-checklist | FAST_MODEL | Checklist gen | daily_checklists |
| generate-health-insights | TEXT_MODEL | Health insights | health_insights |
| generate-lifestyle-insights | TEXT_MODEL | Lifestyle insights | lifestyle_patterns |
| generate-routine-blueprint | TEXT_MODEL | Routine gen | routine data |
| generate-treatment-alternative | TEXT_MODEL | Treatment alts | treatment_plans |
| identify-medicine | VISION_MODEL | Medicine ID | medicines |
| learn-diary-patterns | FAST_MODEL | Pattern learning | diary_entries, quick_tap_patterns |
| process-medical-record | DOCUMENT_MODEL | Record OCR | medical_records, medical_record_results |
| recognize-food-photo | VISION_MODEL | Food recognition | diary_entries |
| resolve-unknown-statuses | TEXT_MODEL | Status resolution | medical_record_results |
| run-cmo-synthesis | REASONING_MODEL | D2 CMO | diagnostic_reports |
| run-full-diagnosis | REASONING_MODEL | D2 orchestrator | diagnostic_reports |
| run-medication-review | REASONING_MODEL | Med review | medication_reviews |
| run-pharmacologist | REASONING_MODEL | D2 pharmacologist | diagnostic_reports |
| run-specialist-batch | REASONING_MODEL | D2 specialists | diagnostic_reports |
| run-tier-assessment | TEXT_MODEL | Tier assessment | treatment_plans |
| run-treatment-pharmacologist | REASONING_MODEL | Treatment pharma | treatment_plans |
| run-treatment-specialist | REASONING_MODEL | Treatment specialist | treatment_plans |
| run-treatment-synthesis | REASONING_MODEL | Treatment synthesis | treatment_plans |
| speech-to-text | Whisper | Voice transcription | — |
| synthesize-research | TEXT_MODEL | Research synthesis | research_bookmarks |
| test-api-key | — | API key validation | — |
| validate-test-results | TEXT_MODEL | Result validation | medical_record_results |

---

## Appendix C: Glossary

| Term | Definition |
|------|-----------|
| D1 | Diagnostic Phase 1 — Single-model triage |
| D2 | Diagnostic Phase 2 — Multi-specialist analysis |
| CMO | Chief Medical Officer — final synthesis specialist |
| RLS | Row-Level Security — Supabase/Postgres access control |
| CGM | Continuous Glucose Monitoring |
| INR | Indian Rupees (₹) |
| PKCE | Proof Key for Code Exchange (OAuth flow) |
| OpenRouter | AI model gateway service |
| Tier Assessment | Classification of health findings by severity (1-3) |
| Treatment Negotiation | User review/accept/decline workflow for treatment items |
| Voting Engine | Multi-model consensus system for critical AI decisions |
| Health Pillars | 5 health score categories (Cardio, Recovery, Fitness, Stress, Body) |
| Profile ID | UUID linking data to a specific health profile (multi-profile support) |
| Edge Function | Supabase serverless function (Deno runtime) |
| Specialist Batch | Parallel execution of 7 domain-specific AI specialists |

---

---

## Appendix D: Complete Database Table Inventory

### D.1 Tables with Profile Isolation (profile_id column)

These 32+ tables have a `profile_id UUID REFERENCES health_profiles(id)` column added by migration 029:

1. `user_profiles` — Basic info, measurements, wizard state
2. `medical_conditions` — Medical history entries
3. `surgical_history` — Past surgeries
4. `family_members` — Family member records
5. `family_conditions` — Conditions of family members
6. `lifestyle` — Lifestyle assessment (diet, exercise, sleep, smoking, alcohol)
7. `womens_health` — Women's health data (menarche, cycles, pregnancies)
8. `allergies` — Allergy records
9. `screening_plans` — Individual screening test plans
10. `screening_plan_tests` — Screening plan test details
11. `medical_records` — Uploaded lab reports
12. `medical_record_results` — Extracted biomarker results
13. `conversations` — Chat conversations
14. `messages` — Chat messages
15. `health_events` — Health event timeline entries
16. `profile_auto_updates` — Auto-detected profile updates
17. `medications_tracker` — Active medication tracking
18. `diagnostic_reports` — AI diagnostic reports (D1 + D2)
19. `diagnostic_feedback` — User feedback on diagnoses
20. `treatment_plans` — AI treatment plans
21. `treatment_item_status` — Treatment item accept/decline status
22. `lifestyle_diary` — Raw diary entries
23. `lifestyle_daily_summary` — Aggregated daily summaries
24. `checklist_items` — Daily checklist items
25. `checklist_daily` — Daily checklist state
26. `checklist_adherence` — Checklist adherence tracking
27. `body_composition` — Body composition measurements
28. `research_queries` — Research search queries
29. `biomarker_history` — Biomarker longitudinal data
30. `treatment_targets` — Treatment target values
31. `longitudinal_analysis` — Longitudinal analysis cache
32. `health_image_captures` — Health image captures
33. `menstrual_cycles` — Menstrual cycle records (migration 20260215150000)
34. `cycle_daily_log` — Daily cycle symptoms (migration 20260215150000)
35. `perimenopause_tracking` — Perimenopause data (migration 20260215150000)
36. `health_scores` — Daily health scores (migration 20260215120000)
37. `health_insights` — AI health insights (migration 20260215130000)
38. `medication_adherence_logs` — Med adherence logs (migration 031)
39. `medication_reviews` — AI medication reviews (migration 033)
40. `in_app_notifications` — In-app notifications (migration 035)
41. `samsung_health_exercises` — Samsung exercise data (migration 040)
42. `samsung_health_sleep` — Samsung sleep data (migration 040)
43. `samsung_health_heart_rate` — Samsung heart rate data (migration 040)
44. `samsung_health_steps` — Samsung step data (migration 040)
45. `samsung_health_body_composition` — Samsung body comp (migration 040)

### D.2 Tables WITHOUT Profile Isolation (user-level or reference)

These tables are shared across profiles or are reference data:

1. `user_settings` — Per-user settings (API keys, preferences)
2. `user_api_keys` — API key storage
3. `test_catalog` — Biomarker test reference data (shared)
4. `medicines` — Medicine database (shared, self-growing)
5. `medication_interactions` — Drug interaction reference (shared)
6. `medication_tips` — Medication tips (shared)
7. `voting_audit_log` — AI model voting audit trail
8. `achievements` — Achievement definitions (shared)
9. `user_achievements` — User-earned achievements
10. `quick_tap_patterns` — Quick diary entry patterns
11. `lifestyle_patterns` — Learned lifestyle patterns
12. `ai_configurations` — AI model configurations
13. `onboarding_progress` — Onboarding step tracking
14. `cgm_daily_summary` — CGM daily summaries (uses profile_id only, no user_id)
15. `cgm_food_scores` — CGM food response scores (uses profile_id only)
16. `cgm_readings` — Raw CGM readings (uses profile_id only)

### D.3 Detailed Table: medications_tracker

```sql
CREATE TABLE medications_tracker (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Medication identity
  medication_name TEXT NOT NULL,
  generic_name TEXT,
  medication_type TEXT NOT NULL DEFAULT 'medication'
    CHECK (medication_type IN ('medication','supplement','vitamin','herbal','otc')),
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN (
      'pain_relief','antibiotic','antidiabetic','antihypertensive',
      'thyroid','cholesterol','vitamin','mineral','probiotic',
      'antacid','antiallergic','antidepressant','anxiolytic',
      'cardiac','respiratory','gastrointestinal','dermatological',
      'hormonal','immunosuppressant','anticoagulant','other'
    )),

  -- Dosage & schedule
  dosage TEXT,
  frequency TEXT,
  route TEXT DEFAULT 'oral'
    CHECK (route IN ('oral','topical','injection','inhaler','drops','sublingual','rectal','other')),
  timing_instructions TEXT,

  -- Status & dates
  status TEXT NOT NULL DEFAULT 'current'
    CHECK (status IN ('current','paused','completed','discontinued')),
  start_date DATE,
  end_date DATE,

  -- Prescription info
  prescribed_by_doctor BOOLEAN DEFAULT FALSE,
  prescribing_doctor_name TEXT,
  reason_purpose TEXT,
  related_condition TEXT,

  -- Discontinuation
  discontinuation_reason TEXT
    CHECK (discontinuation_reason IS NULL OR discontinuation_reason IN (
      'side_effects','condition_resolved','switched_to_alternative',
      'doctor_advised','cost','pregnancy','other'
    )),

  -- User feedback
  side_effects JSONB DEFAULT '[]',
  effectiveness_rating INTEGER CHECK (effectiveness_rating IS NULL OR (effectiveness_rating >= 1 AND effectiveness_rating <= 5)),
  notes TEXT,

  -- Source tracking
  source TEXT NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual','conversation_extracted','prescription_upload','profile_migrated')),
  source_conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,

  -- Link to medicine database
  medicine_id UUID REFERENCES medicines(id),
  medicine_name TEXT, -- denormalized for quick access

  -- Multi-profile
  profile_id UUID REFERENCES health_profiles(id),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### D.4 Detailed Table: lifestyle_diary

```sql
CREATE TABLE lifestyle_diary (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,

  -- Raw input
  raw_text TEXT NOT NULL,
  input_source TEXT DEFAULT 'text'
    CHECK (input_source IN ('text','voice','quick_tap')),
  voice_url TEXT,
  voice_duration_seconds INTEGER,

  -- AI extraction
  extracted_data JSONB DEFAULT NULL,
  extraction_status TEXT DEFAULT 'pending'
    CHECK (extraction_status IN ('pending','processing','completed','failed','skipped')),
  extraction_error TEXT,

  -- Metadata
  entry_time TIME DEFAULT CURRENT_TIME,
  profile_id UUID REFERENCES health_profiles(id),

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- Indexes: user+date, extraction_status (pending), full-text search on raw_text
```

### D.5 Detailed Table: lifestyle_daily_summary

```sql
CREATE TABLE lifestyle_daily_summary (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL,

  -- Sleep
  wake_time TIME,
  sleep_time TIME,
  estimated_sleep_hours NUMERIC,

  -- Meals
  meals JSONB DEFAULT '[]',
  total_meals INTEGER DEFAULT 0,
  skipped_meals TEXT[] DEFAULT '{}',

  -- Beverages
  beverages JSONB DEFAULT '{}',

  -- Activity
  activities JSONB DEFAULT '[]',
  total_activity_minutes INTEGER DEFAULT 0,

  -- Mood / Stress
  energy_mood_notes JSONB DEFAULT '[]',
  stress_level TEXT CHECK (stress_level IS NULL OR stress_level IN ('low','moderate','high')),

  -- Health signals
  symptoms JSONB DEFAULT '[]',
  medications_noted JSONB DEFAULT '[]',

  -- Tags & summary
  day_tags TEXT[] DEFAULT '{}',
  day_summary TEXT,
  home_cooked_meals INTEGER DEFAULT 0,
  outside_meals INTEGER DEFAULT 0,

  profile_id UUID REFERENCES health_profiles(id),
  computed_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(profile_id, date)
);
```

### D.6 Detailed Table: medication_interactions (Seed Data)

The system ships with 30+ pre-seeded Indian medication interaction pairs:

| Medication A | Medication B | Severity | Key Risk |
|-------------|-------------|----------|----------|
| warfarin | ibuprofen | severe | Increased bleeding risk |
| warfarin | diclofenac | severe | Increased bleeding risk |
| warfarin | aspirin | severe | Significantly increased bleeding |
| ecosprin | ibuprofen | moderate | Reduced cardioprotective effect |
| ecosprin | diclofenac | moderate | GI bleeding + reduced cardio effect |
| clopidogrel | aspirin | moderate | Dual antiplatelet bleeding risk |
| levothyroxine | calcium | moderate | Reduced thyroid med absorption |
| levothyroxine | iron | moderate | Reduced thyroid med absorption |
| thyronorm | calcium | moderate | Reduced Thyronorm absorption |
| thyronorm | iron | moderate | Reduced Thyronorm absorption |
| thyronorm | pantoprazole | mild | Slight absorption reduction |
| metformin | alcohol | severe | Lactic acidosis risk |
| metformin | vitamin b12 | mild | B12 depletion over time |
| metformin | contrast dye | severe | Nephropathy risk |
| enalapril | potassium | moderate | Hyperkalemia risk |
| ramipril | potassium | moderate | Hyperkalemia risk |
| losartan | potassium | moderate | Hyperkalemia risk |
| atorvastatin | erythromycin | severe | Rhabdomyolysis risk |
| atorvastatin | grapefruit | moderate | Increased statin levels |
| rosuvastatin | antacid | mild | Reduced absorption |
| pantoprazole | clopidogrel | moderate | Reduced antiplatelet effect |
| omeprazole | clopidogrel | severe | Significantly reduced clopidogrel |
| pantoprazole | iron | mild | Reduced iron absorption |
| pantoprazole | calcium | mild | Reduced calcium absorption |
| glimepiride | alcohol | moderate | Unpredictable blood sugar |
| insulin | metformin | mild | Increased hypoglycemia risk |
| paracetamol | alcohol | moderate | Liver damage risk |
| ibuprofen | aspirin | moderate | Reduced cardioprotective effect |
| ciprofloxacin | calcium | moderate | Reduced antibiotic absorption |
| ciprofloxacin | iron | moderate | Reduced antibiotic effectiveness |
| doxycycline | calcium | moderate | Reduced antibiotic absorption |
| doxycycline | iron | moderate | Reduced doxycycline absorption |
| azithromycin | antacid | mild | Reduced absorption if simultaneous |
| calcium | iron | moderate | Mutual absorption inhibition |
| calcium | zinc | mild | Reduced zinc absorption |
| vitamin d | cholestyramine | moderate | Reduced vitamin D absorption |
| vitamin e | warfarin | moderate | Enhanced anticoagulant effect |

---

## Appendix E: Detailed Service Documentation

### E.1 HealthProfileService

**File**: `src/app/core/services/health-profile.service.ts`

Manages multi-profile system. Key members:

```typescript
// Signals
profiles = signal<HealthProfile[]>([]);
activeProfile = signal<HealthProfile | null>(null);
initialized = signal(false);

// Methods
async initialize(): Promise<void>
  // Loads all profiles for current auth user
  // Sets active profile from localStorage or default

switchProfile(profileId: string): void
  // Updates activeProfile signal
  // Saves to localStorage
  // All services pick up new profileId reactively

getProfileId(): string
  // Returns active profile ID (used by all data queries)

async createProfile(data: CreateProfileInput): Promise<HealthProfile>
async updateProfile(id: string, data: Partial<HealthProfile>): Promise<void>
async deleteProfile(id: string): Promise<void>

clear(): void
  // Resets on sign-out
```

### E.2 DiagnosticService

**File**: `src/app/core/services/diagnostic.service.ts`

Orchestrates the diagnosis pipeline. Key methods:

```typescript
async runTriage(medicalRecordId: string): Promise<DiagnosticReport>
  // Calls diagnostic-triage edge function (D1)
  // Creates diagnostic_reports row

async runFullDiagnosis(reportId: string, medicalRecordId: string): Promise<void>
  // Calls run-full-diagnosis edge function (D2)
  // Starts background processing

async pollDiagnosisProgress(reportId: string): Promise<D2Progress>
  // Polls d2_progress column for status updates

async getReport(reportId: string): Promise<DiagnosticReport>
async getReportByRecordId(recordId: string): Promise<DiagnosticReport>
async listReports(): Promise<DiagnosticReport[]>
```

### E.3 TreatmentService

**File**: `src/app/core/services/treatment.service.ts`

Manages treatment plan lifecycle:

```typescript
async generatePlan(diagnosticReportId: string): Promise<TreatmentPlan>
  // Kicks off: tier-assessment → specialist → pharmacologist → synthesis

async getPlan(planId: string): Promise<TreatmentPlan>
async getLatestPlan(): Promise<TreatmentPlan | null>

async acceptItem(planId: string, itemKey: string): Promise<void>
async declineItem(planId: string, itemKey: string, reason: string): Promise<void>
async generateAlternatives(planId: string, findingName: string, originalItem: any, itemType: string, reason: string): Promise<Alternative[]>
async selectAlternative(planId: string, itemKey: string, alternative: any): Promise<void>
async finalizePlan(planId: string): Promise<FinalPlan>
```

### E.4 ScreeningEngineService

**File**: `src/app/core/services/screening-engine.service.ts`

Rule-based screening test recommendation engine:

```typescript
// Core logic: determines which screening tests to recommend
// based on age, sex, medical history, family history, risk factors

generateScreeningPlan(profile: UserProfile): ScreeningTest[]
  // Applies rules:
  // - All adults: CBC, Lipid Profile, Blood Sugar, Thyroid (Tier 1)
  // - Age >40: HbA1c, Kidney Function, Liver Function
  // - Age >50 Male: PSA
  // - Age >40 Female: Mammogram
  // - Family history of diabetes: HbA1c from age 30
  // - Family history of cancer: relevant tumor markers
  // - Smokers: Chest X-ray, Lung function
  // - Diabetics: Kidney function every 6 months
```

### E.5 ChatService Context Assembly

**File**: `src/app/core/services/chat.service.ts`

Builds comprehensive patient context for AI chat. The `sendMessage` method assembles 15+ context sections:

```typescript
async sendMessage(conversationId: string, userMessage: string): Promise<Message> {
  // Build patient context from multiple sources:
  // 5a: User profile (age, sex, measurements, blood type)
  // 5b: Medical conditions (active conditions list)
  // 5c: Current medications (active meds with dosage, frequency)
  // 5d: Recent lab results (last 3 medical records with results)
  // 5e: Health events (last 50 events)
  // 5f: Body composition (latest measurements)
  // 5g: Wearable data (recent heart rate, steps, sleep)
  // 5h: Diary entries (last 7 days summarized)
  // 5i: Screening plan (pending/overdue tests)
  // 5j: Longitudinal trends (biomarker direction indicators)
  // 5k: Diagnostic findings (latest D1/D2 findings)
  // 5l: Treatment plan status (current plan summary)
  // 5m: CGM data (last 14 days glucose metrics)
  // 5n: Cycle tracking data (current phase, recent symptoms)
  // 5o: Medication adherence (adherence rates per med)

  // Send to ai-doctor-chat edge function with full context
}
```

### E.6 HealthScoreService

**File**: `src/app/core/services/health-score.service.ts`

Computes 5-pillar health scores (0-100 each):

```typescript
interface PillarDetail {
  name: string;         // 'Cardiovascular', 'Recovery & Sleep', etc.
  score: number;        // 0-100
  components: MetricComponent[];
  color: string;
  trend: 'up' | 'down' | 'stable';
}

interface MetricComponent {
  name: string;         // 'Total Cholesterol', 'Sleep Hours', etc.
  value: number;
  unit: string;
  score: number;        // 0-100 contribution
  weight: number;       // Importance weight
  status: string;       // 'optimal', 'good', 'fair', 'poor'
}

// Pillar computation:
// 1. Cardiovascular: lipids (TC, LDL, HDL, TG), BP, resting HR, HbA1c
// 2. Recovery & Sleep: sleep hours, sleep quality, HRV (if available)
// 3. Physical Fitness: exercise frequency, duration, steps, activity minutes
// 4. Stress & Mental: stress level, mood scores, diary sentiment
// 5. Body & Metabolic: BMI, body fat%, waist-hip ratio, fasting glucose
//
// Overall = weighted average of 5 pillars
```

### E.7 InAppNotificationService

**File**: `src/app/core/services/in-app-notification.service.ts`

Manages in-app notification system:

```typescript
// Notification types
type NotificationType =
  | 'medication_reminder'     // Time to take medications
  | 'medication_missed'       // Missed medication dose
  | 'diary_reminder'          // Daily diary prompt
  | 'checklist_reminder'      // Incomplete checklist
  | 'report_processed'        // Lab report processing done
  | 'review_needed'           // Medication review needed
  | 'adherence_warning'       // Low adherence alert
  | 'treatment_stale'         // Treatment plan outdated
  | 'achievement_earned';     // New achievement unlocked

// Grouping: notifications grouped by type + date
// Actions: batch log medications, navigate to feature, dismiss
// Browser notifications: optional, with permission request
```

### E.8 Feature Modules Service

**File**: `src/app/core/services/feature-modules.service.ts`

Controls which features are enabled per profile:

```typescript
// Module keys → route mappings
const ROUTE_TO_MODULE: Record<string, string> = {
  '/samsung-health': 'samsung_health',
  '/samsung-import': 'samsung_health',
  '/glucose': 'cgm',
  '/womens-health': 'womens_health',
  '/my-routine': 'routine',
  '/achievements': 'gamification',
  '/insights': 'lifestyle_insights',
};

// Default states (all enabled for new users)
// Stored in user_settings table as JSONB
// Auth guard checks module state before allowing navigation
// Sidebar filters nav items based on module states
```

---

## Appendix F: Specialist Agent Definitions

### F.1 Specialist Types (8 total)

| Type | Name | Focus Areas |
|------|------|-------------|
| `cardiologist` | Cardiovascular Specialist | Lipids, blood pressure, heart rate, cardiac markers, coagulation |
| `endocrinologist` | Endocrine/Metabolic Specialist | Thyroid, diabetes, hormones, HbA1c, insulin resistance |
| `hepatologist` | Liver Specialist | Liver enzymes (AST, ALT, GGT, ALP), bilirubin, albumin, hepatitis |
| `nephrologist` | Kidney Specialist | Creatinine, BUN, eGFR, uric acid, electrolytes, urinalysis |
| `hematologist` | Blood/Hematology Specialist | CBC, hemoglobin, WBC, platelets, iron studies, B12, folate |
| `immunologist` | Immunity Specialist | WBC differential, ESR, CRP, immunoglobulins, autoimmune markers |
| `nutritionist` | Nutrition Specialist | Vitamins (D, B12, B9), minerals (iron, calcium, zinc), albumin |
| `pharmacologist` | Drug Interaction Specialist | Medication-lab interactions, drug-drug interactions, dosage safety |

### F.2 Specialist Output Schema

Each specialist produces:

```json
{
  "specialist_type": "cardiologist",
  "findings": [
    {
      "finding": "Elevated LDL Cholesterol",
      "category": "lipids",
      "severity": "moderate",
      "current_value": "165",
      "unit": "mg/dL",
      "reference_range": "< 100 (optimal)",
      "clinical_significance": "Description of clinical importance",
      "possible_causes": ["Diet high in saturated fats", "Genetic factors"],
      "recommendations": ["Reduce saturated fat intake", "Consider statin therapy"],
      "urgency": "soon",
      "confidence": 0.92
    }
  ],
  "overall_assessment": "Summary of findings in this domain",
  "cross_references": ["Related findings from other specialists"]
}
```

### F.3 CMO Synthesis Output Schema

The CMO (Chief Medical Officer) synthesizes all specialist findings:

```json
{
  "priority_findings": [
    {
      "finding": "string",
      "severity": "mild|moderate|significant|critical",
      "urgency": "routine|soon|urgent|emergency",
      "specialists_involved": ["cardiologist", "endocrinologist"],
      "consensus_level": "unanimous|majority|split",
      "actionable_steps": ["string"]
    }
  ],
  "overall_health_assessment": "string",
  "immediate_actions": ["string"],
  "follow_up_tests": ["string"],
  "lifestyle_recommendations": ["string"],
  "medication_review_notes": "string",
  "disclaimer": "string"
}
```

---

## Appendix G: Voting Engine & Consensus Mechanism

### G.1 Voting Engine Flow

```
runVotingRound(systemPrompt, userPrompt, parseFunc, consensusFunc, options)
  │
  ├── Select models (1-3 based on config)
  ├── Execute in parallel with per-model timeout
  ├── Parse each response via parseFunc
  ├── Filter successful responses
  ├── If 1 success: use directly (no voting needed)
  ├── If 2+ successes: call consensusFunc
  └── Return: { consensus, individual_responses, total_cost }
```

### G.2 Consensus Building

When multiple models respond, `buildSpecialistConsensus` merges findings:

1. **Deduplication**: Match findings by name similarity (Levenshtein/fuzzy)
2. **Confidence Scoring**: Higher confidence when multiple models agree
3. **Severity Escalation**: If any model flags a finding as critical, it stays critical
4. **Merge Strategy**: Union of unique findings, intersection for confidence boost

### G.3 Cost Tracking

Every AI call tracks:
- `prompt_tokens`: Input token count
- `completion_tokens`: Output token count
- `cost_estimate`: USD cost (calculated from model pricing table)
- `latency_ms`: Round-trip time
- `was_retried`: Whether this was a retry attempt

Audit log stored in `voting_audit_log` table for every specialist call.

---

## Appendix H: CSS Design System Details

### H.1 Tailwind v4 Configuration

The project uses Tailwind CSS v4 with the `@theme` directive in `src/styles.css`:

```css
@import "tailwindcss";

@theme {
  --color-primary-50: #eff6ff;
  --color-primary-100: #dbeafe;
  /* ... through primary-950 */

  --color-accent-50: #f0fdf4;
  /* ... through accent-700 */

  --color-warning-50: #fffbeb;
  /* ... through warning-800 */

  --color-danger-50: #fef2f2;
  /* ... through danger-800 */

  --font-sans: 'DM Sans', 'Inter', system-ui, -apple-system, sans-serif;
}
```

### H.2 Common UI Patterns

**Card Pattern**:
```html
<div class="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
  <!-- Card content -->
</div>
```

**Status Badge Pattern**:
```html
<span class="px-2 py-0.5 rounded-full text-xs font-semibold
  bg-green-50 text-green-700">  <!-- normal -->
  bg-amber-50 text-amber-700">  <!-- borderline -->
  bg-red-50 text-red-700">      <!-- critical -->
```

**Loading Skeleton Pattern**:
```html
<div class="animate-pulse space-y-3">
  <div class="h-4 bg-gray-200 rounded w-3/4"></div>
  <div class="h-4 bg-gray-200 rounded w-1/2"></div>
</div>
```

**Empty State Pattern**:
```html
<div class="text-center py-12">
  <div class="text-4xl mb-3">📋</div>
  <div class="text-gray-500 font-medium">No data yet</div>
  <div class="text-gray-400 text-sm mt-1">Description of how to add data</div>
</div>
```

### H.3 Responsive Breakpoints

| Breakpoint | Width | Usage |
|-----------|-------|-------|
| Default | <640px | Mobile-first base styles |
| `sm:` | ≥640px | Small tablets |
| `md:` | ≥768px | Tablets |
| `lg:` | ≥1024px | Desktop (sidebar visible) |
| `xl:` | ≥1280px | Large desktop |

**Key breakpoint behavior:**
- `<1024px`: Sidebar hidden, bottom nav shown, hamburger menu
- `≥1024px`: Sidebar visible, bottom nav hidden, full header

### H.4 Animation Classes

```css
/* Defined in styles.css */
@keyframes fade-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}

.animate-fade-in {
  animation: fade-in 0.3s ease-out;
}
```

---

## Appendix I: Supabase Database Functions & Triggers

### I.1 Triggers

| Trigger | Table | Function | Purpose |
|---------|-------|----------|---------|
| `update_user_profiles_updated_at` | user_profiles | `update_updated_at_column()` | Auto-update `updated_at` |
| `update_lifestyle_updated_at` | lifestyle | `update_updated_at_column()` | Auto-update `updated_at` |
| `update_womens_health_updated_at` | womens_health | `update_updated_at_column()` | Auto-update `updated_at` |
| `update_medical_records_updated_at` | medical_records | `update_updated_at_column()` | Auto-update `updated_at` |
| `update_conversations_updated_at` | conversations | `update_updated_at_column()` | Auto-update `updated_at` |
| `update_diagnostic_reports_updated_at` | diagnostic_reports | `update_updated_at_column()` | Auto-update `updated_at` |
| `set_medications_tracker_updated_at` | medications_tracker | `update_medications_tracker_updated_at()` | Auto-update `updated_at` |
| `trigger_lifestyle_diary_updated_at` | lifestyle_diary | `update_lifestyle_diary_updated_at()` | Auto-update `updated_at` |
| `trigger_health_profiles_updated_at` | health_profiles | `update_health_profiles_updated_at()` | Auto-update `updated_at` |
| `on_auth_user_created` | auth.users | `create_default_health_profile()` | Auto-create "Self" profile on signup |

### I.2 Database Functions

```sql
-- Generic updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Auto-create default health profile for new users
CREATE OR REPLACE FUNCTION create_default_health_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.health_profiles (auth_user_id, name, relationship, is_default, avatar_emoji, color)
  VALUES (NEW.id, 'Self', 'self', true, '👤', '#3b82f6')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### I.3 Key Indexes

| Table | Index | Columns | Purpose |
|-------|-------|---------|---------|
| medical_records | idx_medical_records_user_id | user_id | User lookup |
| medical_records | idx_medical_records_user_report_date | user_id, report_date DESC | Chronological listing |
| medical_record_results | idx_medical_record_results_record_id | medical_record_id | Results per record |
| medical_record_results | idx_medical_record_results_test_name | test_name_standardized | Biomarker search |
| diagnostic_reports | idx_diagnostic_reports_user_urgency | user_id, urgency_level | Filter by urgency |
| medications_tracker | idx_medications_tracker_status | user_id, status | Active meds query |
| lifestyle_diary | idx_diary_user_date | user_id, date DESC | Diary by date |
| lifestyle_diary | idx_diary_search | GIN(to_tsvector('english', raw_text)) | Full-text search |
| conversations | idx_conversations_user_updated | user_id, updated_at DESC | Recent chats |
| health_profiles | idx_health_profiles_default | auth_user_id (WHERE is_default) | Default profile lookup |

---

## Appendix J: Frontend Model Interfaces (Key Types)

### J.1 DiagnosticReport

```typescript
interface DiagnosticReport {
  id: string;
  user_id: string;
  medical_record_id: string;
  status: 'processing' | 'completed' | 'failed';
  urgency_level: 'routine' | 'soon' | 'urgent' | 'emergency';
  findings: DiagnosticFinding[];
  summary: string;
  recommended_tests: string[];
  recommended_actions: string[];
  // D2 fields
  d2_status: string;
  d2_specialist_findings: SpecialistFinding[];
  d2_pharmacologist_review: any;
  d2_cmo_synthesis: CMOSynthesis;
  d2_progress: D2Progress;
  d2_total_cost: number;
  d2_models_used: string[];
  profile_id: string;
  created_at: string;
}

interface DiagnosticFinding {
  finding: string;
  category: string;
  severity: 'mild' | 'moderate' | 'significant' | 'critical';
  test_name: string;
  observed_value: string;
  reference_range: string;
  clinical_significance: string;
  possible_causes: string[];
  recommendations: string[];
  urgency: string;
}
```

### J.2 TreatmentPlan

```typescript
interface TreatmentPlan {
  id: string;
  user_id: string;
  diagnostic_report_id: string;
  status: string;
  tier_assessments: TierAssessment[];
  specialist_recommendations: any[];
  pharmacologist_review: any;
  final_plan: FinalPlan;
  total_cost: number;
  review_status: 'pending' | 'in_review' | 'finalized';
  finalized_plan: FinalPlan | null;
  profile_id: string;
}

interface TierAssessment {
  finding: string;
  tier: 1 | 2 | 3;
  current_value: string;
  unit: string;
  normal_range: string;
  severity: string;
}

interface FinalPlan {
  findings: {
    finding_name: string;
    tier: number;
    lifestyle_changes: LifestyleItem[];
    supplements: SupplementItem[];
    medications: MedicationItem[];
  }[];
}
```

### J.3 HealthProfile

```typescript
interface HealthProfile {
  id: string;
  auth_user_id: string;
  name: string;
  relationship: ProfileRelationship;
  date_of_birth: string | null;
  age: number | null;
  gender: string | null;
  blood_type: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  avatar_emoji: string;
  color: string;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
  // UI-only
  cycle_tracking_enabled?: boolean;
}

type ProfileRelationship = 'self' | 'spouse' | 'parent' | 'child' | 'sibling' | 'grandparent' | 'friend' | 'other';

const RELATIONSHIP_LABELS: Record<ProfileRelationship, string> = {
  self: 'Self',
  spouse: 'Spouse',
  parent: 'Parent',
  child: 'Child',
  sibling: 'Sibling',
  grandparent: 'Grandparent',
  friend: 'Friend',
  other: 'Other',
};
```

---

## Appendix K: Deployment Procedures

### K.1 Frontend Deployment

```bash
# 1. Build production bundle
ng build --configuration production

# 2. Deploy to Firebase Hosting
firebase deploy --only hosting

# Verifies: dist/healthguard/browser/ exists
# Uses: SPA rewrite (all routes → index.html)
# Cache: no-cache for HTML, 1-year immutable for hashed assets
```

### K.2 Edge Function Deployment

```bash
# Deploy single function
supabase functions deploy <function-name> --no-verify-jwt

# Deploy all functions
supabase functions deploy --no-verify-jwt

# Note: --no-verify-jwt means JWT verification is handled
# within the function code, not by the Supabase gateway
```

### K.3 Database Migration

```bash
# Apply a migration
supabase db execute < supabase/migrations/<filename>.sql

# Or via Supabase Dashboard SQL Editor
# Copy migration SQL and execute manually
```

### K.4 Environment Setup for New Developer

```bash
# 1. Clone repository
git clone <repo-url>
cd healthguard

# 2. Install dependencies
npm install

# 3. Configure environment
# Edit src/app/environments/environment.ts with Supabase credentials

# 4. Start development server
ng serve

# 5. Open http://localhost:4200
```

---

## Appendix L: Additional Table Schemas (Detailed)

### L.1 voting_audit_log (Migration 017)

AI model voting record for multi-agent consensus decisions.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| diagnostic_report_id | UUID FK | → diagnostic_reports(id) ON DELETE CASCADE |
| specialist_type | TEXT | Which specialist agent ran |
| model_id | TEXT | OpenRouter model identifier |
| raw_response | TEXT | Full raw AI response text |
| parsed_response | JSONB | Parsed/structured output |
| success | BOOLEAN | Whether the call succeeded |
| error_message | TEXT | Error detail if failed |
| latency_ms | INT | Round-trip time in milliseconds |
| prompt_tokens | INT | Input token count |
| completion_tokens | INT | Output token count |
| cost_estimate | NUMERIC(10,6) | Estimated cost in USD |
| created_at | TIMESTAMPTZ | Defaults to now() |

**RLS:** Service-role only (no user policies). This is internal audit data.

**Indexes:**
- `idx_voting_audit_report_specialist` on `(diagnostic_report_id, specialist_type)`

---

### L.2 diagnostic_feedback (Migration 017)

User feedback on AI diagnostic reports for quality tracking.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users(id) ON DELETE CASCADE |
| diagnostic_report_id | UUID FK | → diagnostic_reports(id) ON DELETE CASCADE |
| rating | INT | 1-5 star rating (CHECK constraint) |
| helpful | BOOLEAN | Binary helpful/not helpful |
| feedback_text | TEXT | Free-form feedback |
| feedback_category | TEXT | CHECK: 'accurate', 'inaccurate', 'helpful', 'confusing', 'missing_info', 'other' |
| created_at | TIMESTAMPTZ | Defaults to now() |
| profile_id | UUID FK | Added by migration 029 for multi-profile |

**RLS Policies:**
- "Users can view own feedback" — SELECT WHERE auth.uid() = user_id
- "Users can insert own feedback" — INSERT WITH CHECK auth.uid() = user_id

**Indexes:**
- `idx_diagnostic_feedback_report` on `(diagnostic_report_id)`
- `idx_diagnostic_feedback_user` on `(user_id)`
- `idx_diagnostic_feedback_profile` on `(profile_id)` (added by 029)

---

### L.3 checklist_items (Migration 024)

Template items for the daily action checklist, sourced from treatment plans or custom user entries.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users(id) ON DELETE CASCADE |
| treatment_plan_id | UUID FK | → treatment_plans(id) ON DELETE SET NULL |
| title | TEXT | Item title (required) |
| description | TEXT | Optional longer description |
| category | TEXT | CHECK: 'supplement', 'medication', 'lifestyle', 'diet', 'exercise', 'sleep', 'custom' |
| time_slot | TEXT | CHECK: 'morning', 'midday', 'evening', 'night', 'anytime' |
| suggested_time | TIME | Specific suggested time |
| source | TEXT | CHECK: 'treatment_plan', 'custom' (default: 'treatment_plan') |
| source_finding | TEXT | Which finding/test result this relates to |
| source_item_type | TEXT | Supplement, medication, lifestyle, etc. |
| icon | TEXT | Display icon identifier |
| sort_order | INTEGER | Ordering within time slot (default: 0) |
| is_active | BOOLEAN | Active/archived (default: true) |
| created_at | TIMESTAMPTZ | Defaults to NOW() |
| updated_at | TIMESTAMPTZ | Auto-updated via trigger |

**RLS:** "Users manage own checklist items" — ALL WHERE auth.uid() = user_id

**Indexes:**
- `idx_checklist_items_user` on `(user_id, is_active)`

**Trigger:** `trigger_checklist_items_updated_at` BEFORE UPDATE → sets updated_at = now()

---

### L.4 checklist_daily (Migration 024)

Daily check-off records for each checklist item.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users(id) ON DELETE CASCADE |
| item_id | UUID FK | → checklist_items(id) ON DELETE CASCADE |
| date | DATE | Check-off date (default: CURRENT_DATE) |
| is_completed | BOOLEAN | Whether checked off (default: false) |
| completed_at | TIMESTAMPTZ | When marked complete |
| note | TEXT | Optional note |
| created_at | TIMESTAMPTZ | Defaults to NOW() |

**Constraints:** UNIQUE(item_id, date) — one check per item per day

**RLS:** "Users manage own daily checks" — ALL WHERE auth.uid() = user_id

**Indexes:**
- `idx_checklist_daily_user_date` on `(user_id, date DESC)`
- `idx_checklist_daily_item` on `(item_id, date DESC)`

---

### L.5 checklist_adherence (Migration 024)

Aggregated adherence summary per day with category and time-slot breakdowns.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users(id) ON DELETE CASCADE |
| date | DATE | Summary date |
| total_items | INTEGER | Total checklist items for the day |
| completed_items | INTEGER | Items completed |
| adherence_pct | NUMERIC | Completion percentage |
| supplement_total / supplement_completed | INTEGER | Supplement category breakdown |
| lifestyle_total / lifestyle_completed | INTEGER | Lifestyle category breakdown |
| exercise_total / exercise_completed | INTEGER | Exercise category breakdown |
| diet_total / diet_completed | INTEGER | Diet category breakdown |
| sleep_total / sleep_completed | INTEGER | Sleep category breakdown |
| morning_total / morning_completed | INTEGER | Morning time-slot breakdown |
| midday_total / midday_completed | INTEGER | Midday time-slot breakdown |
| evening_total / evening_completed | INTEGER | Evening time-slot breakdown |
| night_total / night_completed | INTEGER | Night time-slot breakdown |
| streak_days | INTEGER | Consecutive days with activity |
| computed_at | TIMESTAMPTZ | When this summary was last computed |

**Constraints:** UNIQUE(user_id, date)

**RLS:** "Users manage own adherence" — ALL WHERE auth.uid() = user_id

**Indexes:**
- `idx_adherence_user_date` on `(user_id, date DESC)`

---

### L.6 test_catalog (Migration 005)

Shared reference data for all blood test types. No user-specific data — public read access.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| standardized_name | TEXT | UNIQUE canonical name (e.g., "Hemoglobin") |
| aliases | JSONB | Array of alternative names (e.g., ["Hb", "HGB"]) |
| category | TEXT | Test category: 'Complete Blood Count', 'Liver Function', 'Kidney Function', 'Lipid Profile', 'Blood Sugar', 'Thyroid', 'Vitamins', 'Cardiac Markers', 'Hormones', 'Inflammatory Markers', 'Infectious Disease', 'Urine Analysis', 'Other' |
| related_tests | JSONB | Array of related test names for cross-referencing |
| interpretation_context | JSONB | High/low interpretation notes with conditions |
| unit | TEXT | Measurement unit (e.g., "g/dL", "mg/dL") |
| reference_range | JSONB | Normal ranges: `{"male": {"low": N, "high": N}, "female": {...}}` or `{"default": {...}}` |
| conditions_affected_by | JSONB | Array of medical conditions that affect this test |
| created_at | TIMESTAMPTZ | Defaults to NOW() |

**RLS:** "test_catalog_read_all" — SELECT USING (true) — public read

**Seed Data:** 60+ Indian lab tests across 13 categories including CBC (16 tests), Liver Function (10), Kidney Function (8), Lipid Profile (7), Blood Sugar (5), Thyroid (5), Vitamins/Iron (7), Cardiac Markers (6), Hormones (10), Inflammatory (2), Infectious Disease (4), Urine (4), Other (2)

**Linked to:** `medical_record_results.test_catalog_id` FK for mapping extracted values to canonical tests

---

### L.7 medication_adherence (Migration 031)

Per-medication daily taken/missed/skipped tracking.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users(id) ON DELETE CASCADE |
| profile_id | UUID | Required, for multi-profile isolation |
| medication_id | UUID FK | → medications_tracker(id) ON DELETE CASCADE |
| date | DATE | Adherence date |
| slot | TEXT | Time slot: 'morning', 'afternoon', 'evening', 'night', 'default' |
| status | TEXT | CHECK: 'taken', 'missed', 'skipped' |
| taken_at | TIMESTAMPTZ | When actually taken |
| skip_reason | TEXT | 'forgot', 'side_effects', 'not_needed', 'ran_out', 'doctor_advised', 'other' |
| notes | TEXT | Free-form notes |
| source | TEXT | CHECK: 'manual', 'checklist', 'diary', 'auto' (default: 'manual') |
| created_at | TIMESTAMPTZ | Defaults to now() |
| updated_at | TIMESTAMPTZ | Auto-updated via trigger |

**Constraints:** UNIQUE(medication_id, date, slot) — one entry per med per day per slot

**RLS:** Separate SELECT, INSERT, UPDATE, DELETE policies — all WHERE auth.uid() = user_id

**Indexes:**
- `idx_med_adherence_user` on `(user_id)`
- `idx_med_adherence_profile` on `(user_id, profile_id)`
- `idx_med_adherence_med_date` on `(medication_id, date DESC)`
- `idx_med_adherence_user_date` on `(user_id, profile_id, date DESC)`

---

### L.8 medication_incidents (Migration 031)

Side effects, adverse reactions, and medication incident reporting.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users(id) ON DELETE CASCADE |
| profile_id | UUID | Required, for multi-profile isolation |
| medication_id | UUID FK | → medications_tracker(id) ON DELETE CASCADE |
| incident_type | TEXT | CHECK: 'side_effect', 'adverse_reaction', 'allergy', 'ineffective', 'interaction', 'other' |
| severity | TEXT | CHECK: 'mild', 'moderate', 'severe', 'emergency' (default: 'mild') |
| description | TEXT | Required description of the incident |
| symptoms | TEXT[] | Array of symptom keywords |
| occurred_at | TIMESTAMPTZ | When incident happened |
| duration_hours | NUMERIC(5,1) | Duration in hours |
| action_taken | TEXT | 'continued', 'reduced_dose', 'stopped', 'consulted_doctor', 'went_to_er' |
| resolved | BOOLEAN | Whether resolved (default: false) |
| resolved_at | TIMESTAMPTZ | When resolved |
| doctor_informed | BOOLEAN | Whether doctor was informed (default: false) |
| notes | TEXT | Additional notes |
| created_at | TIMESTAMPTZ | Defaults to now() |
| updated_at | TIMESTAMPTZ | Auto-updated via trigger |

**RLS:** Separate SELECT, INSERT, UPDATE, DELETE policies — all WHERE auth.uid() = user_id

**Indexes:**
- `idx_med_incidents_user` on `(user_id)`
- `idx_med_incidents_profile` on `(user_id, profile_id)`
- `idx_med_incidents_med` on `(medication_id)`
- `idx_med_incidents_unresolved` PARTIAL on `(user_id, profile_id, resolved) WHERE resolved = false`

---

### L.9 notifications (Migration 035)

In-app notification center with grouping, batch actions, and priority levels.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users(id) |
| profile_id | UUID FK | → health_profiles(id) |
| type | TEXT | Notification type: 'medication_reminder', 'medication_missed', 'diary_reminder', 'checklist_reminder', 'report_processed', 'review_needed', 'adherence_warning', 'abnormal_value', 'treatment_stale' |
| title | TEXT | Notification title (required) |
| message | TEXT | Notification body |
| icon | TEXT | Display icon |
| group_key | TEXT | For grouping related notifications |
| group_date | DATE | Group by date |
| action_type | TEXT | Action to trigger when tapped |
| action_data | JSONB | Parameters for the action |
| read | BOOLEAN | Read status (default: false) |
| dismissed | BOOLEAN | Dismissed status (default: false) |
| acted_on | BOOLEAN | Whether action was taken (default: false) |
| priority | TEXT | CHECK: 'low', 'normal', 'high', 'urgent' (default: 'normal') |
| expires_at | TIMESTAMPTZ | When notification expires |
| created_at | TIMESTAMPTZ | Defaults to NOW() |
| updated_at | TIMESTAMPTZ | Auto-updated via trigger |

**RLS:** "Users can manage own notifications" — ALL WHERE auth.uid() = user_id

**Indexes:**
- `idx_notifications_user` on `(user_id)`
- `idx_notifications_profile` on `(profile_id, created_at DESC)`
- `idx_notifications_unread` PARTIAL on `(profile_id, read, dismissed) WHERE read = false AND dismissed = false`
- `idx_notifications_group` on `(profile_id, group_key)`
- `idx_notifications_type_date` on `(profile_id, type, group_date)`

**Also adds** `notification_preferences` JSONB column to `user_settings` table with per-type toggle defaults.

---

### L.10 health_insights (Migration 20260215130000)

AI-generated health insights stored separately from health scores for persistence across recomputes.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| profile_id | UUID FK | → health_profiles(id) ON DELETE CASCADE |
| generated_at | TIMESTAMPTZ | When insight was generated |
| insight_type | TEXT | 'weekly', 'daily', 'alert' (default: 'weekly') |
| insights | JSONB | The actual AI-generated insights data |
| health_score_id | UUID FK | → health_scores(id) ON DELETE SET NULL |
| model_used | TEXT | Which AI model generated this |
| prompt_tokens | INTEGER | Input token count |
| completion_tokens | INTEGER | Output token count |
| cost_usd | NUMERIC(10,6) | Cost in USD |
| created_at | TIMESTAMPTZ | Defaults to NOW() |

**RLS:** "Users manage own health insights" — ALL WHERE profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid())

**Indexes:**
- `idx_health_insights_profile` on `(profile_id, generated_at DESC)`
- `idx_health_insights_type` on `(profile_id, insight_type, generated_at DESC)`

---

### L.11 user_settings (Migration 028)

User preferences for voice, dashboard, diary, notifications, and units.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users UNIQUE |
| voice_language | TEXT | CHECK: 'en', 'hi', 'hinglish' (default: 'en') |
| tts_voice_id | TEXT | Text-to-speech voice selection |
| tts_speed | NUMERIC | TTS playback speed (default: 1.0) |
| stt_language | TEXT | Speech-to-text language (default: 'en') |
| dashboard_widgets | JSONB | Toggle visibility of dashboard widgets |
| diary_default_input | TEXT | CHECK: 'text', 'voice', 'photo' (default: 'text') |
| diary_reminder_time | TEXT | Preferred diary reminder time |
| notifications_enabled | BOOLEAN | Global notification toggle (default: true) |
| checklist_reminder_times | JSONB | Array of reminder times (default: ["08:00", "13:00", "20:00"]) |
| units_weight | TEXT | CHECK: 'kg', 'lbs' (default: 'kg') |
| units_height | TEXT | CHECK: 'cm', 'ft_in' (default: 'cm') |
| notification_preferences | JSONB | Per-type notification toggles (added by migration 035) |
| created_at | TIMESTAMPTZ | Defaults to NOW() |
| updated_at | TIMESTAMPTZ | Auto-updated via trigger |

**RLS:** "Users manage own settings" — ALL WHERE auth.uid() = user_id

### L.12 user_api_keys (Migration 028)

User-provided API keys for external services with testing/validation support.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | gen_random_uuid() |
| user_id | UUID FK | → auth.users |
| key_name | TEXT | CHECK: 'openrouter', 'deepgram', 'elevenlabs' |
| key_value | TEXT | The encrypted/stored key value |
| is_active | BOOLEAN | Whether key is active (default: true) |
| last_tested_at | TIMESTAMPTZ | When key was last validated |
| last_test_result | TEXT | CHECK: 'success', 'failed', 'untested' |
| last_test_error | TEXT | Error message from last test |
| created_at | TIMESTAMPTZ | Defaults to NOW() |
| updated_at | TIMESTAMPTZ | Auto-updated via trigger |

**Constraints:** UNIQUE(user_id, key_name) — one key per service per user

**RLS:** "Users manage own API keys" — ALL WHERE auth.uid() = user_id

---

## Appendix M: AI Context Builder Architecture

### M.1 buildFullPatientBodyContext — Master Assembler

**File:** `supabase/functions/_shared/build-patient-context.ts`

The master function that assembles complete patient context for AI prompts. It runs 10 builder functions in parallel via `Promise.all()`:

```
buildFullPatientBodyContext(supabaseAdmin, userId, profileId) → Promise<string>
  ├── buildBodyCompSection()        → Body composition (weight, BMI, body fat, visceral fat, muscle mass, segmental analysis)
  ├── buildWearableSection()        → Wearable data (heart rate, steps, sleep, SpO2, HRV, stress)
  ├── buildLifestyleSection()       → Lifestyle diary (recent entries, patterns, mood, energy)
  ├── buildAdherenceSection()       → Checklist adherence (completion rates, streaks, category breakdowns)
  ├── buildMedicationAdherenceSection() → Medication adherence (taken/missed/skipped, side effects)
  ├── buildBiomarkerTrendSection()  → Biomarker trends (historical values, direction of change)
  ├── buildCGMSection()             → Continuous glucose monitoring data (if available)
  ├── buildCycleSection()           → Women's health cycle data (if available)
  ├── buildAllergyFamilySurgicalSection() → Allergies, family history, surgical history
  └── buildHealthScoreTrendSection()    → Health score trends over time
```

**Output:** All non-empty sections concatenated with double newlines. Each section starts with a `## SECTION_NAME` markdown heading followed by structured data lines.

### M.2 Context Builder Coverage Matrix

| Builder Function | DB Tables Queried | Data Scope | Failure Handling |
|-----------------|-------------------|------------|------------------|
| buildBodyCompSection | body_composition | Latest entry | Returns "" if no data |
| buildWearableSection | wearable_data | 7-day window | Returns "" if no data |
| buildLifestyleSection | lifestyle_diary, lifestyle_daily_summary | 14-day window | Returns "" if no data |
| buildAdherenceSection | checklist_adherence | 14-day window | Returns "" if no data |
| buildMedicationAdherenceSection | medication_adherence, medications_tracker | 14-day window | Returns "" if no data |
| buildBiomarkerTrendSection | medical_record_results, test_catalog | Last 5 values per test | Returns "" if no data |
| buildCGMSection | cgm_readings | 24-hour window | .catch(() => "") |
| buildCycleSection | cycle_periods, cycle_symptoms | Current/recent cycle | .catch(() => "") |
| buildAllergyFamilySurgicalSection | allergies, family_members, family_conditions, surgical_history | All records | .catch(() => "") |
| buildHealthScoreTrendSection | health_scores | Last 10 scores | .catch(() => "") |

### M.3 Edge Functions Using buildFullPatientBodyContext

| Edge Function | Purpose |
|--------------|---------|
| ai-doctor-chat | Chat context for all AI doctor responses |
| ai-health-summary | Dashboard health summary generation |
| run-full-diagnosis (D1) | Initial diagnostic triage context |
| run-specialist-batch (D2) | Multi-specialist analysis context |
| run-cmo-synthesis (D2) | CMO final synthesis context |
| run-pharmacologist (D2) | Drug interaction review context |
| generate-treatment-alternative | Alternative recommendation context |
| run-tier-assessment | Treatment tier assessment context |
| run-treatment-specialist | Treatment specialist recommendation context |
| run-treatment-synthesis | Final treatment plan synthesis context |
| generate-checklist | Daily checklist generation context |
| analyze-trends | Longitudinal trend analysis context |
| generate-health-insights | Health score insight generation context |
| generate-lifestyle-insights | Lifestyle pattern analysis context |

---

## Appendix N: Complete Migration History

### N.1 All Migrations (Chronological)

| # | File | Tables/Changes |
|---|------|---------------|
| 001 | health_profile | user_profiles, medical_conditions, surgical_history, family_members, family_conditions, lifestyle, womens_health, medications, allergies |
| 002 | screening_plans | screening_plans, screening_test_results |
| 003 | chat | conversations, messages |
| 004 | medical_records | medical_records, medical_record_results + storage bucket |
| 005 | test_catalog | test_catalog (60+ seeded tests) + FK on medical_record_results |
| 006 | manual_entries | Adds manual_value, manual_unit, is_manual to medical_record_results |
| 007 | enhanced_catalog | Extends test_catalog with additional tests |
| 008 | good_excellent_zero_ideal | Extends status classifications |
| 009 | qualitative_mappings | ai_validation_log, qualitative test support |
| 010 | health_events | health_events table |
| 011 | medications_tracker | medications_tracker, medication_interactions (30+ seeded) |
| 012 | medication_tips | medication_tips lookup table |
| 013 | medicines_database | medicines table (comprehensive Indian drug database) |
| 013a | medicines_table_only | Alternate medicines creation |
| 014 | medicines_tracker_link | Links medications_tracker to medicines |
| 015 | diagnostic_knowledge_bases | body_system_relationships, supplement_interactions |
| 016 | diagnostic_reports | diagnostic_reports table |
| 017 | d2_specialist_agents | voting_audit_log, diagnostic_feedback + D2 columns |
| 018 | expand_knowledge_bases | body_comp_references, additional knowledge |
| 019 | chat_voice_camera | Voice/camera columns on conversations, messages |
| 020 | treatment_negotiation | treatment_plans + negotiation columns |
| 020a | fix_status_check | Patch for treatment item status constraint |
| 021 | body_composition | body_composition table |
| 022 | research_module | research_papers, research_sessions |
| 023 | lifestyle_diary | lifestyle_diary, lifestyle_daily_summary |
| 024 | daily_checklist | checklist_items, checklist_daily, checklist_adherence |
| 025 | checklist_patch_fixes | Patches for checklist tables |
| 026 | longitudinal_analysis | longitudinal_reports, longitudinal_report_tests |
| 027 | health_image_captures | health_image_captures table |
| 028 | user_settings_api_keys | user_settings, user_api_keys |
| 029 | multi_profile | health_profiles + profile_id on 32 tables + data migration |
| 030 | biomarker_unit_tracking | Biomarker unit normalization columns |
| 031 | medication_adherence | medication_adherence, medication_incidents |
| 032 | fix_medication_category | Constraint fix for medication categories |
| 033 | medication_reviews | medication_review tables |
| 034 | onboarding | Onboarding flow tables |
| 035 | notifications | notifications table + notification_preferences |
| 036 | lifestyle_patterns | Lifestyle pattern analysis tables |
| 037 | gamification | Gamification/achievement tables |
| 038 | quick_tap_patterns | Quick-tap logging patterns |
| 039 | ai_configuration | AI model configuration table |
| 040 | samsung_health_tables | Samsung Health data import tables |
| 041 | samsung_health_add_columns | Additional Samsung Health columns |

**Timestamp-based migrations (applied after numbered series):**

| Timestamp | Purpose |
|-----------|---------|
| 20260207180001 | Fix reference ranges and status classification |
| 20260207180002 | Medicines self-growing database |
| 20260207180003 | Medicine database and enrichment |
| 20260212175849 | Backfill profile_id on existing data |
| 20260215120000 | Health score tables |
| 20260215130000 | Health insights |
| 20260215140000 | Fix adherence source constraint |
| 20260215150000 | Women's health cycle tracking |
| 20260215180000 | Fix women's health columns |
| 20260215190000 | Fix user_profiles columns |
| 20260216 (3 files) | Screening plan enhancements, test catalog expansion, chat attachments bucket |
| 20260217120000 | Diary redesign |

### N.2 Migration 029 Impact — Multi-Profile System

Migration 029 was the most impactful single migration, adding the multi-profile architecture:

**New table:** `health_profiles`
- Links auth users to one or more profiles (family members)
- `is_default` flag marks the primary profile
- `relationship` field: 'self', 'spouse', 'child', 'parent', 'sibling', 'other'
- `color` field for visual differentiation in UI

**32 tables received `profile_id` column:**
- user_profiles, medical_conditions, surgical_history, family_members, family_conditions
- lifestyle, womens_health, medications, allergies
- screening_plans, screening_test_results
- conversations, messages
- medical_records, medical_record_results
- health_events, medications_tracker, medication_interactions
- diagnostic_reports, diagnostic_feedback
- treatment_plans
- body_composition, lifestyle_diary, lifestyle_daily_summary
- checklist_items, checklist_daily, checklist_adherence
- research_sessions, research_papers
- longitudinal_reports, health_image_captures

**Data migration:** Backfill script creates default `health_profiles` entry for each existing auth user, then updates all 32 tables to set `profile_id` from the default profile.

### N.3 Naming Conventions

- **Numbered migrations (001-041):** Original development sequence
- **Timestamp migrations (2026MMDD...):** Post-production hotfixes and feature patches
- **Tables:** `snake_case` (e.g., `medical_record_results`, `treatment_plans`)
- **Indexes:** `idx_{table}_{columns}` (e.g., `idx_med_adherence_user_date`)
- **RLS policies:** Descriptive English strings (e.g., "Users manage own settings")
- **Triggers:** `update_{table}_updated_at` or `set_{table}_updated_at`

---

## Appendix O: Error Handling Patterns

### O.1 Edge Function Error Pattern

All edge functions follow a consistent error handling structure:

```typescript
// Standard CORS helpers (in every edge function)
function corsJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function corsError(message: string, status = 500): Response {
  return corsJson({ error: message }, status);
}

// Main handler pattern
Deno.serve(async (req: Request) => {
  // 1. CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  try {
    // 2. Validate inputs
    const body = await req.json();
    if (!body.required_field) return corsError("Missing field", 400);

    // 3. Business logic
    const result = await doWork(body);

    // 4. Return success
    return corsJson({ success: true, data: result });
  } catch (err) {
    // 5. Catch-all error
    console.error("[function-name] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});
```

### O.2 AI Call Error Handling (OpenRouter)

```typescript
// callOpenRouter returns { success, content, error, ... }
const result = await callOpenRouter({
  model: MODEL_ID,
  messages: [...],
  temperature: 0.3,
  max_tokens: 4000,
  timeout_ms: 60_000,  // Per-function timeout
});

if (result.success && result.content) {
  const parsed = extractJSON<ExpectedType>(result.content);
  if (!parsed) {
    // JSON parsing failure — AI returned non-JSON
    return corsError("Failed to parse AI response", 500);
  }
  // Use parsed data...
} else {
  // API call failure (timeout, rate limit, model error)
  return corsError(`AI call failed: ${result.error}`, 500);
}
```

### O.3 Frontend Service Error Pattern

Angular services follow a defensive pattern with Supabase:

```typescript
// Service method pattern
async loadData(): Promise<void> {
  try {
    const { data, error } = await this.supabase
      .from('table')
      .select('*')
      .eq('profile_id', this.profileId);

    if (error) throw error;
    this.dataSignal.set(data ?? []);
  } catch (err) {
    console.error('[ServiceName] loadData failed:', err);
    this.toastService.show('Failed to load data', 'error');
  } finally {
    this.loadingSignal.set(false);
  }
}
```

### O.4 Multi-Profile Guard Pattern

```typescript
// auth.guard.ts — profile initialization on every route
const profileId = this.supabase.currentProfileId();
if (!profileId) {
  // No profile selected — initialize default
  await this.supabase.initializeProfile();
}
```

### O.5 Retry and Timeout Patterns

| Context | Timeout | Retries |
|---------|---------|---------|
| Edge function HTTP handler | Deno runtime limit (~60s) | None (single attempt) |
| callOpenRouter default | 60,000ms | None (handled by caller) |
| callOpenRouter per-function override | 30,000-120,000ms | Some functions retry once |
| Supabase client operations | Default Supabase SDK timeout | None |
| Voting engine (multi-model) | Per-model: 60,000ms | Falls back to fewer votes |
| Frontend HTTP to edge function | Browser default | None (user can retry) |

---

## Appendix P: Development Patterns & Quality

### P.1 Angular Component Pattern

All components follow the standalone component pattern with signals:

```typescript
@Component({
  selector: 'app-feature-name',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, /* shared components */],
  template: `...`
})
export class FeatureNameComponent implements OnInit {
  // Injected services
  private supabase = inject(SupabaseService);
  private toastService = inject(ToastService);

  // State via signals
  loading = signal(true);
  data = signal<DataType[]>([]);
  selectedTab = signal<string>('overview');

  // Computed values
  filteredData = computed(() => {
    return this.data().filter(item => item.active);
  });

  async ngOnInit() {
    await this.loadData();
  }
}
```

### P.2 Service Pattern

```typescript
@Injectable({ providedIn: 'root' })
export class FeatureService {
  private supabase = inject(SupabaseService);

  // Profile-aware data loading
  async loadForProfile(profileId: string): Promise<DataType[]> {
    const { data, error } = await this.supabase.client
      .from('table_name')
      .select('*')
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data ?? [];
  }
}
```

### P.3 Edge Function Deployment

```bash
# Deploy single function
supabase functions deploy function-name --project-ref uzyxzlntgsgcwsxpxbru

# Deploy all functions
supabase functions deploy --project-ref uzyxzlntgsgcwsxpxbru

# Set secrets
supabase secrets set OPENROUTER_API_KEY=... --project-ref uzyxzlntgsgcwsxpxbru

# View logs
supabase functions logs function-name --project-ref uzyxzlntgsgcwsxpxbru
```

### P.4 Build & Deployment

```bash
# Development
ng serve                    # http://localhost:4200
ng build                    # Builds to dist/healthguard/browser/

# Production deployment
ng build --configuration production
firebase deploy --only hosting

# Build budget enforcement (angular.json)
# Warning: 500kB initial bundle
# Error: 1MB initial bundle
```

### P.5 Code Quality Patterns

| Pattern | Implementation |
|---------|---------------|
| **No NgRx** | All state in signals + services |
| **No Angular Material** | Custom Tailwind CSS components |
| **Standalone components** | Every component is standalone |
| **Lazy loading** | All feature routes lazy-loaded |
| **Profile isolation** | Every query filtered by profile_id |
| **RLS everywhere** | Every user table has RLS enabled |
| **CORS on all functions** | Standard CORS_HEADERS in every edge function |
| **JSON extraction** | extractJSON utility handles AI response parsing |
| **Cost tracking** | Every AI call logs tokens, cost, latency |

### P.6 TypeScript Configuration

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true
  }
}
```

### P.7 Key File Size Distribution

| File Category | Count | Typical Size |
|--------------|-------|-------------|
| Feature components | 30 | 200-1,500 lines |
| Services | 48 | 50-400 lines |
| Edge functions | 47 | 80-350 lines |
| Models | 24 | 20-100 lines |
| Migrations | 57 | 20-660 lines |
| Shared utilities | 8 | 100-1,100 lines |

---

*End of HealthGuard Complete Reference*
*Total tables: ~60+ | Edge functions: 47 | Frontend features: 30 | Services: 48*
*Total migrations: 57 | AI context builders: 10 | Supabase project: uzyxzlntgsgcwsxpxbru*
*Generated: 2026-02-19 | Document version: 1.1*
