// supabase/functions/process-categorized-report/index.ts
// Deno Edge Function — Category-specific AI extraction for non-blood-test medical reports
// (Fibroscan, ECG, 2D Echo, DEXA, Spirometry, TMT, Holter, Sleep Study, imaging, etc.)
// Saves structured results to the `diagnostic_tests` table.
// Deploy: supabase functions deploy process-categorized-report --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { parseStoragePaths } from "../_shared/storage-paths.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Primary and fallback models for extraction
import { DOCUMENT_MODEL } from "../_shared/model-config.ts";
const PRIMARY_MODEL = DOCUMENT_MODEL;
const FALLBACK_MODEL = "anthropic/claude-sonnet-5";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ============================
// Category -> diagnostic_tests.test_type mapping
// ============================

const CATEGORY_TO_TEST_TYPE: Record<string, string> = {
  // Primary categories
  'fibroscan': 'fibroscan',
  'echo_2d': '2d_echo',
  'tmt': 'tmt',
  'dexa': 'dexa',
  'spirometry': 'spirometry',
  'ecg': 'ecg',
  'holter': 'holter_monitor',
  'sleep_study': 'sleep_study',
  'other': 'other',
  // Ultrasound sub-types
  'Abdominal Ultrasound': 'abdominal_ultrasound',
  'Thyroid Ultrasound': 'thyroid_ultrasound',
  'Renal Ultrasound': 'renal_ultrasound',
  'Pelvic Ultrasound': 'pelvic_ultrasound',
  'Carotid Doppler': 'carotid_doppler',
  // CT sub-types
  'CT Coronary Angiography / Calcium Score': 'coronary_calcium',
  'CT Chest / HRCT': 'ct_chest',
  'CT Abdomen': 'ct_abdomen',
  'CT Brain': 'ct_brain',
  'CT KUB (Kidney-Ureter-Bladder)': 'ct_kub',
  // MRI sub-types
  'MRI Brain': 'mri_brain',
  'MRI Spine (Cervical/Thoracic/Lumbar)': 'mri_spine',
  'MRI Cardiac': 'mri_cardiac',
  'MRI Abdomen': 'mri_abdomen',
  'MRI Joint (Knee/Shoulder/etc.)': 'mri_joint',
  // X-Ray
  'Chest X-Ray': 'chest_xray',
  // Endoscopy
  'endoscopy': 'endoscopy',
  'Upper GI Endoscopy (EGD)': 'upper_gi_endoscopy',
  'Endoscopic Ultrasound (EUS)': 'endoscopic_ultrasound',
  'ERCP': 'ercp',
  'Capsule Endoscopy': 'capsule_endoscopy',
  'Colonoscopy': 'colonoscopy',
  'Bronchoscopy': 'bronchoscopy',
  // Eye
  'Fundoscopy / Retinal Imaging': 'fundoscopy',
  'OCT (Optical Coherence Tomography)': 'oct',
};

function getTestType(category: string, subType?: string): string {
  if (subType && CATEGORY_TO_TEST_TYPE[subType]) return CATEGORY_TO_TEST_TYPE[subType];
  return CATEGORY_TO_TEST_TYPE[category] || 'other';
}

// ============================
// Extraction prompts per category
// ============================

