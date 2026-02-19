# HEALTHGUARD — COMPLETE IMPLEMENTATION REPORT
Generated: 2026-02-18

---

## APP OVERVIEW

| Metric | Value |
|---|---|
| **Angular version** | 19.2.0 |
| **Total routes** | 32 (including redirects) |
| **Total services** | 45 |
| **Total edge functions** | 43 (+ 13 shared utilities) |
| **Total database tables** | 95 |
| **Total migration files** | 56 |
| **RLS policies** | 174 |
| **Storage buckets** | 2 (medical-records, chat-attachments) |
| **Total TypeScript lines (src/app/)** | 78,265 |
| **Total CSS/SCSS lines** | 405 |
| **Edge function total lines** | 17,874 |
| **Framework** | Angular 19 (standalone components, signals) |
| **Backend** | Supabase (PostgreSQL + Edge Functions) |
| **AI Provider** | OpenRouter (Claude Sonnet 4.5, Gemini 3 Flash, Claude Opus 4.6) |
| **Hosting** | Firebase Hosting (india-import-manager) |
| **CSS Framework** | Tailwind CSS v4.1.18 + custom design tokens |
| **URL** | https://india-import-manager.web.app |

---

## NAVIGATION

### Sidebar Groups & Items (Desktop)

#### 1. Overview (◉) — defaultExpanded: true
| # | Label | Icon | Route |
|---|---|---|---|
| 1 | Dashboard | 📊 | /dashboard |
| 2 | Health Timeline | 📅 | /timeline |
| 3 | AI Insights | 🧠 | /insights (badge: NEW) |
| 4 | Health Trends | 📈 | /longitudinal |

#### 2. Health Data (◎)
| # | Label | Icon | Route |
|---|---|---|---|
| 1 | My Health Data | 🧬 | /my-health-data |
| 2 | Samsung Health | ⌚ | /samsung-health |
| 3 | Medical Records | 🔬 | /records |
| 4 | Lifestyle Diary | 📝 | /diary |
| 5 | Body Composition | 📏 | /body-composition |
| 6 | Screening Tests | 🔍 | /screening |

#### 3. AI Analysis (◈)
| # | Label | Icon | Route |
|---|---|---|---|
| 1 | Chat with Doctor | 💬 | /chat |
| 2 | Diagnosis | 🩺 | /diagnosis |
| 3 | Research Radar | 📚 | /research |

#### 4. Daily Care (◇)
| # | Label | Icon | Route |
|---|---|---|---|
| 1 | Medications | 💊 | /medications |
| 2 | Women's Health | 🌸 | /womens-health (conditional: cycle_tracking_enabled) |
| 3 | My Routine | 🔄 | /my-routine |
| 4 | Daily Checklist | ✅ | /checklist |
| 5 | Treatment | 🏥 | /treatment |

#### 5. More (◆)
| # | Label | Icon | Route |
|---|---|---|---|
| 1 | Achievements | 🏆 | /achievements |
| 2 | Export Report | 📤 | /export |
| 3 | Medicine Database | 💉 | /medicine-database |
| 4 | Family Profiles | 👨‍👩‍👧 | /profiles |
| 5 | Health Profile | 👤 | /profile |

#### Pinned Bottom
| Label | Icon | Route |
|---|---|---|
| Settings | ⚙️ | /settings |

### Mobile Bottom Tabs (5 tabs)

| Tab | Icon | Type | Sub-items |
|---|---|---|---|
| **Home** | 🏠 | Direct → /dashboard | — |
| **Data** | 📊 | Sub-menu | Samsung Health ⌚, Medical Records 🔬, Lifestyle Diary 📝, Body Composition 📏, Screening Tests 🔍 |
| **AI** | 🧠 | Sub-menu | AI Insights 🧠, Diagnosis 🩺, Chat with Doctor 💬, Research Radar 📚 |
| **Care** | 💊 | Sub-menu | Medications 💊, Women's Health 🌸 (conditional), Medicine Database 💉, My Routine 🔄, Daily Checklist ✅, Treatment 🏥 |
| **Me** | 👤 | Sub-menu | Health Profile 👤, Achievements 🏆, Export Report 📤, Family Profiles 👨‍👩‍👧, Settings ⚙️ |

---

## COMPLETE ROUTE MAP

