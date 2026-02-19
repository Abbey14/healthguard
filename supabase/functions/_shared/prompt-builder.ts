// ============================
// Specialist-Specific Prompt Builder
// ============================

import type {
  SpecialistDefinition,
  SpecialistOutput,
  CMOOutput,
} from "./specialist-types.ts";

// --- Interfaces for patient context ---

interface PatientProfile {
  first_name?: string;
  last_name?: string;
  date_of_birth?: string;
  gender?: string;
  blood_group?: string;
  height_cm?: number;
  weight_kg?: number;
}

interface Medication {
  medicine_name: string;
  dosage?: string;
  frequency?: string;
  salt_composition?: string;
  drug_class?: string;
}

interface HealthCondition {
  event_type: string;
  description: string;
  severity?: string;
  notes?: string;
}

interface TestResult {
  test_name: string;
  observed_value: string;
  unit?: string;
  reference_range_text?: string;
  status?: string;
  test_category?: string;
}

interface D1Finding {
  category: string;
  title: string;
  severity: string;
  details: string;
  affected_tests: string[];
  recommendations: string[];
  confidence: number;
}

export interface PatientContext {
  profile: PatientProfile;
  medications: Medication[];
  healthConditions: HealthCondition[];
  testResults: TestResult[];
  d1Findings: D1Finding[];
  reportDate?: string;
  labName?: string;
  bodyCompContext?: string;   // Formatted body composition text from build-patient-context.ts
  wearableContext?: string;   // Formatted wearable data text from build-patient-context.ts
  lifestyleContext?: string;  // Formatted lifestyle diary patterns from build-patient-context.ts
  adherenceContext?: string;  // Formatted treatment adherence data from build-patient-context.ts
  biomarkerTrendContext?: string;  // Formatted biomarker trends from biomarker_history via build-patient-context.ts
}

// --- Helper: Compute age from DOB ---

function computeAge(dob: string | undefined): string {
  if (!dob) return "Unknown";
  const birth = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return `${age} years`;
}

// --- Helper: Compute BMI ---

function computeBMI(height_cm?: number, weight_kg?: number): string {
  if (!height_cm || !weight_kg) return "Not available";
  const heightM = height_cm / 100;
  const bmi = weight_kg / (heightM * heightM);
  const rounded = Math.round(bmi * 10) / 10;
  let category = "";
  if (rounded < 18.5) category = "Underweight";
  else if (rounded < 23) category = "Normal (Asian criteria)";
  else if (rounded < 25) category = "Overweight (Asian criteria)";
  else category = "Obese (Asian criteria)";
  return `${rounded} (${category})`;
}

// --- Build compact patient summary ---

function buildPatientSummary(ctx: PatientContext): string {
  const p = ctx.profile;
  const lines: string[] = [];

  lines.push("## PATIENT PROFILE");
  lines.push(`- Name: ${p.first_name ?? "Unknown"} ${p.last_name ?? ""}`.trim());
  lines.push(`- Age: ${computeAge(p.date_of_birth)}`);
  lines.push(`- Gender: ${p.gender ?? "Unknown"}`);
  if (p.blood_group) lines.push(`- Blood Group: ${p.blood_group}`);
  lines.push(`- BMI: ${computeBMI(p.height_cm, p.weight_kg)}`);
  if (p.height_cm) lines.push(`- Height: ${p.height_cm} cm`);
  if (p.weight_kg) lines.push(`- Weight: ${p.weight_kg} kg`);

  if (ctx.reportDate || ctx.labName) {
    lines.push("");
    lines.push("## REPORT INFO");
    if (ctx.reportDate) lines.push(`- Report Date: ${ctx.reportDate}`);
    if (ctx.labName) lines.push(`- Lab: ${ctx.labName}`);
  }

  // Body Composition data (from build-patient-context.ts)
  if (ctx.bodyCompContext) {
    lines.push("");
    lines.push(ctx.bodyCompContext);
  }

  // Wearable / Daily Health data (from build-patient-context.ts)
  if (ctx.wearableContext) {
    lines.push("");
    lines.push(ctx.wearableContext);
  }

  // Lifestyle diary patterns (from build-patient-context.ts)
  if (ctx.lifestyleContext) {
    lines.push("");
    lines.push(ctx.lifestyleContext);
  }

  // Treatment adherence data (from build-patient-context.ts)
  if (ctx.adherenceContext) {
    lines.push("");
    lines.push(ctx.adherenceContext);
  }

  // Biomarker trend data (from build-patient-context.ts / biomarker_history)
  if (ctx.biomarkerTrendContext) {
    lines.push("");
    lines.push(ctx.biomarkerTrendContext);
  }

  return lines.join("\n");
}

// --- Build medications section ---