const EXTRACTION_PROMPTS: Record<string, string> = {
  fibroscan: `Extract from this Fibroscan report:
- stiffness_kpa: Liver stiffness in kPa (e.g., 5.2)
- cap_dbm: Controlled Attenuation Parameter in dB/m (e.g., 238)
- iqr_kpa: Interquartile Range of stiffness (if available)
- iqr_median_ratio: IQR/Median ratio (if available)
- success_rate_pct: Success rate percentage (if available)
- valid_measurements: Number of valid measurements (if available)
- fibrosis_stage: F0, F1, F2, F3, or F4 (if stated)
- steatosis_grade: S0, S1, S2, or S3 (if stated)
- interpretation: Overall interpretation text
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object with these fields. Use null for values not found.`,

  echo_2d: `Extract from this 2D Echocardiogram report:
- lvef_percent: Left ventricular ejection fraction (%)
- lvidd_mm: LV internal dimension diastole (mm)
- lvids_mm: LV internal dimension systole (mm)
- la_size_mm: Left atrium size (mm)
- la_volume_index: Left atrial volume index (mL/m2)
- lv_mass_index: LV mass index (g/m2)
- rv_function: RV function (normal/reduced)
- rwma: Regional wall motion abnormality (true/false)
- mitral_valve: Mitral valve status
- aortic_valve: Aortic valve status
- tricuspid_valve: Tricuspid valve status
- wall_motion: Wall motion abnormalities description
- diastolic_function: Diastolic function grade
- e_e_prime: E/e' ratio
- pericardial_effusion: Present/absent
- e_a_ratio: E/A ratio
- pulmonary_pressure_mmhg: Estimated PA systolic pressure
- valve_findings: Summary of valve findings
- interpretation: Overall interpretation text
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object. Use null for values not found.`,

  tmt: `Extract from this TMT/Stress Test report:
- result: positive/negative/inconclusive/equivocal
- protocol: Bruce/Modified Bruce/other
- duration_minutes: Total exercise duration
- mets_achieved: METs achieved
- max_hr: Maximum heart rate achieved
- target_hr_percent: Percentage of target heart rate achieved
- resting_bp: Resting blood pressure
- peak_bp: Peak blood pressure
- st_changes: ST segment changes description
- symptoms: Any symptoms during test
- duke_treadmill_score: DTS if available
- interpretation: Overall interpretation
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object. Use null for values not found.`,

  dexa: `Extract from this DEXA/Bone Density report:
- t_score_spine: T-score for lumbar spine
- t_score_hip: T-score for total hip
- t_score_femoral_neck: T-score for femoral neck
- z_score_spine: Z-score for spine
- z_score_hip: Z-score for hip
- bmd_spine_g_cm2: BMD for spine (g/cm2)
- bmd_hip_g_cm2: BMD for hip (g/cm2)
- diagnosis: Normal/Osteopenia/Osteoporosis
- fracture_risk: Fracture risk assessment if mentioned
- interpretation: Overall interpretation
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object. Use null for values not found.`,

  spirometry: `Extract from this Spirometry/PFT report:
- fev1_liters: FEV1 in liters
- fev1_predicted_percent: FEV1 as % of predicted
- fvc_liters: FVC in liters
- fvc_predicted_percent: FVC as % of predicted
- fev1_fvc_ratio: FEV1/FVC ratio
- pef_liters_per_sec: Peak Expiratory Flow
- fef25_75: FEF 25-75%
- pattern: Normal/Obstructive/Restrictive/Mixed
- severity: Normal/Mild/Moderate/Severe/Very Severe
- bronchodilator_response: Positive/Negative/Not done
- interpretation: Overall interpretation
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object. Use null for values not found.`,

  ecg: `Extract from this ECG/EKG report:
- heart_rate: Heart rate in bpm
- rhythm: Sinus rhythm/Atrial fibrillation/Atrial flutter/Other
- pr_interval_ms: PR interval in ms
- qrs_duration_ms: QRS duration in ms
- qt_interval_ms: QT interval in ms
- qtc_ms: Corrected QT interval
- axis: Axis (normal/left/right deviation)
- st_changes: Any ST segment changes
- t_wave_changes: Any T-wave abnormalities
- bundle_branch_block: LBBB/RBBB/None
- lvh: LVH present/absent
- findings: Key findings list
- interpretation: Overall interpretation
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object. Use null for values not found.`,

  holter: `Extract from this Holter Monitor report:
- duration_hours: Monitoring duration in hours
- total_beats: Total heartbeats recorded
- avg_hr: Average heart rate
- min_hr: Minimum heart rate
- max_hr: Maximum heart rate
- arrhythmia_episodes: Number of arrhythmia episodes
- af_burden_percent: AF burden percentage if applicable
- pvcs_count: PVC count
- svt_episodes: SVT episode count
- pauses_count: Number of significant pauses
- longest_pause_sec: Longest pause in seconds
- interpretation: Overall interpretation
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object. Use null for values not found.`,

  sleep_study: `Extract from this Sleep Study/Polysomnography report:
- ahi: Apnea-Hypopnea Index
- rdi: Respiratory Disturbance Index
- oxygen_nadir: Lowest oxygen saturation (%)
- mean_spo2: Mean SpO2 (%)
- sleep_efficiency: Sleep efficiency (%)
- total_sleep_time_min: Total sleep time in minutes
- rem_percent: REM sleep percentage
- sleep_latency_min: Sleep onset latency
- diagnosis: OSA severity (None/Mild/Moderate/Severe)
- interpretation: Overall interpretation
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object. Use null for values not found.`,

  ct_scan: `Extract ALL findings from this CT scan report.

Return a JSON object with:
- report_type: "CT Abdomen" / "CT Chest" / "CT Brain" / etc.
- technique: Contrast type and scanner details
- organ_findings: Object grouped by organ — ONLY include organs mentioned in the report:
  {
    "liver": ["finding 1", "finding 2"],
    "gallbladder": ["finding"],
    "pancreas": ["finding"],
    "spleen": ["finding"],
    "kidneys": ["finding"],
    "adrenals": ["finding"],
    "bowel": ["finding"],
    "lymph_nodes": ["finding"],
    "vasculature": ["finding"],
    "bones": ["finding"],
    "bladder": ["finding"],
    "prostate": ["finding"],
    "uterus": ["finding"]
  }
- measurements: Object of numeric measurements { "liver_size_cm": 14.5, "right_kidney_cm": 9.9 }
- impression: The IMPRESSION or CONCLUSION section text (most important)
- abnormalities: Array of abnormal findings only
- recommendations: Follow-up recommendations if any
- report_date: Date in YYYY-MM-DD format if visible
- clinical_context: Why the scan was ordered

IMPORTANT: Include ALL organs mentioned. Normal findings are valuable. Only include organ keys actually in the report.

Return ONLY a JSON object. Use null for missing fields.`,

  mri: `Extract ALL findings from this MRI report.

Return a JSON object with:
- report_type: "MRI Brain" / "MRI Spine" / "MRI Cardiac" / "MRI Abdomen" / "MRI Joint" / etc.
- technique: Sequences used (T1, T2, FLAIR, DWI, contrast, etc.)
- contrast_agent: Contrast agent used (if any)
- organ_findings: Object grouped by structure/region (adapt keys to scanned area):
  For brain: { "cerebrum": [], "cerebellum": [], "brainstem": [], "ventricles": [], "vessels": [], "sinuses": [] }
  For spine: { "cervical": [], "thoracic": [], "lumbar": [], "sacral": [], "disc": [], "cord": [] }
  For cardiac: { "chambers": [], "valves": [], "myocardium": [], "pericardium": [], "vessels": [] }
  For joint: { "bones": [], "cartilage": [], "ligaments": [], "meniscus": [], "tendons": [] }
- measurements: Object of numeric measurements with units
- impression: Overall impression/conclusion text
- abnormalities: Array of abnormal findings only
- recommendations: Follow-up recommendations if any
- report_date: Date in YYYY-MM-DD format if visible
- clinical_context: Why the scan was ordered

IMPORTANT: Include ALL structures mentioned. Normal findings are valuable. Only include keys actually in the report.

Return ONLY a JSON object. Use null for missing fields.`,

  endoscopy: `Extract from this Endoscopy report:
- procedure_type: "Upper GI Endoscopy" / "Colonoscopy" / "Sigmoidoscopy" / etc.
- indication: Why the procedure was done
- sedation: Type of sedation used (if mentioned)
- organ_findings: Object grouped by anatomical site:
  {
    "esophagus": ["finding"],
    "ge_junction": ["finding"],
    "stomach": ["finding"],
    "duodenum": ["finding"],
    "colon": ["finding"],
    "rectum": ["finding"],
    "ileum": ["finding"]
  }
- impression: Conclusion/diagnosis
- abnormalities: Array of abnormal findings
- biopsies: Array of biopsy locations and results (e.g., "Antral biopsy: H. pylori positive")
- rut_result: "Positive" / "Negative" / null (Rapid Urease Test for H. pylori)
- polyps: Array of polyp descriptions if any
- recommendations: Follow-up recommendations
- report_date: Date in YYYY-MM-DD format

IMPORTANT: Include findings for ALL anatomical sites mentioned. Only include organ keys actually in the report.

Return ONLY a JSON object. Use null for missing fields.`,
};

