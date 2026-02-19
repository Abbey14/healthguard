# HEALTHGUARD SANITIZATION — PART 1 REPORT
## Security Cleanup + Dead Code Removal

**Generated:** 2026-02-18
**Supabase Project:** uzyxzlntgsgcwsxpxbru

---

## Item 1 — Delete `run-sql-fix` Edge Function

**INVESTIGATION:**
- Read `supabase/functions/run-sql-fix/index.ts` (26 lines)
- **NOT an arbitrary SQL executor** despite the misleading name. It is a hardcoded one-shot function that calls `supabase.storage.updateBucket("chat-attachments", {...})` to make the bucket public and allow PDF/audio MIME types with a 10 MB limit
- No authentication check — anyone can invoke it
- `grep "run-sql-fix" src/` → **0 references in frontend**
- Deployed on Supabase as `run-sql-fix` (version 1, slug `ad2c4787`)

**STATUS:** ⚠️ Needs action — not a critical SQL injection risk as initially feared, but still an unauthenticated admin utility that has already served its purpose (the `chat-attachments` bucket is already configured correctly)

**ACTION TAKEN:** No action taken (report only). Recommendation: **undeploy from production**, keep source code in repo.

---

## Item 2 — Audit Debug/Admin Edge Functions

**INVESTIGATION:**

| Function | Frontend Refs | Auth Check | Purpose |
|---|---|---|---|
| `backfill-biomarkers` | **3 files** (settings.component.ts, records.service.ts, longitudinal.service.ts) | ❌ None | Populates `biomarker_history` from `medical_record_results`. Called fire-and-forget after report processing |
| `debug-missing-tests` | **0 files** | ❌ None (auto-discovers first user if no `user_id` provided!) | Diagnostic: finds why tests are missing from `biomarker_history` |
| `audit-test-statuses` | **1 file** (diagnostic.service.ts) | ❌ None | AI-powered audit of ALL test result statuses using Claude Opus |
| `resolve-unknown-statuses` | **0 files** | ❌ None | 4-layer unknown status resolver with AI, `dry_run` mode |

**Decision per function:**

1. **`backfill-biomarkers`** → Called from frontend (3 services) → **KEEP but needs auth check** (ongoing production tool)
2. **`debug-missing-tests`** → 0 frontend refs → **UNDEPLOY** (one-time debug tool, keep source)
3. **`audit-test-statuses`** → Called from frontend (1 service) → **KEEP but needs auth check**
4. **`resolve-unknown-statuses`** → 0 frontend refs → **UNDEPLOY** (one-time migration tool, keep source)

**STATUS:** ⚠️ 2 to undeploy, 2 need auth added

**ACTION TAKEN:** No action taken (report only). Recommendations:
- Undeploy `debug-missing-tests` and `resolve-unknown-statuses`
- Add auth check to `backfill-biomarkers` and `audit-test-statuses`

---

## Item 3 — Verify `diary-photos` Storage Bucket

**INVESTIGATION:**
- `grep "diary-photos" src/` → **0 references in frontend**
- `grep "diary-photos" supabase/` → **0 references anywhere**
- Storage buckets query: **`diary-photos` bucket does NOT exist**
- Existing buckets: `body-composition-scans`, `chat-attachments`, `diary-voice-notes`, `medical-records`
- Photo meal builder stores `photo_url` as a **compressed data URL** (base64) directly in the `custom_meals.photo_url` DB column — it does NOT upload photos to any storage bucket
- Flow: camera capture → compress to data URL → store data URL string in DB → display via `<img [src]="meal.photo_url">`

**STATUS:** ✅ Already fine — no bucket needed

**ACTION TAKEN:** No action needed. The photo meal builder uses inline data URLs, not storage uploads. No `diary-photos` bucket is referenced or required.

---

## Item 4 — Verify `diary_dismissed_suggestions` Table

**INVESTIGATION:**
- `grep "diary_dismissed_suggestions" src/` → **1 file** (`diary-categories.service.ts`) with 2 methods:
  - `upsert()` into the table (dismiss a suggestion)
  - `select()` from the table (check if suggestion is dismissed)