function buildMedicationsSection(medications: Medication[]): string {
  if (medications.length === 0) return "## MEDICATIONS\nNone reported.";

  const lines = ["## CURRENT MEDICATIONS"];
  for (const med of medications) {
    let line = `- **${med.medicine_name}**`;
    if (med.dosage) line += ` ${med.dosage}`;
    if (med.frequency) line += ` (${med.frequency})`;
    if (med.salt_composition) line += `\n  Salt: ${med.salt_composition}`;
    if (med.drug_class) line += `\n  Class: ${med.drug_class}`;
    lines.push(line);
  }
  return lines.join("\n");
}

// --- Build health conditions section ---

function buildConditionsSection(conditions: HealthCondition[]): string {
  if (conditions.length === 0) return "## HEALTH CONDITIONS\nNone reported.";

  const lines = ["## HEALTH CONDITIONS & HISTORY"];
  for (const c of conditions) {
    let line = `- ${c.event_type}: ${c.description}`;
    if (c.severity) line += ` (${c.severity})`;
    if (c.notes) line += ` — ${c.notes}`;
    lines.push(line);
  }
  return lines.join("\n");
}

// --- Filter test results by specialist ---

function filterTestsForSpecialist(
  tests: TestResult[],
  specialist: SpecialistDefinition,
): TestResult[] {
  if (specialist.type === "cmo" || specialist.type === "pharmacologist") {
    return tests; // CMO and Pharmacologist see all tests
  }

  const relevantNames = new Set(
    specialist.relevantTests.map((t) => t.toLowerCase()),
  );

  // Include all abnormal tests + tests relevant to this specialist
  return tests.filter((t) => {
    const nameLC = t.test_name.toLowerCase();
    const isRelevant = relevantNames.has(nameLC) ||
      [...relevantNames].some((r) => nameLC.includes(r) || r.includes(nameLC));
    const isAbnormal = t.status && t.status !== "normal" && t.status !== "Normal";
    return isRelevant || isAbnormal;
  });
}

// --- Filter D1 findings by specialist ---

function filterFindingsForSpecialist(
  findings: D1Finding[],
  specialist: SpecialistDefinition,
): D1Finding[] {
  if (specialist.type === "cmo" || specialist.type === "pharmacologist") {
    return findings; // See all findings
  }

  const relevantCats = new Set(
    specialist.relevantCategories.map((c) => c.toLowerCase()),
  );
  const relevantTests = new Set(
    specialist.relevantTests.map((t) => t.toLowerCase()),
  );

  return findings.filter((f) => {
    // Match by category
    const catMatch = f.category && relevantCats.has(f.category.toLowerCase());
    // Match by affected tests
    const testMatch = f.affected_tests?.some((t) => {
      const tLC = t.toLowerCase();
      return relevantTests.has(tLC) ||
        [...relevantTests].some((r) => tLC.includes(r) || r.includes(tLC));
    });
    return catMatch || testMatch;
  });
}

// --- Build test results table ---

function buildTestResultsTable(tests: TestResult[]): string {
  if (tests.length === 0) return "## LAB RESULTS\nNo relevant test results.";

  const lines = ["## LAB RESULTS", "| Test | Value | Unit | Reference Range | Status |", "| --- | --- | --- | --- | --- |"];
  for (const t of tests) {
    const status = t.status ?? "—";
    const unit = t.unit ?? "—";
    const ref = t.reference_range_text ?? "—";
    lines.push(`| ${t.test_name} | ${t.observed_value} | ${unit} | ${ref} | ${status} |`);
  }
  return lines.join("\n");
}

// --- Build D1 findings section ---

function buildD1FindingsSection(findings: D1Finding[]): string {
  if (findings.length === 0) return "## D1 TRIAGE FINDINGS\nNo relevant findings from automated triage.";

  const lines = ["## D1 TRIAGE FINDINGS (Automated — Review with your expertise)"];
  for (const f of findings) {
    lines.push(`\n### ${f.title} [${(f.severity ?? "unknown").toUpperCase()}] (confidence: ${Math.round((f.confidence ?? 0) * 100)}%)`);
    lines.push(f.details ?? "");
    if ((f.affected_tests ?? []).length > 0) {
      lines.push(`Affected tests: ${f.affected_tests.join(", ")}`);
    }
    if ((f.recommendations ?? []).length > 0) {
      lines.push(`D1 recommendations: ${f.recommendations.join("; ")}`);
    }
  }
  return lines.join("\n");
}

// --- Main: Build user prompt for a specialist ---

/**
 * Build the complete user prompt for a specialist agent.
 * Filters test results and D1 findings based on the specialist's domain.
 */
