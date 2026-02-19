# HEALTHGUARD SANITIZATION — PART 2 REPORT
## Bug Fixes: Stale Data, Missing Triggers, Broken Chains

**Generated:** 2026-02-18
**Supabase Project:** uzyxzlntgsgcwsxpxbru

---

## Item 1 — Health Score Recomputation Triggers

**INVESTIGATION:**
- `HealthScoreService.computeScore(profileId, targetDate?)` is the main method — gathers data from 5 pillars (Cardiovascular 25%, Recovery/Sleep 25%, Physical Fitness 20%, Stress/Mental 15%, Body/Metabolic 15%), computes scores, saves to DB via `saveScore()`
- `shouldRecompute()` checks if last computation was > 24 hours ago
- **Who calls it?**
  - `dashboard.component.ts` — on init, calls `loadHealthScores()` which calls `computeScore()` if stale
  - `samsung-health-import.service.ts` (line ~466-469) — ✅ already triggers recompute after import
  - `records.service.ts` — ❌ NO health score trigger after backfill-biomarkers completes
  - `body-composition.component.ts` — ❌ NO health score trigger after saving weight/body comp
  - Diary entries — no trigger (acceptable per spec: "Don't trigger on every diary entry")

**STATUS:** 🔴 Broken — Records and Body Composition don't trigger health score recompute

**ACTION TAKEN:**

**A. `src/app/core/services/records.service.ts`:**
- Imported `HealthScoreService`
- Injected `private healthScoreService: HealthScoreService` in constructor
- Added fire-and-forget recompute after backfill-biomarkers completes (around line 496-504):
```typescript
// Recompute health scores with new biomarker data (fire-and-forget)
const scoreProfileId = this.healthProfileService.activeProfileId();
if (scoreProfileId) {
  this.healthScoreService.computeScore(scoreProfileId).then(score => {
    console.log(`[RecordsService] Health score recomputed after backfill: ${score.overall_score}`);
  }).catch(err => {
    console.warn('[RecordsService] Health score recomputation failed:', err);
  });
}
```

**B. `src/app/features/body-composition/body-composition.component.ts`:**
- Imported `HealthScoreService` and `HealthProfileService`
- Injected both in constructor
- Added fire-and-forget recompute after **both** `saveQuickWeight()` (line ~959) and `saveEntry()` (line ~1163):
```typescript
// Fire-and-forget: recompute health scores with new body data
const pid = this.healthProfileService.activeProfileId();
if (pid) this.healthScoreService.computeScore(pid).catch(() => {});
```

**Samsung import:** Already handled (line ~466-469) — no change needed.

---

## Item 2 — Checklist Without Treatment Plan (Empty State)

**INVESTIGATION:**
- `generate-checklist` edge function ONLY uses `treatment_plans` table as data source
- Requires `treatment_plan_id` parameter — returns error if no plan found
- Frontend empty state previously showed only a "Generate from Treatment Plan" button — useless for users without treatment plans
- The edge function does NOT pull from `medications_tracker` or `routine_blueprint`

**STATUS:** 🟡 Partially working — checklist works when treatment plan exists, but empty state gives no guidance

**ACTION TAKEN:**

Updated `src/app/features/checklist/checklist.component.ts` empty state UI:
- Added clear messaging: "Generate your daily action checklist from your treatment plan, or add custom items manually."
- Added 3 navigation pill-buttons to help users get started:
  - 📊 **Get Treatment Plan** → routes to `/treatment`
  - 💊 **Add Medications** → routes to `/medications`
  - 🔄 **Set Up Routine** → routes to `/my-routine`
- Added `Router` import and injection (as `public` for template access)
- Added border separator and "Or set up your health data first:" helper text

**Note:** The `generate-checklist` edge function was NOT updated to pull from medications/routine as additional data sources. That would be a larger enhancement (modifying edge function logic + redeployment). The current fix improves the user experience by guiding users to set up their data first.

---

## Item 3 — Exercise Deduplication

**INVESTIGATION:**
- `health-score.service.ts` Physical Fitness pillar reads from:
  - `samsung_exercises` — Samsung Health exercise sessions
  - `samsung_daily_activity` — Samsung Health daily step/calorie totals
- It does **NOT** read from:
  - `diary_exercise_entries` — diary-logged exercises
  - `routine_blueprint` — routine check-ins
- Therefore: **NO double-counting risk** — health scoring only uses Samsung wearable data as its exercise source
- `diary_exercise_entries` is a separate table used only for diary display purposes
- The routine auto-populate system checks routine completion independently and doesn't feed into health scoring

**STATUS:** ✅ Already fine — no double-counting exists

**ACTION TAKEN:** No action needed. Health score exercise pillar reads exclusively from Samsung wearable data (`samsung_exercises` + `samsung_daily_activity`). Diary exercise entries are a separate tracking surface with no overlap.

---

## Item 4 — Medical Record → Health Score → Insights Full Chain

**INVESTIGATION:**
The actual chain traced:
```
Upload PDF/image
  → ✅ Call process-medical-record edge function
  → ✅ Save results to medical_record_results
  → ✅ Call backfill-biomarkers (fire-and-forget)
  → ✅ Save to biomarker_history
  → ❌ Trigger health score recompute ← MISSING (before fix)
  → ✅ Show notification "Report processed"
```

- `records.service.ts` calls `backfill-biomarkers` after record processing completes
- After backfill, it calls `longitudinalService.refreshAllTargets()` (fire-and-forget)
- But it did **NOT** call `healthScoreService.computeScore()` — chain broke at step 5