| # | Path | Lazy Module | Guard |
|---|---|---|---|
| 1 | /auth | AUTH_ROUTES | None |
| 2 | /onboarding | ONBOARDING_ROUTES | authGuard |
| 3 | /dashboard | DASHBOARD_ROUTES | authGuard (via Layout) |
| 4 | /chat | CHAT_ROUTES | authGuard |
| 5 | /profile | PROFILE_ROUTES | authGuard |
| 6 | /timeline | TIMELINE_ROUTES | authGuard |
| 7 | /records | RECORDS_ROUTES | authGuard |
| 8 | /medications | MEDICATIONS_ROUTES | authGuard |
| 9 | /body-composition | BODY_COMPOSITION_ROUTES | authGuard |
| 10 | /wearable-data | WEARABLE_DATA_ROUTES | authGuard |
| 11 | /diary | DIARY_ROUTES | authGuard |
| 12 | /checklist | CHECKLIST_ROUTES | authGuard |
| 13 | /longitudinal | LONGITUDINAL_ROUTES | authGuard |
| 14 | /insights | INSIGHTS_ROUTES | authGuard |
| 15 | /achievements | ACHIEVEMENTS_ROUTES | authGuard |
| 16 | /screening | SCREENING_ROUTES | authGuard |
| 17 | /my-health-data | BIOMARKER_MASTER_ROUTES | authGuard |
| 18 | /results | → redirects to /records | authGuard |
| 19 | /diagnosis | DIAGNOSIS_ROUTES | authGuard |
| 20 | /treatment | TREATMENT_ROUTES | authGuard |
| 21 | /research | RESEARCH_ROUTES | authGuard |
| 22 | /medicine-database | MEDICINE_DATABASE_ROUTES | authGuard |
| 23 | /export | EXPORT_ROUTES | authGuard |
| 24 | /profiles | PROFILES_ROUTES | authGuard |
| 25 | /samsung-health | SAMSUNG_DASHBOARD_ROUTES | authGuard |
| 26 | /samsung-import | SAMSUNG_IMPORT_ROUTES | authGuard |
| 27 | /womens-health | WOMENS_HEALTH_ROUTES | authGuard |
| 28 | /my-routine | ROUTINE_ROUTES | authGuard |
| 29 | /settings | SETTINGS_ROUTES | authGuard |
| 30 | / | → redirects to /dashboard | authGuard |
| 31 | ** | → redirects to /dashboard | — |

---

## FEATURES (Status for each)

### 1. Dashboard
- **Status:** ✅ Implemented
- **Key files:** `dashboard.component.ts` (2,500 lines), `dashboard.routes.ts`
- **Services:** DashboardService, HealthScoreService, ChecklistService, RoutineService, GamificationService, DiaryService, AiHealthInsightsService, HealthProfileService
- **Description:** Central hub displaying health score (5 pillars), pillar detail cards, checklist widget, routine adherence widget, streak/badge indicators, recent insights, AI-generated summary, quick actions. Features progress rings, trend indicators, and contextual navigation.

### 2. Health Scoring Engine (5 Pillars)
- **Status:** ✅ Implemented
- **Key files:** `health-score.service.ts` (1,834 lines — largest service)
- **Services:** HealthScoreService
- **Database tables:** health_scores, daily_health_scores
- **Description:** Computes composite health score from 5 pillars: Cardiovascular (❤️), Recovery (💜), Fitness (💚), Stress (🧡), Body Composition (💙). Each pillar has sub-metrics computed from biomarkers, wearable data, lifestyle entries. Scores mapped to status bands: Excellent/Good/Fair/Poor/Critical with color-coded design tokens.

### 3. AI Health Insights
- **Status:** ✅ Implemented
- **Key files:** `ai-health-insights.service.ts`, `lifestyle-insights.service.ts`, `insights.component.ts` (990 lines)
- **Edge functions:** `generate-health-insights` (TEXT_MODEL/Claude Sonnet 4.5), `generate-lifestyle-insights` (TEXT_MODEL)
- **Database tables:** health_insights, lifestyle_summaries, lifestyle_daily_summary
- **Description:** AI-generated health insights analyzing biomarkers, medication adherence, health scores, lifestyle data. Generates actionable recommendations with severity levels. Lifestyle insights analyze diet, exercise, sleep patterns.

### 4. Lifestyle Diary (6-tab system)
- **Status:** ✅ Implemented
- **Key files:** `diary.component.ts` (3,238 lines — largest component), `diary.service.ts`, `diary-categories.service.ts` (985 lines)
- **Edge functions:** `extract-diary-entry`, `learn-diary-patterns`, `recognize-food-photo`, `build-custom-meal`
- **Database tables:** diary_food_entries, diary_drink_entries, diary_supplement_entries, diary_exercise_entries, diary_health_log, diary_custom_meals, lifestyle_diary, quick_tap_patterns
- **Description:** 6-tab diary system: Food, Drinks, Supplements, Exercise, Health Log, Custom Meals. Features quick-tap patterns (AI-learned from usage), natural language entry via AI parsing, photo meal recognition (Gemini Flash vision), custom meal builder with AI-powered nutrition estimation, extended nutrition tracking (fiber, sugar, sodium, iron, calcium, vitamin D, omega-3, potassium).