// Generic prompt template for imaging and other categories
const GENERIC_PROMPT_TEMPLATE = `Extract all key findings from this {CATEGORY_NAME} report.
Return a JSON object with these fields:
- findings: Array of key findings (strings)
- measurements: Object of any numeric measurements with units
- impression: Overall impression/conclusion text
- recommendations: Any recommendations mentioned
- abnormalities: Array of abnormal findings (strings)
- interpretation: Overall interpretation
- report_date: Date of report in YYYY-MM-DD format (if found)

Return ONLY a JSON object. Use null for values not found.`;

// Categories that use the generic prompt
const GENERIC_CATEGORIES: Record<string, string> = {
  'ultrasound': 'Ultrasound',
  'xray': 'X-Ray',
  'eye_test': 'Eye Examination',
  'other': 'Medical Diagnostic',
};

/**
 * Get the extraction prompt for a given category and optional sub-type.
 * Uses category-specific prompts for priority categories and a generic
 * template for imaging/other categories.
 */
function getExtractionPrompt(category: string, subType?: string): string {
  // Check for specific prompt first
  if (EXTRACTION_PROMPTS[category]) {
    return EXTRACTION_PROMPTS[category];
  }

  // Fall back to generic prompt with category name
  const categoryName = subType || GENERIC_CATEGORIES[category] || category.replace(/_/g, ' ');
  return GENERIC_PROMPT_TEMPLATE.replace('{CATEGORY_NAME}', categoryName);
}