export function buildSpecialistUserPrompt(
  specialist: SpecialistDefinition,
  ctx: PatientContext,
): string {
  const filteredTests = filterTestsForSpecialist(ctx.testResults, specialist);
  const filteredFindings = filterFindingsForSpecialist(ctx.d1Findings, specialist);

  const sections = [
    buildPatientSummary(ctx),
    "",
    buildMedicationsSection(ctx.medications),
    "",
    buildConditionsSection(ctx.healthConditions),
    "",
    buildTestResultsTable(filteredTests),
    "",
    buildD1FindingsSection(filteredFindings),
  ];

  return sections.join("\n");
}

// --- Build CMO user prompt (includes all specialist outputs) ---

/**
 * Build the user prompt for the CMO, including all specialist outputs.
 */
export function buildCMOUserPrompt(
  ctx: PatientContext,
  specialistOutputs: SpecialistOutput[],
  pharmacologistOutput: SpecialistOutput | null,
): string {
  const sections = [
    buildPatientSummary(ctx),
    "",
    buildMedicationsSection(ctx.medications),
    "",
    buildConditionsSection(ctx.healthConditions),
  ];

  // Add specialist findings
  sections.push("");
  sections.push("## SPECIALIST PANEL FINDINGS");
  sections.push(`${specialistOutputs.length} specialists analyzed this patient's data:\n`);

  for (const spec of specialistOutputs) {
    sections.push(`### ${spec.specialist_name} (${spec.specialist_type})`);
    if (!spec.relevant) {
      sections.push("No relevant findings for this specialty.\n");
      continue;
    }
    sections.push(`Confidence: ${Math.round((spec.confidence ?? 0) * 100)}%`);
    for (const finding of (spec.consolidated_findings ?? [])) {
      sections.push(`- **${finding.title}** [${finding.severity}] — ${finding.clinical_reasoning}`);
      if (finding.is_root_cause) sections.push("  (Identified as ROOT CAUSE)");
      if (finding.is_drug_induced) sections.push(`  (Drug-induced: ${finding.drug_responsible})`);
    }
    if ((spec.cross_specialty_notes ?? []).length > 0) {
      sections.push("Cross-specialty notes:");
      for (const note of spec.cross_specialty_notes!) {
        sections.push(`  → To ${note.to_specialist}: ${note.note}`);
      }
    }
    sections.push("");
  }

  // Add pharmacologist findings
  if (pharmacologistOutput && pharmacologistOutput.relevant) {
    sections.push("### PHARMACOLOGIST REVIEW");
    for (const finding of (pharmacologistOutput.consolidated_findings ?? [])) {
      sections.push(`- **${finding.title}** [${finding.severity}] — Drug: ${finding.drug_responsible ?? "N/A"}`);
      sections.push(`  ${finding.clinical_reasoning}`);
    }
    sections.push("");
  }

  // Add all test results for reference
  sections.push(buildTestResultsTable(ctx.testResults));

  return sections.join("\n");
}

// --- Build Pharmacologist user prompt (includes all specialist outputs) ---

/**
 * Build the user prompt for the Pharmacologist, including all specialist findings.
 */
export function buildPharmacologistUserPrompt(
  ctx: PatientContext,
  specialistOutputs: SpecialistOutput[],
): string {
  const sections = [
    buildPatientSummary(ctx),
    "",
    buildMedicationsSection(ctx.medications),
    "",
    buildTestResultsTable(ctx.testResults),
    "",
  ];

  // Add all specialist findings for cross-reference
  sections.push("## ALL SPECIALIST FINDINGS (Cross-reference with medications)");
  for (const spec of specialistOutputs) {
    if (!spec.relevant || (spec.consolidated_findings ?? []).length === 0) continue;
    sections.push(`\n### ${spec.specialist_name} (${spec.specialist_type})`);
    for (const finding of (spec.consolidated_findings ?? [])) {
      sections.push(`- **${finding.title}** [${finding.severity}]`);
      if ((finding.evidence?.abnormal_tests ?? []).length > 0) {
        const tests = finding.evidence.abnormal_tests.map(
          (t) => `${t.test_name}: ${t.value} (ref: ${t.reference_range})`,
        );
        sections.push(`  Tests: ${tests.join(", ")}`);
      }
    }
  }

  // Add D1 drug-lab findings
  const drugLabFindings = ctx.d1Findings.filter(
    (f) => f.category === "drug_lab" || f.category === "duplicate_salt",
  );
  if (drugLabFindings.length > 0) {
    sections.push("");
    sections.push("## D1 DRUG-LAB INTERACTION FLAGS");
    for (const f of drugLabFindings) {
      sections.push(`- **${f.title}** [${f.severity}]: ${f.details}`);
    }
  }

  return sections.join("\n");
}