- Table **EXISTS in database** with columns: `id (uuid)`, `profile_id (uuid)`, `pattern_signature (text)`, `dismissed_at (timestamptz)`
- Row count: **0 rows** (no suggestions dismissed yet)
- RLS policy: ✅ `"Users manage own dismissed suggestions"` — ALL operations, `profile_id` matched via `health_profiles.auth_user_id = auth.uid()`
- `grep "diary_dismissed_suggestions" supabase/migrations/` → **0 results** — table was created via Supabase MCP, not in tracked SQL migration files

**STATUS:** ✅ Already fine

**ACTION TAKEN:** No action needed. Table exists, has proper RLS, and is actively referenced by `diary-categories.service.ts`. Note: table has no corresponding migration file for reproducibility.

---

## Item 5 — Identify Duplicate Speech-to-Text Function

**INVESTIGATION:**

| | `speech-to-text` | `transcribe-voice` |
|---|---|---|
| **Provider** | Deepgram (nova-2) | ElevenLabs (scribe_v1) |
| **Input** | `{ audio: base64, mimeType, language }` | `{ audio_base64, content_type }` |
| **Output** | `{ transcript, confidence, language }` | `{ transcript, language_code }` |
| **Features** | Multi-language (hi, en, hi-en), confidence score | Auto language detection |
| **CORS** | ✅ Yes | ❌ No CORS headers |
| **Lines** | 115 | 90 |
| **Frontend refs** | **2 files** (audio.service.ts, diary.service.ts) | **0 files** |

The frontend exclusively uses `speech-to-text` (Deepgram). `transcribe-voice` (ElevenLabs) is **never called by the frontend** and was likely an earlier experimental alternative.

**STATUS:** ⚠️ Needs action — `transcribe-voice` is unused

**ACTION TAKEN:** No action taken (report only). Recommendation: **undeploy `transcribe-voice`** from production. Keep source code in repo. `speech-to-text` (Deepgram) is the active one.

---

## Item 6 — Check `/wearable-data` Orphaned Route

**INVESTIGATION:**
- Route exists in `app.routes.ts` line 49: `path: 'wearable-data'` → lazy-loads `WearableDataComponent`
- Component exists: `src/app/features/wearable-data/wearable-data.component.ts` + `wearable-data.routes.ts`
- **6 files reference** `wearable-data`:
  - `app.routes.ts` — route definition
  - `wearable-data.routes.ts` — route config
  - `wearable-data.component.ts` — the component itself
  - `dashboard.component.ts` — **2 navigation links** ("View Details →" and "Quick Log →" in Health Snapshot widget)
  - `header.component.ts` — page title mapping: `'/wearable-data': 'Wearable Data'`
  - `health-camera.component.ts` — routing result link "View Wearable Data →"
- **NOT in sidebar navigation** (0 matches)
- **NOT in bottom-nav** (0 matches)

**STATUS:** ✅ Not orphaned

**ACTION TAKEN:** No action needed. The route is actively used — the dashboard Health Snapshot widget links to `/wearable-data` for viewing details and quick-logging. The health-camera component also routes to it. It is simply not in sidebar/bottom-nav (accessible via dashboard links instead).

---

## Item 7 — Check `samsung_nutrition` Table Usage

