# HEALTHGUARD SANITIZATION — PART 4 REPORT
## Women's Health Integration: Cycle-Aware Intelligence

**Generated:** 2026-02-18
**Supabase Project:** uzyxzlntgsgcwsxpxbru

---

## Step 0 — Investigation Summary

**Finding:** Cycle tracking is **fully implemented** (666-line service, 4 DB tables, complete UI) but **completely siloed** — ZERO integration with health scoring, AI insights, routine analysis, glucose coaching, or chat context.

- `CycleTrackingService` has `calculateCyclePhase(date)` returning `CyclePhaseInfo` (phase, dayInPhase, totalPhaseDays, cycleDay, totalCycleDays, daysUntilNextPeriod)
- `CyclePhase` type: `'menstrual' | 'follicular' | 'ovulation' | 'luteal'`
- `isCycleTrackingEnabled()` checks `profile.cycle_tracking_enabled`
- Database tables: `menstrual_cycles`, `cycle_daily_log`, `cycle_predictions`, `perimenopause_tracking`
- **No other service imports or references CycleTrackingService**
- Health Score: NO cycle awareness
- AI Insights (`generate-health-insights`): NO cycle data
- Routine Review (`analyze-routine`): NO cycle data
- Glucose Coach (`analyze-glucose`): NO cycle data

---

## Item 1 — Cycle Phase Helper Method

**INVESTIGATION:**
- `CycleTrackingService` had `calculateCyclePhase(date)` but NO `getCurrentPhase()` convenience method
- Callers would need to manually check `isCycleTrackingEnabled()`, compute today's date, and call `calculateCyclePhase()`

**STATUS:** 🔴 Not available

**ACTION TAKEN:**
- Added `getCurrentPhase()` convenience wrapper to `cycle-tracking.service.ts`
- Checks `isCycleTrackingEnabled()` first — returns `null` if not enabled
- Defaults date to today, calls existing `calculateCyclePhase()`
- Returns `CyclePhaseInfo | null`

---

## Item 2 — Cycle-Aware Health Scoring

**INVESTIGATION:**
- `HealthScoreService` computes 5 pillar scores with NO cycle awareness
- During menstrual/luteal phases, normal hormonal changes cause: reduced energy, sleep disruption, elevated stress, weight fluctuation
- These are flagged as "declining health" without cycle context — misleading and anxiety-inducing

**STATUS:** 🔴 Not linked

**ACTION TAKEN:**

**A. Added types** (`health-score.service.ts`):
- `CycleAdjustment` interface: `affected_pillars`, `message`, `suppress_decline_alerts`, `expected_changes`
- `CycleContext` interface: `phase`, `day_in_phase`, `cycle_day`, `adjustments`
- Added `cycle_context: CycleContext | null` field to `HealthScore` interface

**B. Added CycleTrackingService injection:**
- `private cycleService = inject(CycleTrackingService)`

**C. Added cycle context annotation in `computeScore()`:**
- After raw score computation (step 6), calls `this.cycleService.getCurrentPhase()`
- If cycle data available, populates `score.cycle_context` with phase info + adjustments
- Wrapped in try/catch — non-critical, doesn't block scoring

**D. Added `getCycleAdjustments(phase)` method:**
- `menstrual`: Affects recovery_sleep, stress_mental, physical_fitness. Suppress decline alerts.
- `follicular`: No affected pillars. Energy increasing.
- `ovulation`: No affected pillars. Peak energy.
- `luteal`: Affects stress_mental, recovery_sleep, body_metabolic. Suppress decline alerts. Water retention note.

**Key Decision:** Raw scores are NOT modified — only context/annotation added. The score remains accurate; we're adding interpretation.

---

## Item 3 — AI Insights: Cycle-Aware Analysis

**INVESTIGATION:**
- `generate-health-insights` edge function fetches health_scores, biomarkers, medications, adherence, diagnoses, lifestyle summaries, samsung data
- Profile select: `"name,age,gender,height_cm,weight_kg,blood_type"` — NO `cycle_tracking_enabled`
- `formatHealthContext()` builds AI context string — NO cycle section
- `SYSTEM_PROMPT` has NO cycle awareness instructions

**STATUS:** 🔴 Not linked

**ACTION TAKEN:**

**A. Updated profile select** to include `cycle_tracking_enabled`

**B. Added cycle data fetching** (conditional — only if `cycle_tracking_enabled`):
- Fetches `menstrual_cycles` (last 3 cycles: period_start, period_end, cycle_length, period_length)
- Fetches `cycle_daily_log` (last 7 days: log_date, flow_intensity, symptoms, mood, energy_level)

