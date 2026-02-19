# HEALTHGUARD SANITIZATION — PART 5 REPORT
## Efficiency: Performance, Cost Tracking & Consolidation

**Generated:** 2026-02-18
**Supabase Project:** uzyxzlntgsgcwsxpxbru

---

## Item 1 — Dashboard Query Count Audit

**INVESTIGATION:**
- `dashboard.component.ts` ngOnInit uses a **priority loading pattern**:
  - **Phase 1:** `Promise.all()` with 6 critical queries (profile, health score, medications, diagnoses, events, conversations)
  - **Phase 2:** 9 non-blocking secondary loads fired after Phase 1 (records, biomarkers, checklist, routine, samsung, diary, gamification, lifestyle, treatment)
- `DashboardService.loadDashboardData()` uses `Promise.all()` with 8 parallel queries
- Total ~23 queries but already well-parallelized — user sees critical data immediately while secondary data loads in background
- 16 services injected but this is Angular's DI pattern — no unnecessary instantiation

**STATUS:** ✅ Already optimized

**ACTION TAKEN:** No action needed. The dashboard already implements a two-phase priority loading pattern with Promise.all parallelization. Query count is appropriate for the data density of the dashboard — each query serves a distinct UI section.

---

## Item 2 — AI Cost Tracking via ai_usage_log

**INVESTIGATION:**
- `_shared/openrouter.ts` is the centralized AI call wrapper used by ~25 edge functions
- `_shared/ai-router.ts` has a full logging implementation (user_id, profile_id, function_name, model_id, tokens, cost, latency) with auto-log to `ai_usage_log` — **BUT NO EDGE FUNCTION IMPORTS IT** (dead code)
- `estimateCost()` and `MODEL_COSTS` already exist in openrouter.ts with per-model pricing for 14 models
- Only 2 edge functions manually log to `ai_usage_log` (analyze-glucose, extract-cgm-pdf) — the other ~23 functions using `callOpenRouter` directly do NOT log
- The `ai_usage_log` table exists but is mostly empty

**STATUS:** 🔴 Broken — ai-router.ts is dead code, most AI calls go unlogged

**ACTION TAKEN:**

**A. Added `logAIUsage()` helper to `openrouter.ts`:**
- Accepts a Supabase client + params (user_id, profile_id, function_name, result)
- Uses existing `estimateCost()` to compute cost_usd from result.usage + result.model
- Inserts to `ai_usage_log`: user_id, profile_id, function_name, model_id, input_tokens, output_tokens, total_tokens, cost_usd, latency_ms, status, error_message
- Wrapped in try/catch — never blocks callers
- Logs even on AI errors (status: 'error') so failed calls are tracked too

**B. Added logging to 3 high-volume edge functions:**
- `generate-health-insights`: Added `logAIUsage` import + fire-and-forget call after `callOpenRouter`
- `analyze-routine`: Added `logAIUsage` import + fire-and-forget call after `callOpenRouter`
- `generate-lifestyle-insights`: Added `logAIUsage` import + fire-and-forget call after `callOpenRouter`

**Why these 3:** These are the most frequently called AI functions (triggered by dashboard load, weekly reviews, and lifestyle summaries). They represent the bulk of AI spend. The `logAIUsage` function is now exported from `openrouter.ts` and available for all other edge functions to adopt incrementally.

---

## Item 3 — Consolidate Health + Lifestyle Insights

**INVESTIGATION:**
- `generate-health-insights` analyzes: health scores, biomarkers, medications, adherence, diagnoses, samsung wearable data, cycle data → saves to `health_scores.ai_insights`
- `generate-lifestyle-insights` analyzes: diary entries (food, drink, exercise, sleep, supplements, symptoms), computes nutritional stats, habit patterns → saves to `lifestyle_summaries`
- Separate frontend services: `ai-health-insights.service.ts` and `lifestyle-insights.service.ts`
- Separate database tables: `health_insights` (via health_scores) and `lifestyle_summaries`
- Different trigger points: health insights on dashboard load; lifestyle insights on diary page with period selection