### 5. Custom Meals (AI conversation + photo)
- **Status:** ✅ Implemented (part of Diary)
- **Key files:** `diary.component.ts` (meal builder section), `build-custom-meal` edge function (496 lines)
- **Edge functions:** `build-custom-meal` (VISION_MODEL for photo, TEXT_MODEL for conversation), `recognize-food-photo` (VISION_MODEL)
- **Database tables:** diary_custom_meals
- **Description:** Two-mode meal creation: (1) Conversational AI meal builder with ingredient-level nutrition breakdown, (2) Photo recognition using Gemini Vision to identify food and estimate nutrition. Custom meals are saved and reusable from diary. Supports Indian food context.

### 6. Medications Tracker
- **Status:** ✅ Implemented
- **Key files:** `medications.component.ts` (3,086 lines), `medications.service.ts`, `medication-adherence.service.ts` (715 lines), `medication-review.service.ts`
- **Edge functions:** `check-drug-interactions`, `run-medication-review` (REASONING_MODEL/Claude Opus 4.6), `enrich-medicine`
- **Database tables:** medications, medications_tracker, medication_adherence, medication_interactions, medication_incidents, medication_reviews, medication_tips
- **Description:** Full medication management: add/edit/remove medications, dosage scheduling, adherence tracking (taken/missed/skipped), drug interaction checking, salt composition display, AI-powered medication review (using Claude Opus for reasoning), medication tips database, incident reporting.

### 7. Diagnosis Engine
- **Status:** ✅ Implemented
- **Key files:** `diagnosis.component.ts` (2,430 lines), `diagnostic.service.ts` (1,005 lines), + 5 sub-components in `diagnosis/components/`
- **Edge functions:** `diagnostic-triage` (986 lines — largest), `run-full-diagnosis`, `run-specialist-batch`, `run-pharmacologist`, `run-cmo-synthesis`
- **Shared utilities:** `specialist-prompts.ts`, `specialist-types.ts`, `consensus-builder.ts`, `voting-engine.ts`
- **Database tables:** diagnostic_reports, disease_signatures, causal_chains, voting_audit_log, diagnostic_feedback
- **Description:** Multi-agent AI diagnosis system: (1) Triage assessment, (2) Specialist agent batch (5+ virtual specialists), (3) Pharmacologist review, (4) CMO synthesis with consensus building. Uses voting engine for multi-agent agreement. Disease signature matching and causal chain analysis. Produces comprehensive diagnostic reports with confidence levels.

### 8. Treatment Module
- **Status:** ✅ Implemented
- **Key files:** `treatment.component.ts` (2,413 lines), `treatment.service.ts` (864 lines)
- **Edge functions:** `run-tier-assessment`, `run-treatment-specialist`, `run-treatment-pharmacologist`, `run-treatment-synthesis`, `generate-treatment-alternative`
- **Database tables:** treatment_targets, treatment_item_status, reversibility_staging, supplement_interactions
- **Description:** Tiered treatment system with escalation: supplements-first approach → lifestyle → OTC → prescription. Treatment specialist and pharmacologist AI agents generate plans. Supplement interaction checking, treatment negotiation, alternative generation. Links to diagnosis reports.

### 9. Samsung Health / Wearable Integration
- **Status:** ✅ Implemented
- **Key files:** `samsung-health-import.service.ts` (1,484 lines), `samsung-health-data.service.ts`, `samsung-dashboard.component.ts`, `samsung-import.component.ts`, `wearable.service.ts`, `wearable-data.component.ts`
- **Database tables:** samsung_daily_activity, samsung_sleep, samsung_sleep_stages, samsung_stress, samsung_hrv, samsung_spo2, samsung_ecg, samsung_blood_pressure, samsung_body_metrics, samsung_exercises, samsung_nutrition, samsung_respiratory_rate, samsung_skin_temperature, samsung_antioxidant, samsung_age_index, samsung_vitality_score, samsung_health_alerts, samsung_import_log (18 tables)
- **Description:** Comprehensive Samsung Health data import via CSV/ZIP file parsing. Dashboard with visualizations for sleep, activity, stress, HRV, SpO2, ECG, blood pressure, exercise tracking. Import log tracking. Data feeds into health score calculations, routine auto-population, and AI analysis.

### 10. Body Composition
- **Status:** ✅ Implemented
- **Key files:** `body-composition.component.ts` (1,621 lines), `body-composition.service.ts`
- **Edge functions:** `extract-body-composition` (VISION_MODEL)
- **Database tables:** body_composition, body_comp_references
- **Description:** Body composition tracking with photo-based extraction (scan InBody/similar reports using vision AI). Tracks body fat %, muscle mass, visceral fat, BMI, water %, bone mass. Reference ranges by age/gender. Historical trends and comparisons.