**C. Added cycle section to `formatHealthContext()`:**
- Recent cycle history
- Computed current phase + cycle day from latest cycle start date
- Recent cycle symptoms (flow, mood, energy, symptoms)
- Explicit instructions: "During menstrual/luteal phase, reduced energy and elevated stress are NORMAL"

**D. Updated `SYSTEM_PROMPT`** with cycle awareness instruction:
- Factor cycle phase into analysis
- Don't flag normal menstrual/luteal changes as health concerns

---

## Item 4 — Routine Review: Cycle-Aware Adherence Analysis

**INVESTIGATION:**
- `analyze-routine` edge function fetches blueprint, checkins, health scores, food/drink/supplement/exercise entries, medications, samsung data, body comp, CGM
- Profile select: `"name, date_of_birth, gender, blood_group, conditions, allergies"` — NO `cycle_tracking_enabled`
- `formatReviewContext()` builds comprehensive context — NO cycle section
- System prompt analyzes adherence patterns with NO cycle awareness

**STATUS:** 🔴 Not linked

**ACTION TAKEN:**

**A. Updated profile select** to include `cycle_tracking_enabled`

**B. Added cycle data fetching** (conditional):
- Fetches `menstrual_cycles` (last 3 cycles)
- Fetches `cycle_daily_log` (for review period — symptoms, mood, energy, flow)

**C. Added cycle section to `formatReviewContext()`:**
- Recent cycle history + current phase computation
- Cycle daily symptoms log (cross-references with diary health log)
- Explicit adherence context:
  - Low adherence during menstrual days is EXPECTED, not a failure
  - Suggest lighter "period day" routine variants
  - Exercise drop during menstruation is healthy, not lazy
  - Recommend phase-adapted routines for consistent cycle-phase patterns

---

## Item 5 — Diary ↔ Cycle Log Cross-Reference

