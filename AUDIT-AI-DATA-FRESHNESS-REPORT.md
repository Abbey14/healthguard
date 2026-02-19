# AUDIT REPORT: AI Module Data Freshness Check
## Date: 2026-02-19

---

## 1. Data Source Matrix

### What `build-patient-context.ts` includes (6 builder functions):

| Function | Tables Queried | Data Window |
|----------|---------------|-------------|
| `buildBodyCompSection` | `body_composition` | Latest 1 entry |
| `buildWearableSection` | `wearable_data` | Last 30 days |
| `buildLifestyleSection` | `lifestyle_daily_summary` | Last 30 days |
| `buildAdherenceSection` | `checklist_adherence` | Last 30 days |
| `buildMedicationAdherenceSection` | `medications_tracker`, `medication_adherence`, `medication_incidents` | Current meds + last 30 days |
| `buildBiomarkerTrendSection` | `biomarker_history`, `treatment_targets` | All historical data |

### What each AI module ALSO fetches directly (via PatientContext):

| Table | Source |
|-------|--------|
| `user_profiles` / `health_profiles` | Patient demographics, DOB, gender, height, weight |
| `medications_tracker` + `medicines` | Current medications with salt composition, drug class |
| `health_events` | Medical conditions, surgical history |
| `medical_record_results` | Lab test results with values, ranges, statuses |
| `diagnostic_reports` | D1 findings, D2 specialist results, CMO summary |

---

### Full Module × Data Source Matrix

| Data Source | In build-patient-context? | Diagnosis (D2) | Treatment | Pharmacologist (D2) | CMO Synthesis | AI Chat |
|-------------|:------------------------:|:--------------:|:---------:|:------------------:|:-------------:|:-------:|
| **health_profiles / user_profiles** | — (direct) | ✅ | ✅ | ✅ | ✅ | ✅ |
| **medical_conditions / health_events** | — (direct) | ✅ | ✅ | ✅ | ✅ | ✅ |
| **medications_tracker + medicines** | — (direct) | ✅ | ✅ | ✅ | ✅ | ✅ |
| **medical_record_results** | — (direct) | ✅ | ✅ | ✅ | ✅ | ✅ |
| **biomarker_history** | ✅ `buildBiomarkerTrendSection` | ✅¹ | ✅ | ❌ | ✅ | ✅ |
| **body_composition** | ✅ `buildBodyCompSection` | ✅ | ✅ | ❌ | ✅ | ✅ |
| **wearable_data** | ✅ `buildWearableSection` | ✅ | ✅ | ❌ | ✅ | ✅ |
| **lifestyle_daily_summary** | ✅ `buildLifestyleSection` | ✅ | ✅ | ❌ | ✅ | ✅ |
| **checklist_adherence** | ✅ `buildAdherenceSection` | ✅ | ✅ | ❌ | ✅ | ✅ |
| **medication_adherence** | ✅ `buildMedicationAdherenceSection` | ❌² | ✅ | ❌ | ❌² | ❌³ |
| **medication_incidents** | ✅ (within MedAdherence) | ❌² | ✅ | ❌ | ❌² | ❌³ |
| **treatment_targets** | ✅ (within BiomarkerTrends) | ✅¹ | ✅ | ❌ | ✅ | ✅ |
| **allergies** | — (direct in chat) | ❌ | ❌ | ❌ | ❌ | ✅ |
| **family_history** | — (direct in chat) | ❌ | ❌ | ❌ | ❌ | ✅ |
| **surgical_history** | — (direct in chat) | ❌ | ❌ | ❌ | ❌ | ✅ |
| **cgm_daily_summary** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **cgm_meal_correlations** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **cgm_food_scores** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **cgm_insights** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **menstrual_cycles** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌⁴ |
| **cycle_daily_log** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **cycle_predictions** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **perimenopause_tracking** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **routine_blueprint** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **routine_checkin** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **diary_food_entries** | ❌⁵ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **diary_drink_entries** | ❌⁵ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **diary_supplement_entries** | ❌⁵ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **diary_exercise_entries** | ❌⁵ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **samsung_sleep** | ❌⁶ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **samsung_daily_activity** | ❌⁶ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **samsung_stress** | ❌⁶ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **samsung_hrv** | ❌⁶ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **samsung_spo2** | ❌⁶ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **samsung_blood_pressure** | ❌⁶ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **health_scores** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **daily_health_scores** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