// ============================
// Validation functions
// ============================

/**
 * Validate extracted values for known categories.
 * Sets out-of-range values to null to prevent bad data from being saved.
 */
function validateExtractedValues(
  category: string,
  extracted: Record<string, any>,
): Record<string, any> {
  const validated = { ...extracted };

  switch (category) {
    case 'fibroscan': {
      // Liver stiffness: typically 1-75 kPa
      if (validated.stiffness_kpa != null) {
        const v = Number(validated.stiffness_kpa);
        if (isNaN(v) || v < 1 || v > 75) {
          console.warn(`[validate] fibroscan stiffness_kpa out of range: ${validated.stiffness_kpa}`);
          validated.stiffness_kpa = null;
        } else {
          validated.stiffness_kpa = v;
        }
      }
      // CAP: typically 100-400 dB/m
      if (validated.cap_dbm != null) {
        const v = Number(validated.cap_dbm);
        if (isNaN(v) || v < 100 || v > 400) {
          console.warn(`[validate] fibroscan cap_dbm out of range: ${validated.cap_dbm}`);
          validated.cap_dbm = null;
        } else {
          validated.cap_dbm = v;
        }
      }
      // Success rate: 0-100%
      if (validated.success_rate_pct != null) {
        const v = Number(validated.success_rate_pct);
        if (isNaN(v) || v < 0 || v > 100) {
          validated.success_rate_pct = null;
        } else {
          validated.success_rate_pct = v;
        }
      }
      break;
    }

    case 'echo_2d': {
      // LVEF: 5-95%
      if (validated.lvef_percent != null) {
        const v = Number(validated.lvef_percent);
        if (isNaN(v) || v < 5 || v > 95) {
          console.warn(`[validate] echo_2d lvef_percent out of range: ${validated.lvef_percent}`);
          validated.lvef_percent = null;
        } else {
          validated.lvef_percent = v;
        }
      }
      // Pulmonary pressure: typically 10-120 mmHg
      if (validated.pulmonary_pressure_mmhg != null) {
        const v = Number(validated.pulmonary_pressure_mmhg);
        if (isNaN(v) || v < 5 || v > 150) {
          validated.pulmonary_pressure_mmhg = null;
        } else {
          validated.pulmonary_pressure_mmhg = v;
        }
      }
      // E/e' ratio: typically 2-30
      if (validated.e_e_prime != null) {
        const v = Number(validated.e_e_prime);
        if (isNaN(v) || v < 1 || v > 40) {
          validated.e_e_prime = null;
        } else {
          validated.e_e_prime = v;
        }
      }
      break;
    }

    case 'dexa': {
      // T-scores: typically -5 to +5
      for (const field of ['t_score_spine', 't_score_hip', 't_score_femoral_neck']) {
        if (validated[field] != null) {
          const v = Number(validated[field]);
          if (isNaN(v) || v < -5 || v > 5) {
            console.warn(`[validate] dexa ${field} out of range: ${validated[field]}`);
            validated[field] = null;
          } else {
            validated[field] = v;
          }
        }
      }
      // Z-scores: typically -5 to +5
      for (const field of ['z_score_spine', 'z_score_hip']) {
        if (validated[field] != null) {
          const v = Number(validated[field]);
          if (isNaN(v) || v < -5 || v > 5) {
            validated[field] = null;
          } else {
            validated[field] = v;
          }
        }
      }
      // BMD: typically 0.1-2.0 g/cm2
      for (const field of ['bmd_spine_g_cm2', 'bmd_hip_g_cm2']) {
        if (validated[field] != null) {
          const v = Number(validated[field]);
          if (isNaN(v) || v < 0.05 || v > 2.5) {
            validated[field] = null;
          } else {
            validated[field] = v;
          }
        }
      }
      break;
    }

    case 'spirometry': {
      // FEV1/FVC ratio: typically 0.2-1.0
      if (validated.fev1_fvc_ratio != null) {
        const v = Number(validated.fev1_fvc_ratio);
        if (isNaN(v) || v < 0.2 || v > 1.0) {
          console.warn(`[validate] spirometry fev1_fvc_ratio out of range: ${validated.fev1_fvc_ratio}`);
          validated.fev1_fvc_ratio = null;
        } else {
          validated.fev1_fvc_ratio = v;
        }
      }
      // FEV1: typically 0.3-7 liters
      if (validated.fev1_liters != null) {
        const v = Number(validated.fev1_liters);
        if (isNaN(v) || v < 0.3 || v > 7) {
          console.warn(`[validate] spirometry fev1_liters out of range: ${validated.fev1_liters}`);
          validated.fev1_liters = null;
        } else {
          validated.fev1_liters = v;
        }
      }
      // FVC: typically 0.5-8 liters
      if (validated.fvc_liters != null) {
        const v = Number(validated.fvc_liters);
        if (isNaN(v) || v < 0.5 || v > 8) {
          validated.fvc_liters = null;
        } else {
          validated.fvc_liters = v;
        }
      }
      // Predicted percentages: 0-200%
      for (const field of ['fev1_predicted_percent', 'fvc_predicted_percent']) {
        if (validated[field] != null) {
          const v = Number(validated[field]);
          if (isNaN(v) || v < 0 || v > 200) {
            validated[field] = null;
          } else {
            validated[field] = v;
          }
        }
      }
      break;
    }

    case 'ecg': {
      // Heart rate: typically 20-300 bpm
      if (validated.heart_rate != null) {
        const v = Number(validated.heart_rate);
        if (isNaN(v) || v < 20 || v > 300) {
          console.warn(`[validate] ecg heart_rate out of range: ${validated.heart_rate}`);
          validated.heart_rate = null;
        } else {
          validated.heart_rate = v;
        }
      }
      // PR interval: typically 80-400 ms
      if (validated.pr_interval_ms != null) {
        const v = Number(validated.pr_interval_ms);
        if (isNaN(v) || v < 50 || v > 500) {
          validated.pr_interval_ms = null;
        } else {
          validated.pr_interval_ms = v;
        }
      }
      // QRS duration: typically 60-200 ms
      if (validated.qrs_duration_ms != null) {
        const v = Number(validated.qrs_duration_ms);
        if (isNaN(v) || v < 40 || v > 300) {
          validated.qrs_duration_ms = null;
        } else {
          validated.qrs_duration_ms = v;
        }
      }
      // QTc: typically 300-600 ms
      if (validated.qtc_ms != null) {
        const v = Number(validated.qtc_ms);
        if (isNaN(v) || v < 200 || v > 700) {
          validated.qtc_ms = null;
        } else {
          validated.qtc_ms = v;
        }
      }
      break;
    }

    case 'tmt': {
      // Max HR: typically 40-250 bpm
      if (validated.max_hr != null) {
        const v = Number(validated.max_hr);
        if (isNaN(v) || v < 40 || v > 250) {
          console.warn(`[validate] tmt max_hr out of range: ${validated.max_hr}`);
          validated.max_hr = null;
        } else {
          validated.max_hr = v;
        }
      }
      // METs: typically 1-25
      if (validated.mets_achieved != null) {
        const v = Number(validated.mets_achieved);
        if (isNaN(v) || v < 1 || v > 25) {
          console.warn(`[validate] tmt mets_achieved out of range: ${validated.mets_achieved}`);
          validated.mets_achieved = null;
        } else {
          validated.mets_achieved = v;
        }
      }
      // Duration: typically 1-30 minutes
      if (validated.duration_minutes != null) {
        const v = Number(validated.duration_minutes);
        if (isNaN(v) || v < 0.5 || v > 45) {
          validated.duration_minutes = null;
        } else {
          validated.duration_minutes = v;
        }
      }
      // Target HR %: 0-120%
      if (validated.target_hr_percent != null) {
        const v = Number(validated.target_hr_percent);
        if (isNaN(v) || v < 0 || v > 120) {
          validated.target_hr_percent = null;
        } else {
          validated.target_hr_percent = v;
        }
      }
      break;
    }

    case 'holter': {
      // Average HR: 20-200
      for (const field of ['avg_hr', 'min_hr', 'max_hr']) {
        if (validated[field] != null) {
          const v = Number(validated[field]);
          if (isNaN(v) || v < 10 || v > 300) {
            validated[field] = null;
          } else {
            validated[field] = v;
          }
        }
      }
      // Duration: 1-168 hours (up to 7 days)
      if (validated.duration_hours != null) {
        const v = Number(validated.duration_hours);
        if (isNaN(v) || v < 1 || v > 168) {
          validated.duration_hours = null;
        } else {
          validated.duration_hours = v;
        }
      }
      break;
    }

    case 'sleep_study': {
      // AHI: 0-150
      if (validated.ahi != null) {
        const v = Number(validated.ahi);
        if (isNaN(v) || v < 0 || v > 150) {
          validated.ahi = null;
        } else {
          validated.ahi = v;
        }
      }
      // SpO2: 50-100%
      for (const field of ['oxygen_nadir', 'mean_spo2']) {
        if (validated[field] != null) {
          const v = Number(validated[field]);
          if (isNaN(v) || v < 50 || v > 100) {
            validated[field] = null;
          } else {
            validated[field] = v;
          }
        }
      }
      // Sleep efficiency: 0-100%
      if (validated.sleep_efficiency != null) {
        const v = Number(validated.sleep_efficiency);
        if (isNaN(v) || v < 0 || v > 100) {
          validated.sleep_efficiency = null;
        } else {
          validated.sleep_efficiency = v;
        }
      }
      break;
    }

    default:
      // No specific validation for generic categories
      break;
  }

  return validated;
}