**INVESTIGATION:**
- Table **EXISTS** with 19 columns (`id`, `profile_id`, `recorded_at`, `entry_type`, `food_name`, `meal_type`, `calorie`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g`, `sodium_mg`, `water_ml`, `source_timestamp`, `import_id`, `created_at`, `vitamins`, etc.)
- Row count: **15 rows** (small amount of imported data)
- RLS: ✅ `"Users manage own samsung nutrition data"` — `profile_id` match
- Frontend usage: **1 file only** — `samsung-health-import.service.ts` line 1118 — writes to the table during Samsung Health CSV import
- `grep "samsung_nutrition" supabase/functions/` → **0 references in edge functions**
- `grep "samsung_nutrition" health-score.service.ts` → **0 references** — NOT used in health scoring
- **No double-counting risk**: `samsung_nutrition` is written to during import but never read back by any service, scoring, or AI function

**STATUS:** ✅ Already fine — no double-counting risk

**ACTION TAKEN:** No action needed. The table is populated during Samsung Health imports (15 rows exist) but is never read by health scoring, AI functions, or any other consumer. It is harmless stored data — could potentially be surfaced in a future "Samsung nutrition view" feature.

---

## Item 8 — Verify `test_relationships` Table Usage

**INVESTIGATION:**
- Table **EXISTS** with 9 columns (`id`, `test_a`, `test_b`, `relationship_type`, `condition_context`, `clinical_significance`, `example_pattern`, `bidirectional`, `created_at`)
- Row count: **112 rows** (knowledge base data)
- RLS: ✅ `"Anyone can read test_relationships"` — SELECT with `qual = true` (public read, correct for a reference/knowledge-base table)
- Frontend usage: **0 references in `src/`**
- Edge function usage: **1 file** — `diagnostic-triage/index.ts` line 814 — queried as part of the diagnostic knowledge base alongside `disease_signatures`, `causal_chains`, `drug_lab_interactions`, `reversibility_staging`
- Migration references: `015_diagnostic_knowledge_bases.sql`, `018_expand_knowledge_bases.sql`, `seed_knowledge_bases.sql`

**STATUS:** ✅ Already fine — actively used

**ACTION TAKEN:** No action needed. The table is a **diagnostic knowledge base** actively queried by the `diagnostic-triage` edge function. 112 rows of test relationship data used to inform AI diagnosis. Proper RLS (public read for reference data).

---

## FINAL SUMMARY

### Summary Table

| # | Item | Status | Action Required |
|---|------|--------|-----------------|
| 1 | `run-sql-fix` | ⚠️ Undeploy | Not arbitrary SQL (bucket updater), but unauthenticated one-shot utility — undeploy from production |
| 2 | Debug functions | ⚠️ 2 undeploy, 2 need auth | `debug-missing-tests` + `resolve-unknown-statuses` → undeploy. `backfill-biomarkers` + `audit-test-statuses` → add auth check |
| 3 | `diary-photos` bucket | ✅ Already fine | Bucket not needed — photos stored as inline data URLs |
| 4 | `diary_dismissed_suggestions` | ✅ Already fine | Table exists, has RLS, actively used by `diary-categories.service.ts` |
| 5 | Duplicate STT | ⚠️ Undeploy unused | `transcribe-voice` (ElevenLabs) has 0 frontend refs → undeploy. Keep `speech-to-text` (Deepgram) |
| 6 | `/wearable-data` route | ✅ Not orphaned | Dashboard + health-camera link to it — keep |
| 7 | `samsung_nutrition` | ✅ Already fine | Populated (15 rows) but never read by scoring/AI — no double-counting risk |
| 8 | `test_relationships` | ✅ Already fine | 112 rows, actively used by `diagnostic-triage` edge function |

### Functions to Undeploy (3)

```bash
supabase functions delete run-sql-fix --project-ref uzyxzlntgsgcwsxpxbru
supabase functions delete debug-missing-tests --project-ref uzyxzlntgsgcwsxpxbru
supabase functions delete transcribe-voice --project-ref uzyxzlntgsgcwsxpxbru
```

### Functions Needing Auth Check (2)

Add this block at the top of each handler (after CORS check):

```typescript
const authHeader = req.headers.get('Authorization');
if (!authHeader) {
  return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
}
const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(authHeader.replace('Bearer ', ''));
if (authError || !user) {
  return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
}
```

Apply to:
- `supabase/functions/backfill-biomarkers/index.ts`
- `supabase/functions/audit-test-statuses/index.ts`

### SQL Migrations Needed

**None.** All tables verified to exist with proper RLS. No bucket creation needed.

### Unexpected Findings

1. **`run-sql-fix` is misnamed** — the name implies arbitrary SQL execution but it actually just updates the `chat-attachments` storage bucket configuration. Still should be undeployed since it has served its purpose.

2. **`diary-photos` bucket was never needed** — the photo meal builder uses compressed base64 data URLs stored directly in the database column, not file uploads to storage. This means photo data is embedded in DB rows (potentially large for many photos long-term, but functional).

3. **`diary_dismissed_suggestions` table was created outside of tracked migrations** — it exists in DB with proper RLS but has no corresponding `.sql` migration file in `supabase/migrations/`. Should be documented or a migration file added for reproducibility.

4. **`samsung_nutrition` has data (15 rows) but no consumer** — Samsung Health nutrition CSV data is imported and stored but never displayed or used by any service. This is write-only data currently.

5. **`transcribe-voice` lacks CORS headers** — if it were ever called from a browser, it would fail. This is moot since it should be undeployed, but worth noting for future reference.
