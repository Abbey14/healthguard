// supabase/functions/debug-missing-tests/index.ts
// Diagnostic function to find why tests are missing from biomarker_history
// Deploy: supabase functions deploy debug-missing-tests --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { /* empty body OK */ }

    let { user_id, profile_id } = body as { user_id?: string; profile_id?: string };

    // Auto-discover first user if not provided
    if (!user_id) {
      // Get ALL profiles to see all users
      const { data: allProfiles } = await supabaseAdmin
        .from("health_profiles")
        .select("auth_user_id, id, full_name, is_default")
        .eq("is_default", true);

      if (allProfiles && allProfiles.length > 0) {
        user_id = allProfiles[0].auth_user_id as string;
        profile_id = profile_id || (allProfiles[0].id as string);
      }

      // Also check for CA 72.4 across ALL users
      const { data: caSearch } = await supabaseAdmin
        .from("medical_record_results")
        .select("id, user_id, profile_id, test_name_standardized, test_name_original, value, value_text, unit, report_date, medical_record_id")
        .or("test_name_standardized.ilike.%CA 72%,test_name_standardized.ilike.%CA-72%,test_name_standardized.ilike.%CEA%,test_name_standardized.ilike.%AFP%,test_name_standardized.ilike.%PSA%,test_name_standardized.ilike.%CA 19%,test_name_standardized.ilike.%CA-19%,test_name_original.ilike.%CA 72%,test_name_original.ilike.%CEA%,test_name_original.ilike.%AFP%");

      // Return early with discovery results
      return new Response(
        JSON.stringify({
          all_profiles: allProfiles || [],
          tumor_marker_search_all_users: caSearch || [],
          selected_user_id: user_id,
          selected_profile_id: profile_id,
        }, null, 2),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!user_id) {
      return new Response(
        JSON.stringify({ error: "No users found and user_id not provided" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Get default profile if not provided
    let effectiveProfileId = profile_id;
    if (!effectiveProfileId) {
      const { data: dp } = await supabaseAdmin
        .from("health_profiles")
        .select("id")
        .eq("auth_user_id", user_id)
        .eq("is_default", true)
        .maybeSingle();
      effectiveProfileId = dp?.id || "";
    }

    // 0. Get all medical records for this user
    const { data: records } = await supabaseAdmin
      .from("medical_records")
      .select("id, report_date, report_type, original_file_name, lab_name")
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId)
      .order("report_date", { ascending: false });

    // 1. Get ALL medical_record_results
    const { data: allResults, error: e1 } = await supabaseAdmin
      .from("medical_record_results")
      .select("id, test_name_standardized, test_name_original, value, value_text, unit, report_date, medical_record_id")
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId)
      .order("test_name_standardized");

    if (e1) throw new Error(e1.message);

    // 2. Get what's in biomarker_history
    const { data: bhRows, error: e2 } = await supabaseAdmin
      .from("biomarker_history")
      .select("biomarker_name, biomarker_code, report_id, report_date, value")
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId);

    if (e2) throw new Error(e2.message);

    // 2b. Get ALL biomarker_history rows (no profile filter)
    const { data: bhRowsAll, error: e2b } = await supabaseAdmin
      .from("biomarker_history")
      .select("biomarker_name, report_date, value, profile_id")
      .eq("user_id", user_id)
      .limit(10);

    // 3. Get test_catalog entries for checking matches
    const { data: catalogData } = await supabaseAdmin
      .from("test_catalog")
      .select("standardized_name, aliases, category");

    // Build catalog lookup (same logic as backfill)
    const catalogNames = new Set<string>();
    const catalogLookup = new Map<string, string>(); // normalized → standardized_name
    for (const entry of catalogData || []) {
      const stdName = entry.standardized_name as string;
      catalogNames.add(stdName);
      catalogLookup.set(stdName.toLowerCase(), stdName);
      catalogLookup.set(normalizeForMatch(stdName), stdName);
      const aliases = entry.aliases as string[];
      if (Array.isArray(aliases)) {
        for (const alias of aliases) {
          if (alias && typeof alias === "string") {
            catalogLookup.set(alias.toLowerCase().trim(), stdName);
            catalogLookup.set(normalizeForMatch(alias), stdName);
          }
        }
      }
    }

    // 4. Analyze: group results by test name
    const byTestName = new Map<string, any[]>();
    for (const r of allResults || []) {
      const name = r.test_name_standardized || r.test_name_original || "UNKNOWN";
      const list = byTestName.get(name) || [];
      list.push(r);
      byTestName.set(name, list);
    }

    // 5. Build biomarker_history lookup for cross-reference
    const bhLookup = new Set<string>();
    for (const bh of bhRows || []) {
      bhLookup.add(`${bh.biomarker_name}|${bh.report_date}`);
    }

    // 6. For EVERY test in medical_record_results, determine why it would or wouldn't make it to biomarker_history
    const searchTerms = ["ca 72", "ca 19", "psa", "cea", "afp", "ca-72", "ca-19", "ca72", "ca19", "cortisol"];
    const allTestAnalysis: any[] = [];
    const missingFromBH: any[] = [];

    for (const [name, results] of byTestName) {
      const nameLower = name.toLowerCase();
      const catalogMatch = catalogLookup.get(nameLower) || catalogLookup.get(normalizeForMatch(name)) || null;
      const isInteresting = searchTerms.some(s => nameLower.includes(s));

      for (const r of results) {
        let numericValue: number | null = r.value;
        let recoveredFromText = false;
        if (numericValue == null && r.value_text) {
          const cleaned = r.value_text.trim()
            .replace(/^[<>≤≥]+\s*/, "")
            .replace(/,/g, "");
          const parsed = parseFloat(cleaned);
          if (!isNaN(parsed) && isFinite(parsed)) {
            numericValue = parsed;
            recoveredFromText = true;
          }
        }

        const wouldBeInBH = numericValue !== null && catalogMatch !== null;
        const isInBH = catalogMatch ? bhLookup.has(`${catalogMatch}|${r.report_date}`) : false;

        const analysis = {
          test_name: name,
          report_date: r.report_date,
          medical_record_id: r.medical_record_id,
          value: r.value,
          value_text: r.value_text,
          unit: r.unit,
          numeric_value_available: numericValue,
          recovered_from_text: recoveredFromText,
          catalog_match: catalogMatch,
          would_be_in_bh: wouldBeInBH,
          is_in_bh: isInBH,
          skip_reason: !numericValue ? "no_numeric_value" : !catalogMatch ? "no_catalog_match" : null,
        };

        if (isInteresting || !wouldBeInBH || !isInBH) {
          missingFromBH.push(analysis);
        }
      }
    }

    // 7. Count totals
    const totalResults = allResults?.length || 0;
    const withNumericValue = (allResults || []).filter((r: any) => r.value !== null).length;
    const withNullValue = totalResults - withNumericValue;
    const nullValueButNumericText = (allResults || []).filter(
      (r: any) => r.value === null && r.value_text && /^[\d.,]+$/.test(r.value_text.trim()),
    ).length;

    // 8. All unique test names and their catalog match status
    const testNameSummary: any[] = [];
    for (const [name, results] of byTestName) {
      const catalogMatch = catalogLookup.get(name.toLowerCase()) || catalogLookup.get(normalizeForMatch(name)) || null;
      testNameSummary.push({
        test_name: name,
        count: results.length,
        has_catalog_match: !!catalogMatch,
        catalog_match: catalogMatch,
        values: results.map((r: any) => ({
          value: r.value,
          value_text: r.value_text,
          report_date: r.report_date,
        })),
      });
    }

    // Also check if there are records without profile_id filter (maybe different profile)
    const { data: allRecordsNoProfile } = await supabaseAdmin
      .from("medical_records")
      .select("id, report_date, report_type, original_file_name, lab_name, profile_id")
      .eq("user_id", user_id)
      .order("report_date", { ascending: false });

    const { data: allResultsNoProfile } = await supabaseAdmin
      .from("medical_record_results")
      .select("id, test_name_standardized, value, value_text, unit, report_date, medical_record_id, profile_id")
      .eq("user_id", user_id)
      .order("test_name_standardized");

    // Search for tumor markers specifically
    const tumorMarkerSearch = ["ca 72", "ca 19", "ca-72", "ca-19", "psa", "cea", "afp", "cortisol"];
    const tumorMarkerResults = (allResultsNoProfile || []).filter((r: any) => {
      const name = ((r.test_name_standardized || "") + " " + (r.test_name_original || "")).toLowerCase();
      return tumorMarkerSearch.some(s => name.includes(s));
    });

    // Group ALL results by profile_id to see the distribution
    const resultsByProfile = new Map<string, number>();
    for (const r of allResultsNoProfile || []) {
      const pid = r.profile_id || "NULL";
      resultsByProfile.set(pid, (resultsByProfile.get(pid) || 0) + 1);
    }

    // Get unique test names from null profile_id results
    const nullProfileTestNames = new Set<string>();
    for (const r of allResultsNoProfile || []) {
      if (r.profile_id === null) {
        nullProfileTestNames.add(r.test_name_standardized || r.test_name_original || "UNKNOWN");
      }
    }

    return new Response(
      JSON.stringify({
        user_id,
        profile_id: effectiveProfileId,
        medical_records: records || [],
        medical_records_all_profiles: allRecordsNoProfile || [],
        medical_results_all_profiles_count: allResultsNoProfile?.length || 0,
        results_by_profile_id: Object.fromEntries(resultsByProfile),
        null_profile_test_names: [...nullProfileTestNames].sort(),
        tumor_marker_results: tumorMarkerResults,
        biomarker_history_sample_no_filter: bhRowsAll || [],
        biomarker_history_all_count_error: e2b?.message || null,
        summary: {
          total_results: totalResults,
          unique_test_names: byTestName.size,
          with_numeric_value: withNumericValue,
          with_null_value: withNullValue,
          null_value_but_numeric_text: nullValueButNumericText,
          biomarker_history_rows: bhRows?.length || 0,
          catalog_entries: catalogData?.length || 0,
        },
        interesting_and_missing: missingFromBH,
        all_test_names: testNameSummary.sort((a, b) => a.test_name.localeCompare(b.test_name)),
      }, null, 2),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});

function normalizeForMatch(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[-–—]/g, " ")
    .replace(/\./g, " ")
    .replace(/[()[\]{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