**Footnotes:**
1. ¹ `run-specialist-batch` and `run-cmo-synthesis` call `buildBiomarkerTrendSection`; `run-full-diagnosis` does NOT
2. ² Diagnosis pipeline calls builders individually — it calls `buildAdherenceSection` but NOT `buildMedicationAdherenceSection`
3. ³ Chat builds adherence context from `checklistService.buildAdherenceContext()` (aggregate only), not per-medication
4. ⁴ Chat has basic women's health from profile (regularity, cycle length, PCOD) but NOT actual cycle tracking data
5. ⁵ `lifestyle_daily_summary` is a pre-aggregated summary table; raw diary entries are NOT queried
6. ⁶ Samsung Health data is imported into `wearable_data` table; raw samsung_* tables are NOT queried by AI

---

## 2. Missing Data Sources (Prioritized)

### 🔴 CRITICAL — Would significantly change AI recommendations if included

| Missing Source | Why Critical | Affected Modules |
|---------------|-------------|-----------------|
| **CGM data** (`cgm_daily_summary`, `cgm_meal_correlations`, `cgm_food_scores`) | CGM data shows real-time glucose patterns, time-in-range, glycemic variability. For diabetic/pre-diabetic patients, this is THE most important daily metric. The endocrinologist, nutritionist, and CMO cannot see glucose trends. | Diagnosis, Treatment, CMO, Chat |
| **Medication adherence (per-med)** in Diagnosis | `buildMedicationAdherenceSection` exists but is NOT called by `run-specialist-batch` or `run-cmo-synthesis` (only by treatment pipeline). Specialists diagnosing a patient cannot see if they're actually taking their medications. A patient showing "high LDL" who is skipping statins 50% of the time gets a very different diagnosis than one who is fully adherent. | Diagnosis (specialist-batch, CMO), Pharmacologist |
| **Per-medication adherence** in Pharmacologist | `run-pharmacologist` doesn't call ANY context builders. It only sees basic medication list. Cannot assess side effects, adherence patterns, or incidents. | Pharmacologist (D2) |
| **Menstrual cycle tracking** (`menstrual_cycles`, `cycle_daily_log`) | For female patients, cycle phase affects hormone levels, iron, thyroid interpretation. The endocrinologist and hematologist need this. Current cycle data (last period date, cycle day, predicted ovulation) is missing entirely. | Diagnosis, Treatment, Chat |

### 🟡 IMPORTANT — Would improve AI quality

| Missing Source | Why Important | Affected Modules |
|---------------|-------------|-----------------|
| **Allergies** in Diagnosis/Treatment | Allergies table is only included in Chat context. Diagnosis specialists and treatment engine cannot see allergies — a significant safety gap for medication recommendations. | Diagnosis, Treatment |
| **Family history** in Diagnosis/Treatment | Only included in Chat. For diagnosis, family history of diabetes, heart disease, cancer etc. is critical context for risk assessment. | Diagnosis, Treatment |
| **Surgical history** in Diagnosis/Treatment | Only included in Chat. Post-surgical patients may have specific lab patterns. | Diagnosis, Treatment |
| **`run-full-diagnosis` missing biomarker trends** | `run-specialist-batch` has `buildBiomarkerTrendSection`, but `run-full-diagnosis` does NOT. If the legacy full-diagnosis path is ever used, it lacks longitudinal biomarker data. | run-full-diagnosis |
| **Health scores / daily scores** | Health score trends over time could provide useful context about overall trajectory. Not queried by any AI module. | All |
| **Routine data** (`routine_blueprint`, `routine_checkin`) | The routine system shows daily habits, medication timing, and check-in completion. Could enrich lifestyle assessment. | All |
| **Perimenopause tracking** | For perimenopausal women, symptom tracking data is critical for endocrine assessment. | Diagnosis, Treatment |

### 🟢 NICE TO HAVE — Supplementary data