// ============================
// AI call with fallback
// ============================

// Imaging categories need higher token limits due to organ-grouped structured output
const HIGH_TOKEN_CATEGORIES = new Set(['ct_scan', 'mri', 'ultrasound', 'endoscopy']);

async function callAIWithFallback(
  messages: any[],
  userId: string,
  category?: string,
): Promise<{ success: boolean; content?: string; error?: string; model?: string }> {
  const maxTokens = category && HIGH_TOKEN_CATEGORIES.has(category) ? 8000 : 4000;

  // Try primary model
  console.log(`[process-categorized-report] Trying primary model: ${PRIMARY_MODEL}, max_tokens: ${maxTokens}`);
  const primaryResult = await callOpenRouter({
    model: PRIMARY_MODEL,
    messages,
    max_tokens: maxTokens,
    temperature: 0.1,
    user_id: userId,
  });

  if (primaryResult.success && primaryResult.content?.trim()) {
    return { success: true, content: primaryResult.content, model: PRIMARY_MODEL };
  }

  console.warn(
    `[process-categorized-report] Primary model (${PRIMARY_MODEL}) failed: ${primaryResult.error || "empty response"}. Trying fallback...`
  );

  // Try fallback model
  console.log(`[process-categorized-report] Trying fallback model: ${FALLBACK_MODEL}`);
  const fallbackResult = await callOpenRouter({
    model: FALLBACK_MODEL,
    thinking: "disabled", // structured extraction — skip 5-series adaptive thinking
    messages,
    max_tokens: maxTokens,
    temperature: 0.1,
    user_id: userId,
  });

  if (fallbackResult.success && fallbackResult.content?.trim()) {
    return { success: true, content: fallbackResult.content, model: FALLBACK_MODEL };
  }

  return {
    success: false,
    error: `All models failed. Primary (${PRIMARY_MODEL}): ${primaryResult.error || "empty"}. Fallback (${FALLBACK_MODEL}): ${fallbackResult.error || "empty"}`,
  };
}