### 11. Medical Records / Biomarkers
- **Status:** ✅ Implemented
- **Key files:** `records.component.ts` + 9 sub-components in `records/components/`, `records.service.ts`, `biomarker-master.component.ts` (1,244 lines)
- **Edge functions:** `process-medical-record` (956 lines), `extract-health-data`, `validate-test-results`, `resolve-unknown-statuses`, `audit-test-statuses`, `backfill-biomarkers`, `debug-missing-tests`, `analyze-trends`
- **Database tables:** medical_records, medical_record_results, test_catalog, test_relationships, biomarker_history, profile_auto_updates
- **Description:** Upload medical reports (PDF/image), AI extracts test results and maps to test catalog. Status classification (Normal/Borderline/Abnormal) with personalized reference ranges. Biomarker history tracking, trend analysis, needs-attention alerts. Sub-components: record list, record detail, upload, manual entry, all results view, trend charts (improving/declining, health overview, test explorer, discuss results CTA). Biomarker master view at /my-health-data.

### 12. Research Radar
- **Status:** ✅ Implemented
- **Key files:** `research.component.ts`, `research.service.ts` (734 lines)
- **Edge functions:** `search-pubmed` (327 lines), `synthesize-research` (246 lines)
- **Database tables:** research_queries
- **Description:** PubMed research search with AI synthesis. Users search health topics, system fetches relevant studies from PubMed API, then AI synthesizes findings into actionable summaries with evidence levels.

### 13. Daily Checklist
- **Status:** ✅ Implemented
- **Key files:** `checklist.component.ts` (1,082 lines), `checklist.service.ts` (786 lines)
- **Edge functions:** `generate-checklist`
- **Database tables:** checklist_daily, checklist_items, checklist_adherence
- **Description:** AI-generated daily checklists from treatment plans. Auto-generates tasks based on medications, lifestyle goals, treatment recommendations. Track completion, adherence percentage. Links to treatment module.

### 14. Routine (Blueprint + Check-in + AI Review)
- **Status:** ✅ Implemented
- **Key files:** `routine.component.ts` (1,687 lines), `routine.service.ts` (622 lines)
- **Edge functions:** `generate-routine-blueprint` (TEXT_MODEL, 460 lines), `analyze-routine` (TEXT_MODEL, 690 lines)
- **Database tables:** routine_blueprint, routine_checkin, routine_reviews
- **Description:** 3-tab routine system: (1) Blueprint — create/edit daily schedule with 9 categories (wake, meal, supplement, exercise, work, rest, sleep, water, custom), AI-generated blueprints from actual behavior patterns; (2) Check-in — daily slot-by-slot tracking, auto-populated from diary/Samsung/medication data, energy & mood tracking; (3) AI Review — weekly analysis with adherence scoring, optimization suggestions (priority/effort-based), health correlations, nutrition analysis, sleep analysis, routine pattern identification.

### 15. Family / Multi-Profile
- **Status:** ✅ Implemented
- **Key files:** `profiles.component.ts`, `profile.service.ts`, `health-profile.service.ts`
- **Database tables:** health_profiles, user_profiles (+ profile_id foreign key on most tables)
- **Description:** Multi-profile system for family health management. Create profiles with relationship labels (Self, Spouse, Child, Parent, etc.), avatar emojis, color coding. Profile switcher in sidebar. All data queries filtered by active profileId. Supports up to N family members per account.

### 16. Gamification (Streaks & Badges)
- **Status:** ✅ Implemented
- **Key files:** `achievements.component.ts`, `gamification.service.ts`, `badge-definitions.ts`
- **Database tables:** user_streaks, user_achievements
- **Description:** Streak tracking and badge/achievement system. Badge definitions data file with unlock criteria. Achievement component displays earned/available badges. Dashboard widget shows active streaks.

### 17. Onboarding Wizard
- **Status:** ✅ Implemented
- **Key files:** `onboarding.component.ts` (1,105 lines)
- **Database tables:** (uses health_profiles, user_profiles)
- **Description:** Multi-step onboarding flow for new users. Collects basic info, medical history, lifestyle data. Creates initial health profile. Route-guarded — redirects new users before they can access main app.

### 18. Chat with Doctor (AI Doctor)
- **Status:** ✅ Implemented
- **Key files:** `chat.component.ts` + 4 sub-components (chat-area, message-bubble, conversation-sidebar, typing-indicator), `chat.service.ts` (841 lines), `chat-navigation.service.ts`, `audio.service.ts`
- **Edge functions:** `ai-doctor-chat` (VISION_MODEL/Claude Sonnet 4.5, 224 lines), `speech-to-text`, `text-to-speech`, `transcribe-voice`
- **Database tables:** conversations, messages
- **Description:** Full AI doctor chat with multi-modal support: text, voice (speech-to-text + text-to-speech), and image/camera input. Conversation history with sidebar. Message bubbles with markdown rendering. Typing indicator. Voice notes. Camera attachment for health images. Named AI doctor persona.

### 19. Universal Health Camera
- **Status:** ✅ Implemented
- **Key files:** `health-camera.component.ts` (shared component), `health-camera.service.ts`, `camera.service.ts`
- **Edge functions:** `classify-health-image` (VISION_MODEL)
- **Database tables:** health_image_captures
- **Description:** Universal camera component that classifies health images (medical reports, food, body composition scans, medications, skin conditions, etc.) and routes to appropriate processing pipeline. Shared component usable from chat, diary, records, body composition modules.