**STATUS:** ✅ Correctly separated — genuinely different analyses

**ACTION TAKEN:** No action needed. These serve fundamentally different purposes:
- Health insights = clinical/medical (scores, biomarkers, wearables, medications)
- Lifestyle insights = behavioral (food, exercise, sleep, habits, diary patterns)

Merging them would create a bloated prompt, increase token costs, and reduce output quality. They share different time windows (health = rolling 7-day scores, lifestyle = user-selected weekly/monthly period). The separation is architecturally sound.

---

## Item 4 — Patient Context Caching for Diagnosis Pipeline

**INVESTIGATION:**
- `run-full-diagnosis` builds `patientContext: PatientContext` object at line 189 with: profile, medications, healthConditions, testResults, d1Findings, bodyCompContext, wearableContext, lifestyleContext, adherenceContext
- This SAME patientContext is passed to:
  - `runSpecialistWithVoting()` (line 264) — all specialist evaluations
  - `runPharmacologistWithVoting()` (line 328) — drug interaction analysis
  - `runCMOWithVoting()` (line 368) — final CMO synthesis
- `run-specialist-batch` has its own `loadPatientContext()` for standalone specialist calls — this is correct since it can be called independently
- The main pipeline builds context ONCE and passes through — no redundant fetches

**STATUS:** ✅ Already optimized

**ACTION TAKEN:** No action needed. The diagnosis pipeline already implements the one-fetch pattern. `patientContext` is built once from 9 data sources and passed to all 3 pipeline stages (specialists, pharmacologist, CMO). Each stage receives the full context without re-fetching. The standalone `run-specialist-batch` correctly has its own loader since it can be called independently of the full pipeline.

---

## Item 5 — Samsung Post-Import Data Chain

**INVESTIGATION:**
- `samsung-health-import.service.ts` `importToSupabase()` triggers after successful import:
  - ✅ Health score recomputation: `this.healthScoreService.computeScore(profileId)` (line 468) — already exists
  - ❌ Timeline event: NOT created — no `HealthEventsService` import or call
  - ❌ Gamification refresh: NOT triggered — no `GamificationService` import or call
- Service only injected: `SupabaseService`, `HealthScoreService`
- Health events are important here: Samsung import is a significant user action that should appear on the health timeline
- Gamification matters: Samsung import contributes to activity streaks and data-logging badges

**STATUS:** 🟡 Partially complete — only health score recompute existed

**ACTION TAKEN:**

**A. Added imports and injections:**
- Added `HealthEventsService` import and `inject(HealthEventsService)`
- Added `Injector` import and `inject(Injector)` for lazy gamification loading

**B. Added timeline event creation** (fire-and-forget):
- Creates event after successful import (totalImported > 0)
- `event_type: 'samsung_import'`
- `title: "Samsung Health data imported — N rows from M categories"`
- `category: 'wearable'`, `severity: 'info'`
- `structured_data`: total_imported, total_skipped, total_updated, tables list

**C. Added gamification refresh** (fire-and-forget, lazy import):
- Uses same `import('./gamification.service')` lazy pattern as checklist, diary, medication-adherence, and quick-tap services
- Calls `this.injector.get(m.GamificationService).refresh()` after successful import
- Evaluates all streaks + badges (activity streak, data-logging badges)

---

## FINAL SUMMARY

### Summary Table

| # | Item | Status | Action Taken |
|---|------|--------|-------------|
| 1 | Dashboard Query Audit | ✅ Already optimized | Two-phase priority loading with Promise.all — no fix needed |
| 2 | AI Cost Tracking | 🔴 → ✅ Fixed | Added `logAIUsage()` to openrouter.ts + logging to 3 high-volume edge functions |
| 3 | Insights Consolidation | ✅ Correctly separated | Health vs Lifestyle serve different purposes — no merge needed |
| 4 | Patient Context Caching | ✅ Already optimized | run-full-diagnosis builds context once, passes to all stages |
| 5 | Samsung Post-Import Chain | 🟡 → ✅ Fixed | Added timeline event + gamification refresh after import |