// ============================
// Main handler
// ============================

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const {
      record_id,
      storage_path,
      original_file_name,
      report_category,
      report_sub_type,
      user_id,
      profile_id,
    } = body;

    console.log(
      `[process-categorized-report] Processing record ${record_id}, ` +
      `category: ${report_category}, subType: ${report_sub_type}, ` +
      `file: ${original_file_name}`
    );

    // Validate required fields
    if (!record_id || !storage_path || !report_category || !user_id) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing required fields: record_id, storage_path, report_category, user_id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Profile fallback: get default profile if not provided
    let effectiveProfileId = profile_id;
    if (!effectiveProfileId && user_id) {
      const { data: defaultProfile } = await supabase
        .from("health_profiles")
        .select("id")
        .eq("auth_user_id", user_id)
        .eq("is_default", true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || null;
    }

    // If still no profile, try to get it from the record itself
    if (!effectiveProfileId && record_id) {
      const { data: existingRecord } = await supabase
        .from("medical_records")
        .select("profile_id")
        .eq("id", record_id)
        .maybeSingle();
      effectiveProfileId = existingRecord?.profile_id || null;
    }

    if (!effectiveProfileId) {
      throw new Error("No profile_id could be determined for this record");
    }

    // Update status to processing
    await supabase
      .from("medical_records")
      .update({ processing_status: "processing", extraction_status: "processing" })
      .eq("id", record_id);

    // ---- Step 1: Download file(s) from storage — supports multi-file reports ----
    const allPaths = parseStoragePaths(storage_path);
    console.log(`[process-categorized-report] Downloading ${allPaths.length} file(s): ${allPaths.join(', ')}`);

    // ---- Step 2: Get extraction prompt ----
    const prompt = getExtractionPrompt(report_category, report_sub_type);

    // ---- Step 3: Build content parts: text prompt + all file image_url blocks ----
    const contentParts: { type: string; text?: string; image_url?: { url: string } }[] = [
      {
        type: "text",
        text: allPaths.length > 1
          ? `NOTE: This report spans ${allPaths.length} pages/images. Extract ALL data across ALL pages.\n\n${prompt}`
          : prompt,
      },
    ];

    for (const filePath of allPaths) {
      const { data: fileData, error: downloadError } = await supabase.storage
        .from("medical-records")
        .download(filePath);

      if (downloadError || !fileData) {
        console.error(`[process-categorized-report] Download error for ${filePath}:`, downloadError?.message);
        await supabase.from("medical_records").update({
          processing_status: "failed",
          extraction_status: "failed",
          error_message: `File download failed: ${filePath} — ${downloadError?.message}`,
        }).eq("id", record_id);
        return new Response(
          JSON.stringify({ success: false, error: `File download failed: ${filePath}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      // Determine MIME type from storage path extension
      const ext = filePath.toLowerCase().split(".").pop();
      const mimeType = ext === "pdf"
        ? "application/pdf"
        : ext === "png"
          ? "image/png"
          : "image/jpeg";

      const arrayBuffer = await fileData.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);
      let binary = "";
      for (let i = 0; i < uint8Array.length; i++) {
        binary += String.fromCharCode(uint8Array[i]);
      }
      const base64 = btoa(binary);

      console.log(
        `[process-categorized-report] File ${filePath} → base64 ` +
        `(${(base64.length / 1024).toFixed(1)} KB), MIME: ${mimeType}`
      );

      contentParts.push({
        type: "image_url",
        image_url: { url: `data:${mimeType};base64,${base64}` },
      });
    }

    // ---- Step 4: Call AI (primary → fallback) ----
    const aiMessages = [
      {
        role: "user" as const,
        content: contentParts,
      },
    ];

    let result = await callAIWithFallback(aiMessages, user_id, report_category);

    if (!result.success) {
      console.error(`[process-categorized-report] AI error (all models failed):`, result.error);
      await supabase.from("medical_records").update({
        processing_status: "failed",
        extraction_status: "failed",
        error_message: `AI extraction failed: ${result.error}`,
      }).eq("id", record_id);
      return new Response(
        JSON.stringify({ success: false, error: result.error }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- Step 6: Parse JSON from AI response ----
    let extracted: Record<string, any> = {};
    try {
      const rawContent = result.content?.trim() ?? "";
      console.log("[process-categorized-report] Raw AI response (first 500):", rawContent.substring(0, 500));
      console.log("[process-categorized-report] Model used:", result.model);

      // Try extractJSON utility first (handles markdown fences, brace matching, etc.)
      const parsed = extractJSON<Record<string, any>>(rawContent);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        extracted = parsed;
        console.log("[process-categorized-report] Parsed via extractJSON utility");
      } else {
        // Manual fallback parsing
        let jsonStr = rawContent;

        // Strip markdown code fences
        if (jsonStr.startsWith("```json")) jsonStr = jsonStr.slice(7);
        else if (jsonStr.startsWith("```")) jsonStr = jsonStr.slice(3);
        if (jsonStr.endsWith("```")) jsonStr = jsonStr.slice(0, -3);
        jsonStr = jsonStr.trim();

        try {
          extracted = JSON.parse(jsonStr);
        } catch {
          const firstBrace = rawContent.indexOf("{");
          const lastBrace = rawContent.lastIndexOf("}");
          if (firstBrace !== -1 && lastBrace > firstBrace) {
            jsonStr = rawContent.substring(firstBrace, lastBrace + 1);
            extracted = JSON.parse(jsonStr);
            console.log("[process-categorized-report] Extracted JSON via brace matching");
          } else {
            throw new Error("No JSON object found in AI response");
          }
        }
      }
    } catch (parseErr) {
      const rawSnippet = (result.content ?? "").substring(0, 800);
      console.error("[process-categorized-report] JSON parse error:", parseErr, "Raw response:", rawSnippet);
      await supabase.from("medical_records").update({
        processing_status: "failed",
        extraction_status: "failed",
        error_message: `Failed to parse AI response. Model: ${result.model}. Preview: ${rawSnippet.substring(0, 200)}`,
      }).eq("id", record_id);
      return new Response(
        JSON.stringify({ success: false, error: "Failed to parse extraction", raw_preview: rawSnippet.substring(0, 200) }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- Step 7: Validate extracted values ----
    extracted = validateExtractedValues(report_category, extracted);

    // Check extraction quality
    const nonNullCount = Object.values(extracted).filter(
      (v) => v !== null && v !== undefined
    ).length;
    const totalFields = Object.keys(extracted).length;
    const extractionQuality = totalFields > 0 ? nonNullCount / totalFields : 0;

    console.log(
      `[process-categorized-report] Extraction quality: ${nonNullCount}/${totalFields} fields ` +
      `(${(extractionQuality * 100).toFixed(0)}%)`
    );

    // ---- Step 8: Determine test_type ----
    const testType = getTestType(report_category, report_sub_type);

    // ---- Step 9: Extract report_date and metadata fields from results ----
    const reportDate = extracted.report_date || null;
    const labName = extracted.lab_name || null;
    delete extracted.report_date;
    delete extracted.lab_name;
    delete extracted.patient_name;

    // ---- Step 10: Upsert into diagnostic_tests ----
    // Table columns: id, profile_id, test_type, test_date, results (jsonb), source,
    //   source_document_id (FK→medical_records), lab_name, ordering_physician, notes,
    //   created_at, updated_at
    // NO user_id, NO medical_record_id, NO confidence_score columns

    // Delete any existing rows for this source document first to prevent duplicates
    // (upsert onConflict uses profile_id+test_type+test_date, but re-processing may
    // produce a different test_date, creating a duplicate instead of updating)
    await supabase
      .from("diagnostic_tests")
      .delete()
      .eq("source_document_id", record_id);

    const { data: diagnosticData, error: diagnosticError } = await supabase
      .from("diagnostic_tests")
      .insert(
        {
          profile_id: effectiveProfileId,
          test_type: testType,
          test_date: reportDate || new Date().toISOString().split("T")[0],
          results: extracted,
          source: "ai_extracted",
          source_document_id: record_id,
          ...(labName ? { lab_name: labName } : {}),
          notes: `Extracted from ${original_file_name || "report"}. Quality: ${(extractionQuality * 100).toFixed(0)}%`,
          updated_at: new Date().toISOString(),
        },
      )
      .select()
      .single();

    if (diagnosticError) {
      console.error(
        "[process-categorized-report] diagnostic_tests upsert error:",
        diagnosticError.message,
      );
      // Non-fatal: still update the medical record even if diagnostic_tests upsert fails
    } else {
      console.log(
        `[process-categorized-report] Saved to diagnostic_tests: id=${diagnosticData?.id}, ` +
        `test_type=${testType}`
      );
    }

    // ---- Step 11: Update medical_records with link and status ----
    const updateData: Record<string, any> = {
      processing_status: "completed",
      extraction_status: extractionQuality >= 0.5 ? "completed" : "manual_review",
      extracted_to_table: "diagnostic_tests",
      raw_extraction: extracted,
      error_message: null,
    };
    if (reportDate) updateData.report_date = reportDate;
    if (diagnosticData?.id) updateData.diagnostic_test_id = diagnosticData.id;

    await supabase.from("medical_records").update(updateData).eq("id", record_id);

    console.log(
      `[process-categorized-report] SUCCESS - record ${record_id}, test_type: ${testType}, ` +
      `fields: ${nonNullCount}/${totalFields}, quality: ${(extractionQuality * 100).toFixed(0)}%`
    );

    return new Response(
      JSON.stringify({
        success: true,
        record_id,
        test_type: testType,
        fields_extracted: nonNullCount,
        total_fields: totalFields,
        extraction_quality: extractionQuality,
        diagnostic_test_id: diagnosticData?.id ?? null,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error("[process-categorized-report] Unhandled error:", errorMessage);

    // Try to update the record as failed if we have a record_id
    try {
      const body = await req.clone().json().catch(() => ({}));
      if (body.record_id) {
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
        await supabase.from("medical_records").update({
          processing_status: "failed",
          extraction_status: "failed",
          error_message: errorMessage,
        }).eq("id", body.record_id);
      }
    } catch (updateErr) {
      console.error("[process-categorized-report] Failed to update error status:", updateErr);
    }

    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