### 20. Screening Tests
- **Status:** ✅ Implemented
- **Key files:** `screening.component.ts` + 5 sub-components (ai-summary-card, plan-checklist, profile-incomplete, test-card, test-tier-section), `screening.service.ts`, `screening-data.service.ts`, `screening-engine.service.ts` (706 lines), `screening-tests.ts` (constants)
- **Database tables:** screening_plans, screening_plan_tests
- **Description:** Personalized screening test recommendations based on age, gender, medical history, risk factors. Tiered test recommendations (Essential, Recommended, Optional). AI-generated summary of screening plan. Checklist integration. Profile completeness check before generating plans.

### 21. Export Report
- **Status:** ✅ Implemented
- **Key files:** `export.component.ts`, `report-export.service.ts`, `csv-export.service.ts`, `pdf-generator.service.ts` (710 lines)
- **Edge functions:** `ai-health-summary` (298 lines)
- **Database tables:** (reads from multiple tables)
- **Description:** Export comprehensive health report as PDF. AI-generated health summary. CSV export for data portability. PDF generation with pdfmake library. Covers biomarkers, medications, health scores, lifestyle data.

### 22. Medicine Database
- **Status:** ✅ Implemented
- **Key files:** `medicine-database.component.ts` (2,174 lines), `medicines-database.service.ts`
- **Edge functions:** `identify-medicine` (VISION_MODEL + WEB_EXTRACTION_MODEL, 759 lines), `enrich-medicine`
- **Database tables:** medicines
- **Description:** Searchable medicine database with salt composition, uses, side effects, interactions. Photo identification (camera → vision AI to identify pill/strip). Web extraction for enrichment. Self-growing database — new medicines auto-added when identified. Indian medicine market focus.

### 23. Health Timeline
- **Status:** ✅ Implemented
- **Key files:** `timeline.component.ts`
- **Services:** HealthEventsService
- **Database tables:** health_events
- **Description:** Chronological timeline of all health events: record uploads, diagnosis reports, medication changes, health score changes, treatment milestones. Visual timeline with event cards.

### 24. Health Trends (Longitudinal Analysis)
- **Status:** ✅ Implemented
- **Key files:** `longitudinal.component.ts` (1,268 lines), `longitudinal.service.ts` (1,032 lines)
- **Edge functions:** `analyze-trends`
- **Database tables:** longitudinal_analysis
- **Description:** Long-term health trend analysis across biomarkers, health scores, and lifestyle metrics. Chart visualizations with Chart.js. AI-powered trend interpretation and recommendations.

### 25. Notifications / Reminders
- **Status:** ✅ Implemented
- **Key files:** `notification.service.ts`, `in-app-notification.service.ts` (825 lines)
- **Database tables:** notifications
- **Description:** In-app notification system with notification service. Push notification infrastructure. Medication reminders, screening reminders, health alerts.

### 26. Auth (Email + Google OAuth)
- **Status:** ✅ Implemented
- **Key files:** `auth.component.ts`, `auth-callback.component.ts`, `auth.routes.ts`, `supabase.service.ts`, `auth.guard.ts`
- **Auth methods:** Email/password (signInWithPassword), Google OAuth (signInWithOAuth)
- **Flow:** Supabase Auth with PKCE flow → auth guard checks session → initializes health profiles → routes to dashboard
- **Description:** Two auth methods: email/password and Google OAuth via Supabase. Auth callback handling for OAuth redirects. Auth guard protects all main routes, ensures health profiles are initialized before rendering.