**STATUS:** 🔴 Broken — chain broke at health score recompute (same root cause as Item 1)

**ACTION TAKEN:** Same fix as Item 1A — added health score recompute trigger to `records.service.ts` after backfill completes. The full chain is now:
```
Upload PDF → process-medical-record → save results → backfill-biomarkers
  → biomarker_history updated
  → longitudinalService.refreshAllTargets() (fire-and-forget)
  → healthScoreService.computeScore() (fire-and-forget) ← NEW
```

---

## Item 5 — AI Doctor Chat: Does It Know the Patient?

**INVESTIGATION:**
- `ai-doctor-chat` edge function receives `profileContext` from the **frontend** (not self-built server-side)
- `chat.service.ts` builds a COMPREHENSIVE patient context string with **7+ data sources**:
  1. **(5a)** Profile data — name, age, gender, medical conditions
  2. **(5b)** Medical records summary — latest blood work results
  3. **(5c)** Personalized targets — biomarker targets from longitudinal service
  4. **(5d)** Health events — recent health events timeline
  5. **(5e)** Medications tracker — active medications with dosages
  6. **(5f)** Diagnostic intelligence — triage results, risk assessments
  7. **(5g)** Body composition — latest weight, BMI, body fat %
- This rich context is passed as `profileContext` in the chat request body
- `ai-doctor-chat` edge function uses `buildSystemPrompt(doctorName, profileContext)` from a separate `system-prompt.ts` file to inject the patient data into the AI system prompt
- The doctor has full knowledge of the patient's conditions, medications, biomarkers, and recent health data

**STATUS:** ✅ Already fine — AI Doctor Chat has comprehensive patient context

**ACTION TAKEN:** No action needed. The chat system already builds rich patient context client-side (7+ data sources) and sends it to the edge function. The AI doctor has full visibility into the patient's health data.

---

## Item 6 — Treatment Accept → Auto-Add to Medications

**INVESTIGATION:**
- `treatment.service.ts` → `finalizePlan()` method (line ~711) already handles auto-adding supplements to medications tracker
- When a treatment plan is finalized with accepted items:
  - Calls `addSupplementToTracker()` for each accepted supplement
  - Also handles escalated supplements (dosage upgrades)
  - Inserts into `medications_tracker` with `source: 'treatment_plan'`
- The flow: Treatment plan generated → User reviews items → User accepts/rejects → `finalizePlan()` → accepted supplements auto-added to `medications_tracker`

**STATUS:** ✅ Already fine — treatment finalization auto-adds accepted supplements to medications tracker

**ACTION TAKEN:** No action needed. The `finalizePlan()` method in `treatment.service.ts` already auto-creates `medications_tracker` entries for accepted supplements/medications from the treatment plan.

---

## FINAL SUMMARY

### Summary Table

| # | Item | Status | Action Taken |
|---|------|--------|-------------|
| 1 | Health Score Triggers | 🔴 Broken | Added recompute triggers to `records.service.ts` (after backfill) and `body-composition.component.ts` (after weight/entry save). Samsung import already had trigger. |
| 2 | Empty Checklist | 🟡 Partially working | Updated empty state UI with navigation links to Treatment Plan, Medications, and Routine pages |
| 3 | Exercise Dedup | ✅ Already fine | No double-counting — health score reads only from Samsung wearable data, not diary |
| 4 | Record → Score Chain | 🔴 Broken | Fixed — same as Item 1. Added health score recompute after backfill in records.service.ts |
| 5 | Doctor Chat Context | ✅ Already fine | Chat already has comprehensive 7-source patient context built client-side |
| 6 | Treatment → Meds | ✅ Already fine | `finalizePlan()` already auto-adds accepted supplements to medications tracker |

### Files Modified (3)

| File | Changes |
|------|---------|
| `src/app/core/services/records.service.ts` | Added `HealthScoreService` import + constructor injection + fire-and-forget health score recompute after backfill |
| `src/app/features/body-composition/body-composition.component.ts` | Added `HealthScoreService` + `HealthProfileService` imports + constructor injection + fire-and-forget recompute after `saveQuickWeight()` and `saveEntry()` |
| `src/app/features/checklist/checklist.component.ts` | Added `Router` import + constructor injection + updated empty state with navigation links to treatment/medications/routine |

### Edge Functions Modified

**None.** All fixes were frontend-only. No edge function redeployment needed for Part 2.

### Build + Deploy

```bash
# Build — VERIFIED ✅ (0 errors, warnings only)
ng build --configuration production

# Deploy frontend
firebase deploy --only hosting
```

**Note:** Firebase deploy requires active authentication. Run `firebase login --reauth` if auth has expired.

### Key Findings

1. **Samsung import was already wired up** — it already calls health score recompute after import completes. Records and body composition were the only gaps.

2. **AI Doctor Chat is more sophisticated than expected** — the frontend builds a rich patient context from 7+ data sources before sending to the edge function. No server-side context building needed.

3. **Treatment auto-add already works** — `finalizePlan()` handles the full flow of adding accepted supplements to the medications tracker. This was already implemented.

4. **No exercise double-counting** — health scoring exclusively uses Samsung wearable data for the fitness pillar. Diary exercise entries are a separate UI surface with no overlap in scoring.

5. **Checklist edge function could be enhanced** — the `generate-checklist` function only uses treatment plans as a data source. A future enhancement could add medications and routine as fallback sources for users without treatment plans.