| Missing Source | Notes | Affected Modules |
|---------------|-------|-----------------|
| **Raw diary entries** (`diary_food_entries`, etc.) | `lifestyle_daily_summary` provides aggregated patterns. Raw entries would add granularity but significantly increase token count. | — |
| **Samsung raw tables** (`samsung_sleep`, etc.) | Samsung data is imported into `wearable_data`. Raw tables would be redundant UNLESS `wearable_data` import is stale. | — |
| **`generate-treatment-alternative`** context | This function has minimal context — only reads `treatment_plans.tier_assessments`. Could benefit from body comp/lifestyle for better alternatives. | Treatment alternatives |
| **cgm_insights** | Pre-generated AI insights about CGM patterns. Useful but potentially circular (AI reading its own insights). | Chat |

---

## 3. Freshness Verification

### Does "regenerate" fetch fresh data?

| Module | Regenerate Behavior | Fresh Data? |
|--------|-------------------|:-----------:|
| **Diagnosis** | `runSpecialistAnalysis()` resets D2 state, re-runs entire pipeline. Each edge function builds context from DB. | ✅ YES |
| **Treatment** | `regeneratePlan()` archives old plan, creates new DB record, re-runs full 5-step pipeline. | ✅ YES |
| **Chat** | `sendMessage()` rebuilds profile context from 12+ services on every message. | ✅ YES |
| **D1 Triage** | Standalone function, loads all data fresh from DB. | ✅ YES |

### Is there any caching that could serve stale data?

| Layer | Caching? | Risk |
|-------|:--------:|:----:|
| Frontend services | ❌ No caching | None |
| Edge functions | ❌ No caching (each invocation fresh) | None |
| Supabase queries | ❌ No `.cache()` or memoization | None |
| Browser/HTTP cache | N/A (Supabase uses POST for functions) | None |

**Verdict: ✅ No stale data risk from caching.**

### Are queries using proper ordering and filtering?

| Query | Ordering | Filtering | ✅/⚠️ |
|-------|----------|-----------|:------:|
| `body_composition` | `measured_at DESC, LIMIT 1` | `user_id + profile_id` | ✅ |
| `wearable_data` | `date DESC, LIMIT 30` | `user_id + profile_id + ≥30 days ago` | ✅ |
| `lifestyle_daily_summary` | `date DESC` | `user_id + profile_id + ≥30 days ago` | ✅ |
| `checklist_adherence` | `date ASC` | `user_id + profile_id + ≥30 days ago` | ✅ |
| `medication_adherence` | `date ASC` | `user_id + profile_id + ≥30 days ago` | ✅ |
| `medications_tracker` | Default | `status = 'current'` (in MedAdherence) | ✅ |
| `biomarker_history` | `report_date ASC` | `user_id + profile_id` (ALL history) | ✅ |
| `treatment_targets` | Default | `status = 'active'` | ✅ |
| `medications_tracker` (PatientContext) | Default | `user_id` only — **no status filter** | ⚠️ May include discontinued meds |
| `health_events` | Default | `user_id + profile_id` only | ✅ |

---

## 4. Specific Inconsistencies Found

### A. Diagnosis pipeline calls individual builders — missing 2 sections

**`run-specialist-batch`** calls:
- ✅ buildBodyCompSection
- ✅ buildWearableSection
- ✅ buildLifestyleSection
- ✅ buildAdherenceSection
- ✅ buildBiomarkerTrendSection
- ❌ **buildMedicationAdherenceSection** — NOT called

**`run-cmo-synthesis`** calls:
- ✅ buildBodyCompSection
- ✅ buildWearableSection
- ✅ buildLifestyleSection
- ✅ buildAdherenceSection
- ✅ buildBiomarkerTrendSection
- ❌ **buildMedicationAdherenceSection** — NOT called

**Treatment pipeline** uses `buildFullPatientBodyContext()` which calls ALL 6 builders including `buildMedicationAdherenceSection`. ✅

### B. `run-pharmacologist` has NO context builders at all

The pharmacologist sees: patient profile, medications, health events, test results, and specialist findings.

It does NOT see: body composition, wearable data, lifestyle patterns, adherence data, biomarker trends, or medication adherence per-dose data.

This is a significant gap — the pharmacologist reviewing drug interactions should know:
- Is the patient taking the medications consistently?
- Are there active side effects/incidents?
- What is the patient's body weight (for dose calculations)?