### 27. UI Design System
- **Status:** ✅ Implemented
- **Key files:** `src/styles.css`, `src/index.html`
- **Fonts:** DM Sans (primary), Fraunces (display/headings), Inter (fallback)
- **CSS Framework:** Tailwind CSS v4.1.18 with PostCSS
- **Design tokens:** 40+ CSS custom properties (`--hg-*` namespace)
  - Background: `--hg-bg-primary/secondary/tertiary`
  - Text: `--hg-text-primary/secondary/tertiary/muted`
  - Brand: `--hg-brand` (#16a34a green), `--hg-brand-light`, `--hg-brand-bg`
  - Score colors: excellent(green)/good(blue)/fair(amber)/poor(orange)/critical(red)
  - Pillar gradients: cardio(rose)/recovery(indigo)/fitness(green)/stress(amber)/body(blue)
  - Shadows: sm/md
  - Radii: sm(8)/md(12)/lg(16)/xl(20)
  - Layout: `--hg-sidebar-width: 224px`
- **Color system:** Primary (blue), Accent (green), Warning (amber), Danger (red)
- **Layout:** Responsive sidebar (desktop) + bottom nav (mobile), breakpoint at 1024px
- **No Angular Material** — fully custom components

### 28. Women's Health
- **Status:** ✅ Implemented
- **Key files:** `womens-health.component.ts`, `cycle-history.component.ts`, `perimenopause-assessment.component.ts`, `cycle-tracking.service.ts`
- **Database tables:** menstrual_cycles, cycle_daily_log, cycle_predictions, perimenopause_tracking, womens_health
- **Description:** Menstrual cycle tracking with daily logging (flow, symptoms, mood), cycle predictions, perimenopause assessment. Conditional visibility in nav (requires cycle_tracking_enabled on profile). Cycle history view.

### 29. Settings
- **Status:** ✅ Implemented
- **Key files:** `settings.component.ts` (1,669 lines), `settings.service.ts`, `ai-config.service.ts`
- **Edge functions:** `test-api-key`, `test-models`
- **Database tables:** user_settings, user_api_keys, user_model_preferences, user_selected_models, ai_usage_log
- **Description:** Comprehensive settings: API key management (OpenRouter/Google), AI model preferences (test and select models), user preferences, account management. Model testing with latency benchmarks.

### 30. Health Profile (Step-by-step)
- **Status:** ✅ Implemented
- **Key files:** `profile.component.ts` + 8 step components (basic-info, medical-history, surgical-history, family-history, allergies, lifestyle, womens-health, review)
- **Database tables:** health_profiles, user_profiles, medical_conditions, surgical_history, family_conditions, family_members, allergies, lifestyle
- **Description:** Multi-step health profile editor: basic info, medical conditions, surgeries, family history, allergies, lifestyle habits, women's health, review step. Each step is a standalone component.

---

## EDGE FUNCTIONS (Complete List)

### AI/ML Functions (using OpenRouter)

| # | Name | Lines | AI Model | Purpose | Key Tables |
|---|---|---|---|---|---|
| 1 | ai-doctor-chat | 224 | VISION_MODEL (Claude Sonnet 4.5) | AI doctor chat with text/voice/image | conversations, messages |
| 2 | ai-health-summary | 298 | (via shared) | Generate comprehensive health summary for export | multiple |
| 3 | analyze-routine | 690 | TEXT_MODEL (Claude Sonnet 4.5) | Weekly routine review with optimization suggestions | routine_*, diary_*, samsung_*, medications, biomarkers |
| 4 | analyze-trends | 264 | (via shared) | Longitudinal health trend analysis | longitudinal_analysis, health_profiles |
| 5 | audit-test-statuses | 505 | (via shared) | Audit/fix test result status classifications | medical_record_results, test_catalog |
| 6 | build-custom-meal | 496 | VISION_MODEL + TEXT_MODEL | AI meal builder from conversation or photo | diary_custom_meals |
| 7 | check-drug-interactions | 245 | (via shared) | Check medication interactions | medications, drug_lab_interactions |
| 8 | classify-health-image | 437 | VISION_MODEL | Classify health images and route to processor | health_image_captures |
| 9 | diagnostic-triage | 986 | (via shared) | Initial diagnostic triage assessment | diagnostic_reports, disease_signatures, causal_chains |
| 10 | enrich-medicine | 268 | (via shared) | Enrich medicine data with details | medicines |
| 11 | extract-body-composition | 374 | VISION_MODEL | Extract body comp data from scan photos | body_composition |
| 12 | extract-diary-entry | 947 | (via shared) | Parse natural language diary entries | lifestyle_diary, diary_* |
| 13 | extract-health-data | 729 | (via shared) | Extract health data from records | medications_tracker, family_history |
| 14 | generate-checklist | 203 | (via shared) | Generate daily checklist from treatment plan | checklist_items |
| 15 | generate-health-insights | 590 | TEXT_MODEL | Generate AI health insights | health_insights, health_scores, biomarker_history |
| 16 | generate-lifestyle-insights | 591 | TEXT_MODEL | Generate lifestyle pattern insights | lifestyle_summaries, medication_adherence |
| 17 | generate-routine-blueprint | 460 | TEXT_MODEL | AI-generate daily routine from behavior data | diary_*, samsung_*, medications_tracker |
| 18 | generate-treatment-alternative | 195 | (via shared) | Generate alternative treatment options | treatment_plans |
| 19 | identify-medicine | 759 | VISION_MODEL + WEB_EXTRACTION_MODEL | Identify medicine from photo | medicines |
| 20 | learn-diary-patterns | 340 | (via shared) | Learn quick-tap patterns from diary usage | lifestyle_diary, quick_tap_patterns |
| 21 | process-medical-record | 956 | (via shared) | Extract test results from medical reports | medical_records, medical_record_results, test_catalog |
| 22 | recognize-food-photo | 181 | VISION_MODEL | Recognize food from photo for diary | — |
| 23 | resolve-unknown-statuses | 801 | (via shared) | Resolve unknown test result statuses | medical_record_results |
| 24 | run-cmo-synthesis | 297 | (via shared) | CMO synthesis for diagnosis | diagnostic_reports, voting_audit_log |
| 25 | run-full-diagnosis | 791 | (via shared) | Full multi-agent diagnosis | diagnostic_reports |
| 26 | run-medication-review | 594 | REASONING_MODEL (Claude Opus 4.6) | Deep medication review | medication_reviews, medications_tracker |
| 27 | run-pharmacologist | 259 | (via shared) | Pharmacologist agent for diagnosis | diagnostic_reports, voting_audit_log |
| 28 | run-specialist-batch | 355 | (via shared) | Batch specialist agents for diagnosis | diagnostic_reports, voting_audit_log |
| 29 | run-sql-fix | 25 | — | Execute SQL fixes (admin utility) | — |
| 30 | run-tier-assessment | 371 | (via shared) | Treatment tier assessment | treatment_plans, diagnostic_reports |
| 31 | run-treatment-pharmacologist | 323 | (via shared) | Treatment pharmacologist review | treatment_plans, medications_tracker |
| 32 | run-treatment-specialist | 341 | (via shared) | Treatment specialist assessment | treatment_plans, supplement_formulary |
| 33 | run-treatment-synthesis | 279 | (via shared) | Synthesize treatment plan | treatment_plans |
| 34 | search-pubmed | 327 | — | Search PubMed API for research | — |
| 35 | synthesize-research | 246 | (via shared) | AI synthesis of research papers | — |
| 36 | validate-test-results | 321 | (via shared) | Validate test result values | medical_record_results |

### Voice/Media Functions

| # | Name | Lines | Purpose |
|---|---|---|---|
| 37 | speech-to-text | 114 | Convert speech audio to text |
| 38 | text-to-speech | 161 | Convert text to speech audio |
| 39 | transcribe-voice | 89 | Transcribe voice notes |

### Utility/Debug Functions

| # | Name | Lines | Purpose |
|---|---|---|---|
| 40 | backfill-biomarkers | 605 | Backfill biomarker history from records |
| 41 | debug-missing-tests | 303 | Debug missing test catalog entries |
| 42 | test-api-key | 408 | Test API key validity |
| 43 | test-models | 126 | Test AI model availability |

### Shared Utilities (_shared/)

| File | Lines (bytes) | Purpose |
|---|---|---|
| openrouter.ts | ~8KB | callOpenRouter() wrapper with timeout, error handling, cost estimation |
| model-config.ts | ~3KB | 6 model constants: TEXT, VISION, DOCUMENT, REASONING, WEB_EXTRACTION, FAST |
| json-parser.ts | ~5KB | 5-strategy JSON parser (direct, markdown fence, truncated, brace match, repair) |
| cors.ts | ~1KB | handleCors(), jsonResponse(), errorResponse() |
| get-api-key.ts | ~1KB | Check user_api_keys table → fall back to env vars |
| build-patient-context.ts | ~34KB | 7-section patient context builder for AI prompts |
| prompt-builder.ts | ~14KB | Prompt construction utilities |
| specialist-prompts.ts | ~26KB | Specialist agent system prompts |
| specialist-types.ts | ~6KB | TypeScript types for specialist agents |
| consensus-builder.ts | ~18KB | Multi-agent consensus building logic |
| voting-engine.ts | ~12KB | Voting engine for multi-agent diagnosis |
| ai-router.ts | ~13KB | AI model routing logic |
| biomarker-units.ts | ~19KB | Biomarker unit conversion and reference data |

---

## DATABASE TABLES (Complete List — 95 tables)

### Health Profile & User
- health_profiles
- user_profiles
- medical_conditions
- surgical_history
- family_conditions
- family_members
- allergies
- lifestyle
- womens_health

### Medical Records & Biomarkers
- medical_records
- medical_record_results
- test_catalog
- test_relationships
- biomarker_history
- profile_auto_updates

### Medications
- medications
- medications_tracker
- medication_adherence
- medication_interactions
- medication_incidents
- medication_reviews
- medication_tips
- drug_lab_interactions
- supplement_interactions
- medicines (database)

### Diagnosis
- diagnostic_reports
- diagnostic_feedback
- disease_signatures
- causal_chains
- voting_audit_log

### Treatment
- treatment_targets
- treatment_item_status
- reversibility_staging

### Chat
- conversations
- messages

### Diary & Lifestyle
- lifestyle_diary
- diary_food_entries
- diary_drink_entries
- diary_supplement_entries
- diary_exercise_entries
- diary_health_log
- diary_custom_meals
- lifestyle_daily_summary
- lifestyle_summaries
- quick_tap_patterns

### Samsung Health (18 tables)
- samsung_daily_activity
- samsung_sleep
- samsung_sleep_stages
- samsung_stress
- samsung_hrv
- samsung_spo2
- samsung_ecg
- samsung_blood_pressure
- samsung_body_metrics
- samsung_exercises
- samsung_nutrition
- samsung_respiratory_rate
- samsung_skin_temperature
- samsung_antioxidant
- samsung_age_index
- samsung_vitality_score
- samsung_health_alerts
- samsung_import_log

### Health Scoring
- health_scores
- daily_health_scores

### Screening
- screening_plans
- screening_plan_tests

### Checklist
- checklist_daily
- checklist_items
- checklist_adherence

### Routine
- routine_blueprint
- routine_checkin
- routine_reviews

### Longitudinal / Timeline
- longitudinal_analysis
- health_events
- health_image_captures

### Body Composition
- body_composition
- body_comp_references

### Research
- research_queries

### Women's Health / Cycle Tracking
- menstrual_cycles
- cycle_daily_log
- cycle_predictions
- perimenopause_tracking

### Gamification
- user_streaks
- user_achievements

### Notifications
- notifications

### Settings & AI Config
- user_settings
- user_api_keys
- user_model_preferences
- user_selected_models
- ai_usage_log

### Lifestyle Patterns
- lifestyle_daily_summary (also listed under diary)

---

## AUTH & USER MANAGEMENT

| Aspect | Details |
|---|---|
| **Auth Provider** | Supabase Auth |
| **Methods** | Email/Password + Google OAuth |
| **OAuth Flow** | PKCE (signInWithOAuth → callback) |
| **Guard** | authGuard (CanActivateFn) |
| **Session** | supabase.auth.getSession() |
| **Profile Init** | healthProfileService.initialize() called by guard |
| **Components** | auth.component.ts, auth-callback.component.ts |
| **Supabase Project** | uzyxzlntgsgcwsxpxbru |

---

## DEPLOYMENT CONFIG

| Aspect | Details |
|---|---|
| **Firebase Project** | india-import-manager |
| **Hosting** | Firebase Hosting → dist/healthguard/browser |
| **SPA Rewrite** | All routes → /index.html |
| **Cache** | Static assets: 1yr immutable; HTML: no-cache |
| **Supabase URL** | https://uzyxzlntgsgcwsxpxbru.supabase.co |
| **Build** | ng build → dist/healthguard/browser |
| **Angular outputPath** | dist/healthguard |
| **No environment separation** | Same Supabase keys in dev and prod |

---

## STATISTICS

| Metric | Value |
|---|---|
| **Total TypeScript lines (src/app/)** | 78,265 |
| **Total HTML template lines** | 0 (inline templates) |
| **Total SCSS/CSS lines** | 405 |
| **Total edge function lines** | 17,874 |
| **Total migration files** | 56 |
| **Total feature directories** | 34 |
| **Total services** | 45 |
| **Total models/interfaces** | 24 |

### Largest Components (by line count)
| # | Component | Lines |
|---|---|---|
| 1 | diary.component.ts | 3,238 |
| 2 | medications.component.ts | 3,086 |
| 3 | dashboard.component.ts | 2,500 |
| 4 | diagnosis.component.ts | 2,430 |
| 5 | treatment.component.ts | 2,413 |
| 6 | medicine-database.component.ts | 2,174 |
| 7 | routine.component.ts | 1,687 |
| 8 | settings.component.ts | 1,669 |
| 9 | body-composition.component.ts | 1,621 |
| 10 | longitudinal.component.ts | 1,268 |

### Largest Services (by line count)
| # | Service | Lines |
|---|---|---|
| 1 | health-score.service.ts | 1,834 |
| 2 | samsung-health-import.service.ts | 1,484 |
| 3 | longitudinal.service.ts | 1,032 |
| 4 | diagnostic.service.ts | 1,005 |
| 5 | diary-categories.service.ts | 985 |
| 6 | treatment.service.ts | 864 |
| 7 | chat.service.ts | 841 |
| 8 | in-app-notification.service.ts | 825 |
| 9 | checklist.service.ts | 786 |
| 10 | research.service.ts | 734 |

### Largest Edge Functions (by line count)
| # | Function | Lines |
|---|---|---|
| 1 | diagnostic-triage | 986 |
| 2 | process-medical-record | 956 |
| 3 | extract-diary-entry | 947 |
| 4 | resolve-unknown-statuses | 801 |
| 5 | run-full-diagnosis | 791 |
| 6 | identify-medicine | 759 |
| 7 | extract-health-data | 729 |
| 8 | analyze-routine | 690 |

---

## KNOWN ISSUES / NOTES

1. **No environment separation** — Same Supabase URL and anon key used in both environment.ts and environment.prod.ts
2. **All inline templates** — Zero HTML template files; all templates are inline in component `.ts` files (0 HTML lines)
3. **Large component files** — Several components exceed 2,000 lines (diary: 3,238, medications: 3,086), suggesting potential for decomposition into sub-components
4. **No unit tests** — While Karma/Jasmine are in devDependencies, no spec files found in features
5. **No Angular Material** — Fully custom component library (no mat-* imports)
6. **Firebase project name mismatch** — Project named "india-import-manager" hosts the HealthGuard app
7. **Version** — Sidebar shows v0.3.0
8. **Package version** — package.json shows version 0.0.0

---

*Report generated by full codebase audit on 2026-02-18*