**INVESTIGATION:**
- Two separate symptom tracking systems exist:
  - `cycle_daily_log` — flow, symptoms, mood (Women's Health page)
  - `diary_health_log` — symptoms with severity, timing, triggers (Diary page)
- **Zero cross-references** — user logs "cramps" in diary, Women's Health doesn't know; user logs "heavy flow", diary doesn't reflect it

**STATUS:** 🔴 Not linked

**ACTION TAKEN:** Implemented **Option A — AI reads both tables** (highest impact, lowest risk):

- `generate-health-insights` now fetches BOTH `diary_health_log` (via lifestyle_daily_summary symptoms) AND `cycle_daily_log` — AI sees complete symptom picture
- `analyze-routine` now fetches BOTH `diary_health_log` AND `cycle_daily_log` with explicit "Cross-reference these cycle symptoms with diary health log entries" instruction
- AI can now correlate diary symptoms with cycle phase and daily logs

**Why Option A over bidirectional sync:** Full bidirectional sync between tables is complex, fragile, and risks creating duplicate data. Read-only cross-referencing in AI analysis gives the same analytical benefit without data duplication risks.

---

## Item 6 — AI Glucose Coach: Cycle-Aware Glucose Analysis

**INVESTIGATION:**
- `analyze-glucose` edge function fetches CGM data, meals, medications, biomarkers, exercise, stress, sleep, routine checkins
- Profile select: `"name, date_of_birth, gender"` — NO `cycle_tracking_enabled`
- `formatGlucoseContext()` builds context — NO cycle section
- `buildSystemPrompt()` has diabetes/pre-diabetes context but NO cycle awareness
- **Critical gap:** Insulin sensitivity decreases during luteal phase, causing 10-20% higher glucose readings. Without cycle context, AI flags these as dietary problems.

**STATUS:** 🔴 Not linked

**ACTION TAKEN:**

**A. Updated profile select** to include `cycle_tracking_enabled`

**B. Added cycle data fetching** (conditional):
- Fetches `menstrual_cycles` (last 3 cycles)

**C. Added cycle section to `formatGlucoseContext()`:**
- Recent cycle history + current phase computation
- Detailed glucose-cycle instructions:
  - Luteal phase: insulin sensitivity DECREASES, 10-20% higher readings are NORMAL
  - Menstrual: variable glucose is common
  - Follicular: best insulin sensitivity, lowest readings expected
  - Don't recommend dietary changes based solely on luteal-phase spikes
  - Compare same cycle phases week-over-week (not luteal vs follicular)
  - Suggest food response testing during follicular phase for accuracy

**D. Updated `buildSystemPrompt()`** pattern detection section:
- Added cycle-glucose correlation instruction

---

## FINAL SUMMARY

### Summary Table

| # | Item | Status | Action Taken |
|---|------|--------|-------------|
| 1 | Cycle Phase Helper | 🔴 → ✅ Fixed | Added `getCurrentPhase()` convenience method to CycleTrackingService |
| 2 | Cycle-Aware Health Scoring | 🔴 → ✅ Fixed | Added `cycle_context` annotation to HealthScore with phase-specific adjustments. Injected CycleTrackingService. |
| 3 | AI Insights + Cycle Data | 🔴 → ✅ Fixed | Added cycle data fetch + context section + system prompt cycle awareness to generate-health-insights |
| 4 | Routine Review + Cycle Data | 🔴 → ✅ Fixed | Added cycle data fetch + adherence context + daily log cross-reference to analyze-routine |
| 5 | Diary ↔ Cycle Log | 🔴 → ✅ Fixed | Option A: AI reads both diary_health_log and cycle_daily_log for unified symptom analysis |
| 6 | Glucose Coach + Cycle Data | 🔴 → ✅ Fixed | Added cycle data fetch + insulin sensitivity context + phase-aware glucose analysis to analyze-glucose |

### Files Modified (5)

| File | Changes |
|------|---------|
| `src/app/core/services/cycle-tracking.service.ts` | Added `getCurrentPhase()` convenience wrapper that checks enabled state + returns today's phase |
| `src/app/core/services/health-score.service.ts` | Added `CycleTrackingService` import + injection. Added `CycleAdjustment`, `CycleContext` interfaces. Added `cycle_context` to `HealthScore`. Added cycle annotation in `computeScore()`. Added `getCycleAdjustments()` method. |
| `supabase/functions/generate-health-insights/index.ts` | Added `cycle_tracking_enabled` to profile select. Added conditional cycle data fetch (menstrual_cycles + cycle_daily_log). Added cycle section to `formatHealthContext()`. Updated SYSTEM_PROMPT with cycle awareness. |
| `supabase/functions/analyze-routine/index.ts` | Added `cycle_tracking_enabled` to profile select. Added conditional cycle data fetch (menstrual_cycles + cycle_daily_log). Added `cycleData` + `cycleDailyLog` to `formatReviewContext()`. Added cycle section with adherence context + symptom cross-reference. |
| `supabase/functions/analyze-glucose/index.ts` | Added `cycle_tracking_enabled` to profile select. Added conditional cycle data fetch. Added cycle section to `formatGlucoseContext()` with insulin sensitivity instructions. Updated `buildSystemPrompt()` pattern detection. |

### Services with New DI Injection

| Service | New Injection |
|---------|---------------|
| `health-score.service.ts` | `CycleTrackingService` (via `inject()`) |

### Edge Functions Modified (3)

| Edge Function | Changes |
|---------------|---------|
| `generate-health-insights` | Cycle data fetch + context section + system prompt |
| `analyze-routine` | Cycle data fetch + adherence context + daily log cross-reference |
| `analyze-glucose` | Cycle data fetch + insulin sensitivity context + pattern detection |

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
supabase functions deploy analyze-glucose --no-verify-jwt --project-ref uzyxzlntgsgcwsxpxbru
```

### Key Architectural Decisions

1. **Conditional feature gate:** All cycle logic is gated behind `cycle_tracking_enabled` on the profile. If not enabled, zero cycle queries are made and no cycle context is added. This ensures male profiles and users who haven't enabled tracking are unaffected.

2. **Annotation, not modification:** Health scores are NOT modified. Raw pillar scores remain accurate. `cycle_context` is an annotation layer that tells the UI and AI how to interpret the scores in the context of the menstrual cycle.

3. **Phase computation in edge functions:** Each edge function computes the current cycle phase locally from `menstrual_cycles.period_start` data rather than calling the frontend's `CycleTrackingService`. This keeps edge functions self-contained and avoids cross-layer dependencies.

4. **Option A for cross-referencing:** Instead of bidirectional data sync between `diary_health_log` and `cycle_daily_log`, both tables are simply read by AI functions and presented together. This gives the AI a complete symptom picture without fragile data duplication.

5. **Fire-and-forget cycle context in scoring:** The cycle annotation in `computeScore()` is wrapped in a try/catch — if cycle data fails to load, the score still computes normally. Cycle context is additive, never blocking.

6. **Edge function cycle data is small:** Only fetches last 3 cycles and 7-14 days of daily logs. Minimal token cost impact on AI calls while providing comprehensive cycle context.