### C. `run-full-diagnosis` is missing biomarker trends

Unlike `run-specialist-batch`, the legacy `run-full-diagnosis` function does NOT call `buildBiomarkerTrendSection`. If this path is ever triggered, longitudinal biomarker data is absent.

### D. No AI module sees allergies, family history, or surgical history (except Chat)

These are only available in the Chat `buildProfileContext()`. The PatientContext interface used by diagnosis/treatment does NOT include these fields. This means:
- A cardiologist specialist doesn't know if the patient's father died of heart attack at 45
- A treatment recommendation might suggest a medication the patient is allergic to
- Surgical history context (e.g., gastric bypass affecting medication absorption) is invisible

### E. CGM data is completely invisible to ALL AI modules

Despite having 4 CGM tables with rich glucose data, NO AI module queries them. For the ~30% of users who may have CGM data, the endocrinologist, nutritionist, metabolic specialist, and CMO are all blind to glucose patterns.

---

## 5. Summary

| Module | Uses Latest Data? | Missing Critical Sources | Fix Required? |
|--------|:-----------------:|------------------------|:-------------:|
| **D1 Triage** | ✅ Fresh | None (uses its own KB) | No |
| **D2 Specialists** (`run-specialist-batch`) | 🟡 Mostly Fresh | Per-medication adherence, CGM, allergies, family history, cycle data | **Yes** |
| **D2 Pharmacologist** (`run-pharmacologist`) | 🔴 Incomplete | ALL context builders missing (body comp, wearable, lifestyle, adherence, medication adherence, biomarker trends), allergies | **Yes** |
| **D2 CMO** (`run-cmo-synthesis`) | 🟡 Mostly Fresh | Per-medication adherence, CGM, allergies, family history, cycle data | **Yes** |
| **Treatment Pipeline** (tier/specialist/pharm/synthesis) | ✅ Most Complete | CGM, allergies, family history, cycle data | Yes (lower priority) |
| **Treatment Alternative** (`generate-treatment-alternative`) | 🔴 Minimal Context | Everything except treatment_plans | **Yes** |
| **AI Doctor Chat** | ✅ Most Complete (13 context builders) | CGM, cycle tracking data, per-med adherence, routine data | Yes (lower priority) |
| **Legacy Full Diagnosis** (`run-full-diagnosis`) | 🟡 Mostly Fresh | Biomarker trends, medication adherence, CGM, etc. | Yes (if still used) |

---

## 6. Recommended Fixes (Priority Order)

### Priority 1 — Add to `build-patient-context.ts`:

1. **`buildCGMSection()`** — Query `cgm_daily_summary` (last 14 days), include TIR, mean glucose, coefficient of variation, time below/above range
2. **`buildCycleSection()`** — Query `menstrual_cycles` (last 3 cycles), `cycle_daily_log` (current cycle), include current cycle day, phase, symptoms
3. Add `allergies`, `family_history`, `surgical_history` fields to `PatientContext` interface

### Priority 2 — Fix calling patterns:

4. **`run-specialist-batch`**: Add `buildMedicationAdherenceSection` to the Promise.all
5. **`run-cmo-synthesis`**: Add `buildMedicationAdherenceSection` to the Promise.all
6. **`run-pharmacologist`**: Add ALL context builders (or at minimum: body comp, medication adherence, biomarker trends)
7. **`run-full-diagnosis`**: Add `buildBiomarkerTrendSection` and `buildMedicationAdherenceSection`

### Priority 3 — Add allergies/family/surgical to diagnosis:

8. Add `allergies`, `family_history`, `surgical_history` queries to `run-specialist-batch`, `run-cmo-synthesis`, and treatment functions
9. Update `PatientContext` interface to include these fields
10. Update `buildPatientSummary()` in prompt-builder.ts to render them

### Priority 4 — Lower priority improvements:

11. Add `buildCGMSection` to all AI modules
12. Add `buildCycleSection` to diagnosis and treatment
13. Improve `generate-treatment-alternative` context
14. Add health_scores trends to patient context

---

*This audit is READ-ONLY. No code was modified. Recommended fixes should be implemented after review and prioritization.*