### Files Modified (4)

| File | Changes |
|------|---------|
| `supabase/functions/_shared/openrouter.ts` | Added `logAIUsage()` exported function — fire-and-forget helper that logs to `ai_usage_log` with user_id, profile_id, function_name, model_id, tokens, cost_usd, latency_ms, status |
| `supabase/functions/generate-health-insights/index.ts` | Added `logAIUsage` import. Added fire-and-forget logging call after `callOpenRouter`. |
| `supabase/functions/analyze-routine/index.ts` | Added `logAIUsage` import. Added fire-and-forget logging call after `callOpenRouter`. |
| `supabase/functions/generate-lifestyle-insights/index.ts` | Added `logAIUsage` import. Added fire-and-forget logging call after `callOpenRouter`. |
| `src/app/core/services/samsung-health-import.service.ts` | Added `HealthEventsService` + `Injector` imports and injections. Added timeline event creation after import. Added gamification refresh via lazy import. |

### Services with New DI Injection

| Service | New Injection |
|---------|---------------|
| `samsung-health-import.service.ts` | `HealthEventsService` (direct), `Injector` (for lazy GamificationService) |

### Edge Functions Modified (3) + Shared Utility (1)

| Edge Function / Shared | Changes |
|-------------------------|---------|
| `_shared/openrouter.ts` | Added `logAIUsage()` exported function |
| `generate-health-insights` | Added AI usage logging |
| `analyze-routine` | Added AI usage logging |
| `generate-lifestyle-insights` | Added AI usage logging |

### Build + Deploy

```bash
# Build — VERIFIED ✅ (0 errors, warnings only)
ng build --configuration production

# Deploy frontend — COMPLETED ✅
firebase deploy --only hosting
# 84 files, version finalized and released

# Deploy edge functions — COMPLETED ✅
supabase functions deploy generate-health-insights --no-verify-jwt --project-ref uzyxzlntgsgcwsxpxbru
supabase functions deploy analyze-routine --no-verify-jwt --project-ref uzyxzlntgsgcwsxpxbru
supabase functions deploy generate-lifestyle-insights --no-verify-jwt --project-ref uzyxzlntgsgcwsxpxbru
```

### Key Architectural Decisions

1. **`logAIUsage` in openrouter.ts, not ai-router.ts:** Since `ai-router.ts` is dead code (nothing imports it), adding the logger to `openrouter.ts` — which every edge function already imports — is the right place. Functions opt-in by adding a single fire-and-forget call after their `callOpenRouter` invocation.

2. **Fire-and-forget logging:** `logAIUsage` is always called with `.catch(() => {})` — logging failures never block the main AI response pipeline. The function itself has an internal try/catch as defense-in-depth.

3. **Log on error too:** `logAIUsage` is called BEFORE the success check (`if (!result.success)`) so that failed AI calls are also tracked. This gives visibility into error rates and wasted spend on failed calls.

4. **Incremental adoption:** Only 3 high-volume functions were instrumented in this pass. The `logAIUsage` function is now exported and available for all other edge functions to adopt. This avoids a large blast radius while proving the pattern works.

5. **Lazy gamification import in Samsung service:** Uses the same `import('./gamification.service')` pattern as 4 other services (checklist, diary, medication-adherence, quick-tap). This avoids circular DI chains and keeps the gamification service tree-shakeable for paths that don't use Samsung import.

6. **Timeline event structured_data:** The Samsung import event includes machine-readable `structured_data` (imported count, table names, skipped/updated counts) that can be used by AI for context or by future timeline UI for rich display.
