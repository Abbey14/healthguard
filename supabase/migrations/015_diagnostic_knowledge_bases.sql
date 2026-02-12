-- ============================================================
-- 015_diagnostic_knowledge_bases.sql
-- Diagnostic Intelligence Engine: 5 Knowledge Base Tables
-- Run AFTER 014_medicines_tracker_link.sql
-- ============================================================

-- ============================================================
-- TABLE 1: test_relationships
-- How test results relate to each other for diagnostic reasoning
-- ============================================================

CREATE TABLE IF NOT EXISTS test_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_a TEXT NOT NULL,
  test_b TEXT NOT NULL,
  relationship_type TEXT NOT NULL CHECK (relationship_type IN (
    'confirms', 'rules_out', 'differential', 'prognostic', 'monitoring', 'precursor'
  )),
  condition_context TEXT NOT NULL,
  clinical_significance TEXT NOT NULL,
  example_pattern TEXT NOT NULL,
  bidirectional BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- TABLE 2: disease_signatures
-- Pattern matching templates for diseases/conditions
-- ============================================================

CREATE TABLE IF NOT EXISTS disease_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_name TEXT NOT NULL UNIQUE,
  icd10_code TEXT,
  category TEXT NOT NULL CHECK (category IN (
    'endocrine', 'hepatic', 'renal', 'cardiac', 'hematologic',
    'metabolic', 'autoimmune', 'infectious', 'nutritional',
    'oncologic', 'reproductive', 'respiratory', 'neurological'
  )),
  required_tests JSONB NOT NULL DEFAULT '[]'::jsonb,
  supporting_tests JSONB NOT NULL DEFAULT '[]'::jsonb,
  exclusion_criteria TEXT[] DEFAULT '{}',
  prevalence_india TEXT DEFAULT 'common' CHECK (prevalence_india IN ('very_common', 'common', 'uncommon', 'rare')),
  min_confidence_to_flag NUMERIC DEFAULT 0.6,
  key_differentials TEXT[] DEFAULT '{}',
  recommended_followup TEXT[] DEFAULT '{}',
  lifestyle_relevance TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- TABLE 3: causal_chains
-- How one abnormal test cascades to affect others
-- ============================================================

CREATE TABLE IF NOT EXISTS causal_chains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('metabolic', 'cascade', 'compensation', 'progression')),
  trigger_test TEXT NOT NULL,
  trigger_direction TEXT NOT NULL CHECK (trigger_direction IN ('high', 'low')),
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  clinical_explanation TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- TABLE 4: drug_lab_interactions
-- How medications affect lab test results
-- ============================================================

CREATE TABLE IF NOT EXISTS drug_lab_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drug_salt TEXT NOT NULL,
  affected_test TEXT NOT NULL,
  effect_direction TEXT NOT NULL CHECK (effect_direction IN ('increase', 'decrease', 'variable', 'false_positive', 'false_negative')),
  magnitude TEXT DEFAULT 'moderate' CHECK (magnitude IN ('minimal', 'moderate', 'significant')),
  mechanism TEXT NOT NULL,
  clinical_note TEXT NOT NULL,
  common_brands TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- TABLE 5: reversibility_staging
-- Stages and reversibility information for conditions
-- ============================================================

CREATE TABLE IF NOT EXISTS reversibility_staging (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  condition TEXT NOT NULL UNIQUE,
  stages JSONB NOT NULL DEFAULT '[]'::jsonb,
  key_monitoring_tests TEXT[] DEFAULT '{}',
  reversal_evidence TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);


-- ============================================================
-- SEED DATA: test_relationships (150+ edges)
-- ============================================================

-- ===================== Iron Studies Relationships =====================
INSERT INTO test_relationships (test_a, test_b, relationship_type, condition_context, clinical_significance, example_pattern, bidirectional) VALUES
('Hemoglobin', 'Ferritin', 'confirms', 'Iron Deficiency Anemia', 'Low ferritin confirms iron deficiency as the cause of low hemoglobin', 'Hb <12 + Ferritin <12 = confirmed iron deficiency anemia', true),
('Ferritin', 'Serum Iron', 'confirms', 'Iron Deficiency', 'Low serum iron with low ferritin confirms depleted iron stores', 'Ferritin <12 + Serum Iron <50 = depleted iron stores', true),
('Serum Iron', 'TIBC', 'confirms', 'Iron Deficiency Anemia', 'Low iron with high TIBC confirms iron deficiency; inverse relationship is diagnostic', 'Serum Iron <50 + TIBC >400 = classic iron deficiency pattern', true),
('TIBC', 'Transferrin Saturation', 'confirms', 'Iron Status Assessment', 'Low transferrin saturation with high TIBC confirms iron deficiency', 'TIBC >400 + TSAT <15% = iron deficiency confirmed', true),
('Ferritin', 'Transferrin Saturation', 'confirms', 'Iron Overload', 'High ferritin with high transferrin saturation suggests iron overload/hemochromatosis', 'Ferritin >500 + TSAT >45% = possible hemochromatosis', true),
('Hemoglobin', 'Transferrin Saturation', 'monitoring', 'Iron Replacement Therapy', 'Rising transferrin saturation precedes hemoglobin recovery during iron therapy', 'TSAT improves in 1-2 weeks; Hb follows in 4-8 weeks', false),
('Hemoglobin', 'Serum Iron', 'confirms', 'Anemia Classification', 'Low serum iron with low hemoglobin points toward iron-related anemia', 'Hb <11 + Serum Iron <40 = iron-related anemia likely', true),
('Ferritin', 'TIBC', 'differential', 'Iron Deficiency vs Chronic Disease', 'In iron deficiency TIBC is high; in chronic disease anemia TIBC is low-normal with elevated ferritin', 'Ferritin low + TIBC high = iron deficiency; Ferritin high + TIBC low = chronic disease', true),

-- ===================== Thyroid Cascade =====================
('TSH', 'Free T4', 'confirms', 'Hypothyroidism', 'High TSH with low Free T4 confirms primary hypothyroidism', 'TSH >10 + FT4 <0.8 = overt hypothyroidism', true),
('TSH', 'Free T3', 'confirms', 'Hyperthyroidism', 'Low TSH with high Free T3 confirms thyrotoxicosis; T3 thyrotoxicosis if FT4 normal', 'TSH <0.1 + FT3 >6 = T3 thyrotoxicosis', true),
('Free T4', 'Free T3', 'confirms', 'Thyroid Function', 'Both elevated with suppressed TSH confirms hyperthyroidism; both low confirms hypothyroidism', 'FT4 high + FT3 high + TSH low = hyperthyroid', true),
('TSH', 'Total T4', 'monitoring', 'Thyroid Replacement', 'Total T4 used to monitor thyroid replacement when binding protein changes are suspected', 'TSH normalizing + Total T4 mid-range = adequate replacement', false),
('TSH', 'Total T3', 'differential', 'T3 Thyrotoxicosis', 'Suppressed TSH with normal FT4 but elevated Total T3 indicates T3 thyrotoxicosis', 'TSH <0.1 + FT4 normal + Total T3 >200 = T3 thyrotoxicosis', false),
('Free T4', 'Total T4', 'differential', 'Binding Protein Abnormality', 'Discrepancy between Free T4 and Total T4 suggests TBG abnormality (pregnancy, OCP use)', 'FT4 normal + Total T4 elevated = elevated TBG (pregnancy/estrogen)', true),
('Free T3', 'Total T3', 'confirms', 'Thyroid Status', 'Both free and total T3 elevated confirms excess thyroid hormone production', 'FT3 elevated + Total T3 elevated = excess T3 production', true),

-- ===================== Diabetes Monitoring =====================
('Fasting Glucose', 'HbA1c', 'confirms', 'Diabetes Diagnosis', 'Elevated fasting glucose confirmed by elevated HbA1c establishes diabetes diagnosis', 'FBS >126 + HbA1c >6.5% = diabetes mellitus confirmed', true),
('HbA1c', 'Fasting Insulin', 'differential', 'Insulin Resistance vs Beta Cell Failure', 'High HbA1c with high insulin = insulin resistance; high HbA1c with low insulin = beta cell failure', 'HbA1c >7 + Insulin >25 = insulin resistant; HbA1c >7 + Insulin <5 = beta cell failure', true),
('Fasting Insulin', 'HOMA-IR', 'confirms', 'Insulin Resistance', 'Elevated fasting insulin with high HOMA-IR confirms insulin resistance', 'Fasting Insulin >15 + HOMA-IR >2.5 = insulin resistance confirmed', true),
('Fasting Glucose', 'Post-Prandial Glucose', 'monitoring', 'Glycemic Control', 'Comparing fasting and post-prandial glucose reveals pattern of glycemic dysregulation', 'FBS normal + PPBS >200 = post-prandial hyperglycemia (early diabetes sign)', false),
('HbA1c', 'Post-Prandial Glucose', 'confirms', 'Glycemic Variability', 'Elevated HbA1c with high post-prandial glucose indicates poor postprandial control', 'HbA1c >7 + PPBS >200 = inadequate postprandial glucose management', true),
('Fasting Glucose', 'HOMA-IR', 'confirms', 'Metabolic Syndrome', 'Elevated fasting glucose with high HOMA-IR confirms metabolic insulin resistance', 'FBS >100 + HOMA-IR >3 = metabolic syndrome component confirmed', true),
('Fasting Glucose', 'Fasting Insulin', 'confirms', 'Prediabetes Assessment', 'Mildly elevated glucose with elevated insulin indicates compensated insulin resistance', 'FBS 100-110 + Insulin >20 = compensated insulin resistance (prediabetes)', true),
('HbA1c', 'HOMA-IR', 'monitoring', 'Diabetes Progression', 'Rising HOMA-IR with stable HbA1c suggests increasing resistance before glycemic deterioration', 'HOMA-IR trending up while HbA1c stable = worsening resistance, decompensation ahead', false),

-- ===================== Liver Damage Patterns =====================
('ALT', 'AST', 'confirms', 'Liver Injury', 'ALT and AST both elevated confirms hepatocellular damage; ratio helps identify cause', 'ALT >AST = hepatitis/NAFLD; AST >ALT (>2:1) = alcoholic liver disease', true),
('ALT', 'GGT', 'differential', 'Alcoholic vs Non-Alcoholic Liver Disease', 'Elevated GGT with AST/ALT ratio >2 suggests alcoholic etiology; elevated ALT alone suggests NAFLD', 'GGT >3x + AST/ALT >2 = alcoholic; ALT >AST + normal GGT = NAFLD', true),
('AST', 'GGT', 'confirms', 'Alcoholic Liver Disease', 'GGT is the most sensitive marker for alcohol use; combined with high AST confirms alcoholic hepatitis', 'AST >2x + GGT >3x = alcoholic liver disease likely', true),
('GGT', 'Alkaline Phosphatase', 'confirms', 'Cholestatic Liver Disease', 'Both elevated confirms cholestasis; isolated ALP elevation may be bone origin', 'GGT >2x + ALP >2x = cholestatic pattern confirmed', true),
('Alkaline Phosphatase', 'Total Bilirubin', 'confirms', 'Obstructive Jaundice', 'Elevated ALP with elevated bilirubin confirms biliary obstruction', 'ALP >3x + Total Bilirubin >3 = obstructive jaundice pattern', true),
('Total Bilirubin', 'Direct Bilirubin', 'differential', 'Jaundice Classification', 'Predominantly direct bilirubin = obstructive; predominantly indirect = hemolytic/Gilbert', 'Direct >50% of Total = obstructive; Indirect >80% = hemolytic or Gilbert', true),
('ALT', 'Albumin', 'prognostic', 'Chronic Liver Disease', 'Elevated ALT with declining albumin suggests progression from acute damage to chronic dysfunction', 'ALT persistent + Albumin <3.5 = chronic liver disease progression', false),
('AST', 'Total Bilirubin', 'prognostic', 'Liver Disease Severity', 'Very high AST with rising bilirubin indicates severe hepatocellular damage', 'AST >10x + Bilirubin >5 = severe acute hepatitis', false),
('ALT', 'Total Bilirubin', 'monitoring', 'Drug-Induced Liver Injury', 'ALT >3x ULN with bilirubin >2x ULN without obstruction = Hy''s Law (serious DILI)', 'ALT >3x + Bilirubin >2x (no obstruction) = Hy''s Law; stop offending drug', false),
('Albumin', 'Total Protein', 'confirms', 'Liver Synthetic Function', 'Both low confirms impaired liver synthetic function', 'Albumin <3.0 + Total Protein <6.0 = liver synthetic failure', true),
('Direct Bilirubin', 'Alkaline Phosphatase', 'confirms', 'Biliary Obstruction', 'Both elevated strongly suggests biliary obstruction requiring imaging', 'Direct Bilirubin >1.0 + ALP >3x = biliary obstruction, needs ultrasound', true),

-- ===================== Kidney Function Cascade =====================
('Serum Creatinine', 'eGFR', 'confirms', 'Kidney Function Assessment', 'Rising creatinine with falling eGFR confirms renal function decline', 'Creatinine >1.5 + eGFR <60 = CKD stage 3 or worse', true),
('eGFR', 'Blood Urea Nitrogen', 'confirms', 'Renal Impairment', 'Low eGFR with elevated BUN confirms impaired renal clearance', 'eGFR <45 + BUN >40 = significant renal impairment', true),
('Blood Urea Nitrogen', 'Serum Creatinine', 'differential', 'Pre-Renal vs Intrinsic Renal', 'BUN/Creatinine ratio >20:1 suggests pre-renal (dehydration); ratio <10:1 suggests intrinsic renal', 'BUN/Cr >20 = dehydration or GI bleed; BUN/Cr <10 = intrinsic renal or liver disease', true),
('Serum Creatinine', 'Potassium', 'prognostic', 'CKD Complications', 'Rising creatinine with hyperkalemia indicates dangerous CKD progression', 'Creatinine >3.0 + K >5.5 = urgent CKD complication, risk of cardiac arrhythmia', false),
('eGFR', 'Uric Acid', 'confirms', 'Renal Urate Handling', 'Low eGFR with elevated uric acid confirms impaired urate excretion', 'eGFR <60 + Uric Acid >8 = renal urate retention', true),
('Potassium', 'Sodium', 'differential', 'Electrolyte Imbalance', 'Inverse changes suggest specific etiologies: high K + low Na = Addison; low K + high Na = Cushing', 'K >5.5 + Na <130 = Addison disease; K <3.0 + Na >145 = Cushing or hyperaldosteronism', true),
('Serum Creatinine', 'Uric Acid', 'monitoring', 'Gout with CKD', 'Both elevated indicates impaired renal clearance worsening gout risk', 'Creatinine >1.5 + Uric Acid >8 = renal gout, avoid nephrotoxic urate-lowering agents', false),
('Blood Urea Nitrogen', 'Uric Acid', 'confirms', 'Renal Clearance', 'Both elevated with normal hydration confirms global renal clearance impairment', 'BUN >30 + Uric Acid >8 = impaired renal clearance of nitrogenous waste', true),
('eGFR', 'Sodium', 'monitoring', 'CKD Electrolyte Management', 'Declining eGFR with hyponatremia suggests dilutional effect or SIADH in CKD', 'eGFR <30 + Na <130 = dilutional hyponatremia in advanced CKD', false),

-- ===================== Lipid Risk =====================
('LDL Cholesterol', 'Total Cholesterol', 'confirms', 'Hypercholesterolemia', 'Elevated LDL driving elevated total cholesterol confirms primary hypercholesterolemia', 'LDL >160 + TC >240 = LDL-driven hypercholesterolemia', true),
('LDL Cholesterol', 'HDL Cholesterol', 'prognostic', 'Cardiovascular Risk', 'High LDL with low HDL dramatically increases cardiovascular risk', 'LDL >160 + HDL <40 = very high cardiovascular risk', true),
('HDL Cholesterol', 'Triglycerides', 'confirms', 'Metabolic Dyslipidemia', 'Low HDL with elevated triglycerides is the hallmark of metabolic/atherogenic dyslipidemia', 'HDL <40 + TG >200 = atherogenic dyslipidemia (metabolic syndrome)', true),
('Triglycerides', 'VLDL Cholesterol', 'confirms', 'Hypertriglyceridemia', 'Elevated triglycerides with high VLDL confirms triglyceride-rich lipoprotein excess', 'TG >200 + VLDL >40 = VLDL-driven hypertriglyceridemia', true),
('LDL Cholesterol', 'hsCRP', 'prognostic', 'Residual Cardiovascular Risk', 'Elevated LDL with elevated hsCRP indicates combined lipid and inflammatory cardiovascular risk', 'LDL >130 + hsCRP >3 = high residual CV risk; consider statin + anti-inflammatory approach', true),
('Total Cholesterol', 'HDL Cholesterol', 'prognostic', 'Atherogenic Index', 'TC/HDL ratio >5 indicates elevated atherogenic risk regardless of individual values', 'TC 220 + HDL 40 = ratio 5.5 = elevated atherogenic risk', true),
('Triglycerides', 'LDL Cholesterol', 'differential', 'Lipid Phenotyping', 'High TG with high LDL = combined hyperlipidemia; high TG with normal LDL = isolated hypertriglyceridemia', 'TG >300 + LDL >160 = combined; TG >300 + LDL <130 = isolated hypertriglyceridemia', true),
('Total Cholesterol', 'Triglycerides', 'confirms', 'Familial Combined Hyperlipidemia', 'Both elevated in a young person suggests familial combined hyperlipidemia', 'TC >250 + TG >200 in age <40 = consider familial combined hyperlipidemia', true),

-- ===================== Anemia Differential =====================
('Hemoglobin', 'MCV', 'differential', 'Anemia Classification', 'MCV classifies anemia: low MCV = microcytic (iron def/thal), high MCV = macrocytic (B12/folate), normal MCV = normocytic', 'Hb <10 + MCV <80 = microcytic; Hb <10 + MCV >100 = macrocytic', true),
('MCV', 'MCH', 'confirms', 'Red Cell Characterization', 'Both low confirms hypochromic microcytic anemia; both high confirms macrocytic anemia', 'MCV <75 + MCH <25 = hypochromic microcytic (iron deficiency or thalassemia)', true),
('MCH', 'MCHC', 'confirms', 'Hypochromic Anemia', 'Both low confirms hypochromic anemia; helps differentiate from thalassemia', 'MCH <25 + MCHC <30 = hypochromic anemia confirmed', true),
('MCV', 'RDW', 'differential', 'Iron Deficiency vs Thalassemia', 'Low MCV with high RDW suggests iron deficiency; low MCV with normal RDW suggests thalassemia trait', 'MCV <75 + RDW >15 = iron deficiency; MCV <75 + RDW <14 = thalassemia trait', true),
('Hemoglobin', 'RDW', 'prognostic', 'Anemia Severity', 'Very high RDW with falling hemoglobin suggests active mixed deficiency or myelodysplasia', 'Hb <8 + RDW >18 = severe anemia with marked anisocytosis', false),
('Ferritin', 'Vitamin B12', 'differential', 'Mixed Nutritional Anemia', 'Both low in an anemic patient confirms mixed nutritional anemia (common in India)', 'Ferritin <15 + B12 <200 + Hb <10 = combined iron and B12 deficiency (dimorphic anemia)', true),
('Vitamin B12', 'Folate', 'differential', 'Macrocytic Anemia Cause', 'B12 low with normal folate = B12 deficiency; both low = combined deficiency; folate low with normal B12 = folate deficiency', 'B12 <200 + Folate normal = B12 deficiency; B12 normal + Folate <3 = folate deficiency', true),
('Hemoglobin', 'Ferritin', 'monitoring', 'Iron Replacement Response', 'Rising ferritin followed by rising hemoglobin confirms response to iron therapy', 'Ferritin rising at 2 weeks; Hb rising at 4-6 weeks = adequate iron replacement response', false),
('MCV', 'Vitamin B12', 'confirms', 'Megaloblastic Anemia', 'High MCV with low B12 confirms megaloblastic anemia due to B12 deficiency', 'MCV >100 + B12 <200 = B12 deficiency megaloblastic anemia', true),
('MCV', 'Folate', 'confirms', 'Folate Deficiency Anemia', 'High MCV with low folate confirms folate deficiency as cause of macrocytic anemia', 'MCV >100 + Folate <3 = folate deficiency megaloblastic anemia', true),
('Hemoglobin', 'MCHC', 'confirms', 'Anemia Type', 'Low MCHC with low Hb confirms hypochromic anemia', 'Hb <10 + MCHC <30 = hypochromic anemia', true),

-- ===================== Cardiac Risk =====================
('hsCRP', 'Homocysteine', 'prognostic', 'Cardiovascular Risk Stratification', 'Both elevated indicates combined inflammatory and metabolic cardiovascular risk', 'hsCRP >3 + Homocysteine >15 = high combined cardiovascular risk', true),
('Homocysteine', 'Lipoprotein(a)', 'prognostic', 'Genetic Cardiovascular Risk', 'Both elevated suggests genetic predisposition to atherosclerosis', 'Homocysteine >20 + Lp(a) >75 = genetic cardiovascular risk; aggressive management needed', true),
('Lipoprotein(a)', 'LDL Cholesterol', 'prognostic', 'Atherogenic Risk', 'Elevated Lp(a) with elevated LDL dramatically increases atherosclerotic risk', 'Lp(a) >75 + LDL >160 = very high atherogenic burden', true),
('hsCRP', 'LDL Cholesterol', 'prognostic', 'ASCVD Risk Enhancement', 'Elevated hsCRP enhances cardiovascular risk even with moderately elevated LDL', 'hsCRP >2 + LDL >100 = enhanced ASCVD risk; consider earlier statin therapy', true),
('Troponin', 'CK-MB', 'confirms', 'Myocardial Infarction', 'Both elevated confirms acute myocardial injury; troponin is more sensitive and specific', 'Troponin >0.04 + CK-MB >25 = acute MI confirmed', true),
('Troponin', 'BNP', 'differential', 'MI vs Heart Failure', 'High troponin + high BNP = MI with heart failure; normal troponin + high BNP = heart failure without acute MI', 'Troponin elevated + BNP >400 = MI with HF; Troponin normal + BNP >400 = chronic HF', true),
('BNP', 'hsCRP', 'prognostic', 'Heart Failure Prognosis', 'Elevated BNP with elevated hsCRP indicates inflammatory component in heart failure with worse prognosis', 'BNP >300 + hsCRP >5 = decompensated HF with inflammation; poor prognosis', true),
('hsCRP', 'Troponin', 'differential', 'Myocarditis vs MI', 'Both elevated; CRP suggests inflammatory etiology (myocarditis) vs purely ischemic (MI)', 'hsCRP very high + Troponin moderate = consider myocarditis; normal hsCRP + Troponin high = ischemic MI', true),
('CK-MB', 'BNP', 'monitoring', 'Post-MI Heart Failure', 'Rising BNP after MI indicates developing heart failure as a complication', 'CK-MB normalizing but BNP rising = post-MI heart failure developing', false),
('Homocysteine', 'Vitamin B12', 'confirms', 'Hyperhomocysteinemia Cause', 'Elevated homocysteine with low B12 confirms B12 deficiency as the cause', 'Homocysteine >15 + B12 <200 = B12 deficiency driving cardiovascular risk', true),

-- ===================== Inflammation Markers =====================
('CRP', 'ESR', 'confirms', 'Systemic Inflammation', 'Both elevated confirms significant systemic inflammation; CRP rises faster, ESR is slower', 'CRP >50 + ESR >40 = active systemic inflammation confirmed', true),
('CRP', 'WBC Count', 'confirms', 'Acute Infection', 'Both elevated strongly suggests acute infection rather than chronic inflammation', 'CRP >100 + WBC >15000 = acute bacterial infection likely', true),
('WBC Count', 'Neutrophils', 'confirms', 'Bacterial Infection', 'Elevated WBC driven by neutrophilia confirms bacterial infection; lymphocytosis suggests viral', 'WBC >12000 + Neutrophils >80% = bacterial; WBC elevated + Lymphocytes >50% = viral', true),
('ESR', 'Procalcitonin', 'differential', 'Bacterial vs Non-Bacterial Inflammation', 'Elevated ESR with elevated procalcitonin confirms bacterial etiology; normal PCT = non-bacterial inflammation', 'ESR >50 + PCT >0.5 = bacterial infection; ESR >50 + PCT <0.1 = non-bacterial inflammation', true),
('CRP', 'Procalcitonin', 'differential', 'Sepsis Assessment', 'Very elevated procalcitonin with CRP confirms severe bacterial infection/sepsis', 'CRP >100 + PCT >2 = sepsis likely; CRP elevated + PCT normal = non-bacterial inflammation', true),
('WBC Count', 'Procalcitonin', 'confirms', 'Sepsis Diagnosis', 'Abnormal WBC (high or low) with elevated procalcitonin strongly suggests sepsis', 'WBC >12000 or <4000 + PCT >2 = SIRS/sepsis criteria met', true),
('Neutrophils', 'Procalcitonin', 'monitoring', 'Antibiotic Response', 'Falling procalcitonin with normalizing neutrophils confirms response to antibiotic therapy', 'PCT falling + Neutrophils normalizing = antibiotic therapy effective', false),
('CRP', 'Neutrophils', 'confirms', 'Acute Bacterial Inflammation', 'Markedly elevated CRP with neutrophilia is classic acute bacterial infection pattern', 'CRP >50 + Neutrophils >80% = acute bacterial infection', true),
('ESR', 'WBC Count', 'differential', 'Acute vs Chronic Inflammation', 'Very high ESR with mildly elevated WBC suggests chronic inflammation; both high = acute', 'ESR >100 + WBC mildly elevated = TB, autoimmune, malignancy; both very high = acute', true),

-- ===================== Calcium-Bone Metabolism =====================
('Serum Calcium', 'Serum Phosphorus', 'differential', 'Parathyroid Disorders', 'Inverse relationship is diagnostic: high Ca + low P = hyperparathyroidism; low Ca + high P = hypoparathyroidism', 'Ca >10.5 + P <2.5 = hyperPTH; Ca <8.5 + P >5.0 = hypoPTH', true),
('Serum Calcium', 'Vitamin D (25-OH)', 'confirms', 'Vitamin D Deficiency', 'Low calcium with low vitamin D confirms nutritional calcium deficiency from inadequate vitamin D', 'Ca <8.5 + Vit D <20 = vitamin D deficiency causing hypocalcemia', true),
('Vitamin D (25-OH)', 'Alkaline Phosphatase', 'confirms', 'Osteomalacia', 'Low vitamin D with elevated ALP confirms bone mineral mobilization (osteomalacia/rickets)', 'Vit D <10 + ALP >150 = osteomalacia with active bone turnover', true),
('Serum Phosphorus', 'Vitamin D (25-OH)', 'confirms', 'Rickets/Osteomalacia', 'Low phosphorus with low vitamin D confirms phosphorus depletion from vitamin D deficiency', 'P <2.5 + Vit D <15 = phosphorus depletion from vitamin D deficiency', true),
('Alkaline Phosphatase', 'Serum Calcium', 'differential', 'ALP Source Identification', 'Elevated ALP with elevated calcium = bone (hyperPTH); elevated ALP with normal calcium + elevated GGT = hepatic', 'ALP high + Ca high = bone (hyperPTH); ALP high + GGT high = liver origin', true),
('Serum Calcium', 'Albumin', 'confirms', 'True Calcium Status', 'Low albumin falsely lowers total calcium; corrected calcium = total Ca + 0.8*(4.0-albumin)', 'Ca 7.8 + Albumin 2.0 = corrected Ca 9.4 (actually normal)', true),

-- ===================== Hormone Cascades =====================
('FSH', 'LH', 'confirms', 'Gonadal Axis Assessment', 'Both elevated = primary gonadal failure; both low = secondary (pituitary) cause', 'FSH >25 + LH >25 = primary gonadal failure; both <2 = pituitary insufficiency', true),
('FSH', 'Estradiol', 'confirms', 'Menopause', 'High FSH with low estradiol confirms menopause or ovarian failure', 'FSH >40 + Estradiol <20 = menopause confirmed', true),
('LH', 'Testosterone', 'differential', 'Hypogonadism Classification', 'High LH + low testosterone = primary; low LH + low testosterone = secondary hypogonadism', 'LH >15 + Testosterone <200 = primary; LH <2 + Testosterone <200 = secondary', true),
('FSH', 'Testosterone', 'confirms', 'Male Hypogonadism', 'High FSH with low testosterone confirms primary testicular failure', 'FSH >15 + Testosterone <200 = primary testicular failure (Klinefelter, orchitis)', true),
('Estradiol', 'Progesterone', 'monitoring', 'Ovulation Confirmation', 'Mid-luteal progesterone >3 ng/mL with appropriate estradiol confirms ovulation occurred', 'Day 21 Progesterone >3 + Estradiol appropriate = ovulation confirmed', false),
('LH', 'FSH', 'differential', 'PCOS Diagnosis', 'LH/FSH ratio >2:1 is suggestive of PCOS when combined with clinical features', 'LH >12 + FSH <6 (ratio >2) = suggestive of PCOS', true),
('Testosterone', 'Prolactin', 'differential', 'Cause of Menstrual Irregularity', 'High testosterone suggests PCOS; high prolactin suggests prolactinoma', 'Testosterone >70 (F) = PCOS workup; Prolactin >50 = prolactinoma workup', true),
('Prolactin', 'TSH', 'confirms', 'Hypothyroidism-Induced Hyperprolactinemia', 'Elevated prolactin with elevated TSH confirms hypothyroidism as cause of hyperprolactinemia', 'Prolactin mildly elevated + TSH >10 = hypothyroid-driven hyperprolactinemia; treat thyroid first', true),
('LH', 'Estradiol', 'monitoring', 'Fertility Treatment', 'LH surge with rising estradiol indicates imminent ovulation in fertility monitoring', 'LH surge + Estradiol >200 = imminent ovulation, time for IUI/intercourse', false),
('Testosterone', 'DHEA-S', 'differential', 'Androgen Excess Source', 'High testosterone + high DHEA-S = adrenal source; high testosterone + normal DHEA-S = ovarian source', 'Testosterone >70 + DHEA-S >500 = adrenal; Testosterone >70 + DHEA-S normal = ovarian (PCOS)', true),
('Cortisol', 'DHEA-S', 'confirms', 'Adrenal Function', 'Both low confirms adrenal insufficiency; both high suggests adrenal hyperfunction', 'Cortisol <3 + DHEA-S <35 = adrenal insufficiency', true),

-- ===================== Cross-System Links =====================
('HbA1c', 'Serum Creatinine', 'prognostic', 'Diabetic Nephropathy', 'Persistently elevated HbA1c with rising creatinine indicates diabetic nephropathy progression', 'HbA1c >8 for years + Creatinine rising = diabetic nephropathy developing', false),
('Vitamin B12', 'Homocysteine', 'confirms', 'B12 Functional Deficiency', 'Low B12 with elevated homocysteine confirms functional B12 deficiency even if B12 borderline', 'B12 200-300 + Homocysteine >15 = functional B12 deficiency confirmed', true),
('ALT', 'Triglycerides', 'confirms', 'NAFLD/Metabolic Syndrome', 'Elevated ALT with elevated triglycerides is classic pattern for non-alcoholic fatty liver', 'ALT >45 + TG >200 = NAFLD likely, especially with insulin resistance', true),
('TSH', 'Total Cholesterol', 'confirms', 'Hypothyroid Dyslipidemia', 'Elevated TSH with elevated total cholesterol confirms hypothyroid-driven dyslipidemia', 'TSH >10 + TC >250 = hypothyroid dyslipidemia; treat thyroid before adding statin', true),
('Hemoglobin', 'Serum Creatinine', 'confirms', 'Renal Anemia', 'Low hemoglobin with elevated creatinine and low eGFR confirms anemia of chronic kidney disease', 'Hb <10 + Creatinine >3 + eGFR <30 = renal anemia; consider EPO therapy', true),
('Fasting Glucose', 'Triglycerides', 'confirms', 'Metabolic Syndrome', 'Both elevated simultaneously is a hallmark of metabolic syndrome', 'FBS >100 + TG >150 = two metabolic syndrome criteria met', true),
('Uric Acid', 'Serum Creatinine', 'prognostic', 'Gout-CKD Comorbidity', 'Both elevated indicates dual risk of gout flares and kidney function decline', 'Uric Acid >8 + Creatinine >1.5 = CKD-related hyperuricemia; avoid NSAIDs for gout', true),
('Albumin', 'Serum Creatinine', 'prognostic', 'Hepatorenal Syndrome', 'Low albumin with rising creatinine in cirrhosis suggests hepatorenal syndrome', 'Albumin <2.5 + Creatinine rising (in cirrhosis) = hepatorenal syndrome risk', false),
('Ferritin', 'ALT', 'differential', 'Iron Overload vs Inflammation', 'Elevated ferritin with elevated ALT may indicate iron overload damaging liver or inflammatory cause', 'Ferritin >500 + ALT >100 = consider hemochromatosis or chronic hepatitis', true),
('Platelet Count', 'ALT', 'prognostic', 'Liver Fibrosis', 'Low platelets with elevated ALT suggests advanced liver fibrosis (APRI/FIB-4 scores)', 'Platelets <100K + ALT >60 = advanced fibrosis likely; calculate FIB-4 score', true),
('Vitamin D (25-OH)', 'Serum Calcium', 'monitoring', 'Vitamin D Supplementation', 'Monitor calcium during high-dose vitamin D supplementation to avoid hypercalcemia', 'Vit D rising on supplements + Ca >10.5 = reduce vitamin D dose, risk of toxicity', false),
('HbA1c', 'ALT', 'confirms', 'Diabetic Liver Disease', 'Elevated HbA1c with elevated ALT strongly suggests NAFLD in diabetic patients', 'HbA1c >7 + ALT >40 = diabetic NAFLD very likely; liver ultrasound recommended', true),
('TSH', 'Hemoglobin', 'confirms', 'Hypothyroid Anemia', 'Elevated TSH with low hemoglobin suggests hypothyroidism contributing to anemia', 'TSH >10 + Hb <11 = hypothyroid anemia; thyroid replacement may improve anemia', true),
('Urine Protein', 'Serum Creatinine', 'confirms', 'Kidney Disease Progression', 'Proteinuria with rising creatinine confirms progressive kidney damage', 'Urine Protein positive + Creatinine rising = progressive kidney disease', true),
('Urine Protein', 'Albumin', 'confirms', 'Nephrotic Syndrome', 'Heavy proteinuria with very low albumin confirms nephrotic syndrome', 'Urine Protein 3+ + Albumin <2.5 = nephrotic syndrome', true),
('eGFR', 'Hemoglobin', 'monitoring', 'CKD Anemia Monitoring', 'Declining eGFR eventually causes anemia from reduced EPO production', 'eGFR <30 + Hb <10 = CKD anemia; check iron studies and consider EPO', true),
('Platelet Count', 'Hemoglobin', 'differential', 'Pancytopenia vs Isolated Cytopenia', 'Both low suggests bone marrow involvement; isolated low hemoglobin = pure anemia', 'Platelets <100K + Hb <10 + WBC <4000 = pancytopenia; bone marrow evaluation needed', true),
('WBC Count', 'Hemoglobin', 'confirms', 'Pancytopenia', 'Low WBC with low hemoglobin may indicate aplastic anemia or marrow infiltration', 'WBC <3000 + Hb <9 = bicytopenia; consider marrow pathology', true),
('Fasting Insulin', 'Triglycerides', 'confirms', 'Insulin Resistance Syndrome', 'Elevated fasting insulin with elevated triglycerides is hallmark of insulin resistance', 'Insulin >20 + TG >200 = insulin resistance driving lipid abnormality', true),
('Cortisol', 'Fasting Glucose', 'confirms', 'Cushing Syndrome', 'High cortisol with elevated fasting glucose suggests Cushing syndrome', 'Cortisol AM >25 + FBS >126 = Cushing syndrome likely; confirm with dexamethasone suppression', true),
('TSH', 'Triglycerides', 'confirms', 'Hypothyroid Lipid Effect', 'Elevated TSH with elevated triglycerides confirms thyroid-driven lipid abnormality', 'TSH >10 + TG >200 = hypothyroid-driven hypertriglyceridemia', true),

-- Additional cross-system relationships
('HBsAg', 'ALT', 'confirms', 'Active Hepatitis B', 'Positive HBsAg with elevated ALT confirms active hepatitis B infection with liver inflammation', 'HBsAg positive + ALT >2x ULN = active hepatitis B with liver damage', false),
('Anti-HCV', 'ALT', 'confirms', 'Hepatitis C Infection', 'Positive Anti-HCV with elevated ALT suggests active hepatitis C infection', 'Anti-HCV positive + ALT elevated = likely active HCV; confirm with HCV RNA', false),
('Fasting Glucose', 'HDL Cholesterol', 'confirms', 'Metabolic Syndrome', 'Elevated glucose with low HDL is a metabolic syndrome pattern', 'FBS >100 + HDL <40 (M) or <50 (F) = metabolic syndrome components', true),
('ESR', 'Hemoglobin', 'differential', 'Anemia Effect on ESR', 'Anemia falsely elevates ESR; must interpret ESR in context of hemoglobin level', 'ESR >40 + Hb <10 = ESR may be falsely elevated due to anemia; use CRP instead', true),
('Uric Acid', 'Triglycerides', 'confirms', 'Metabolic Syndrome Component', 'Both elevated together is a metabolic syndrome pattern', 'Uric Acid >7 + TG >200 = metabolic syndrome features', true),
('Hemoglobin', 'HbA1c', 'differential', 'HbA1c Interpretation', 'Hemoglobin status affects HbA1c accuracy: iron deficiency may falsely elevate HbA1c', 'Hb <10 (iron def) + HbA1c apparently high = HbA1c may be falsely elevated; use fructosamine', true),
('Potassium', 'Serum Creatinine', 'monitoring', 'ACE Inhibitor Monitoring', 'Both may rise with ACE inhibitor/ARB therapy; needs regular monitoring', 'K >5.5 + Creatinine up >30% on ACEi = consider dose reduction or switching', true),
('GGT', 'MCV', 'confirms', 'Alcohol Use Assessment', 'Both elevated together strongly suggests chronic alcohol use', 'GGT >100 + MCV >100 = chronic alcohol use very likely', true),
('ALT', 'Fasting Glucose', 'confirms', 'NAFLD Screening', 'Elevated ALT with elevated fasting glucose in overweight patient = NAFLD screening positive', 'ALT >40 + FBS >100 + BMI >25 = NAFLD very likely', true),
('Vitamin B12', 'MCV', 'confirms', 'B12 Deficiency with Macrocytosis', 'Low B12 with elevated MCV confirms B12 deficiency causing macrocytic anemia', 'B12 <200 + MCV >100 = B12 deficiency macrocytic anemia', true),
('Folate', 'MCV', 'confirms', 'Folate Deficiency Macrocytosis', 'Low folate with elevated MCV confirms folate deficiency', 'Folate <3 + MCV >100 = folate deficiency macrocytic anemia', true),
('Hemoglobin', 'Hematocrit', 'confirms', 'Anemia Confirmation', 'Both low confirms anemia; hematocrit roughly equals 3x hemoglobin', 'Hb <12 + Hct <36 = anemia confirmed', true),
('RBC Count', 'Hemoglobin', 'differential', 'Thalassemia Clue', 'High RBC count with low hemoglobin is classic thalassemia trait pattern', 'RBC >5.5 + Hb <12 + MCV <75 = thalassemia trait pattern', true),
('WBC Count', 'Platelet Count', 'differential', 'Dengue vs Bacterial Infection', 'Low WBC + low platelets = viral (dengue); high WBC + normal platelets = bacterial', 'WBC <4000 + Platelets <100K = dengue pattern; WBC >15000 + Plt normal = bacterial', true),
('Platelet Count', 'Hematocrit', 'monitoring', 'Dengue Severity', 'Falling platelets with rising hematocrit indicates plasma leakage in dengue (warning sign)', 'Plt <50K + Hct rising >20% = dengue hemorrhagic fever; hospitalize', true),
('Urine pH', 'Uric Acid', 'confirms', 'Uric Acid Stone Risk', 'Persistently low urine pH with elevated uric acid increases uric acid stone risk', 'Urine pH <5.5 + Uric Acid >8 = high risk for uric acid kidney stones', true),
('Urine Glucose', 'Fasting Glucose', 'confirms', 'Uncontrolled Diabetes', 'Glucose in urine with elevated blood glucose confirms uncontrolled diabetes', 'Urine Glucose positive + FBS >200 = uncontrolled diabetes with glycosuria', true),
('PSA', 'Free T3', 'rules_out', 'Thyroid vs Prostate', 'These are unrelated systems; abnormal thyroid does not explain elevated PSA', 'PSA elevated + abnormal thyroid = two separate pathologies; investigate independently', false),

-- Additional iron-thyroid-diabetes cross-links
('Ferritin', 'HbA1c', 'differential', 'Iron Overload Mimicking Diabetes', 'Very high ferritin (hemochromatosis) can cause diabetes; also iron deficiency falsely elevates HbA1c', 'Ferritin >1000 + HbA1c >6.5 = consider hemochromatosis-induced diabetes', true),
('TSH', 'Ferritin', 'confirms', 'Hypothyroid with Iron Status', 'Hypothyroidism can impair iron absorption; check iron studies if anemic with hypothyroidism', 'TSH >10 + Ferritin low + Hb low = hypothyroidism may be contributing to iron malabsorption', true),
('Vitamin D (25-OH)', 'HbA1c', 'prognostic', 'Vitamin D and Diabetes Risk', 'Low vitamin D associated with increased insulin resistance and diabetes risk', 'Vit D <20 + HbA1c borderline = vitamin D deficiency may be contributing to insulin resistance', true),
('AMH', 'FSH', 'confirms', 'Ovarian Reserve', 'Low AMH with elevated FSH confirms diminished ovarian reserve', 'AMH <1.0 + FSH >10 = diminished ovarian reserve; fertility counseling recommended', true),
('Testosterone', 'LH', 'monitoring', 'Testosterone Replacement', 'LH suppression with testosterone therapy confirms adequate replacement', 'Testosterone on therapy + LH suppressed = adequate replacement dose', false),

-- Infectious disease relationships
('HIV', 'WBC Count', 'monitoring', 'HIV Disease Monitoring', 'Declining WBC (especially lymphocytes) in HIV indicates disease progression', 'HIV positive + WBC dropping + Lymphocytes <500 = advanced HIV; start ART urgently', false),
('HBsAg', 'Anti-HCV', 'differential', 'Viral Hepatitis Typing', 'Both positive is rare but possible co-infection; single positive identifies hepatitis type', 'HBsAg positive + Anti-HCV positive = co-infection; needs specialist management', true),
('VDRL', 'HIV', 'confirms', 'STI Co-Infection', 'Positive VDRL with HIV positive indicates STI co-infection requiring comprehensive management', 'VDRL positive + HIV positive = syphilis-HIV co-infection; treat both aggressively', true),
('Procalcitonin', 'Platelet Count', 'prognostic', 'Sepsis Severity', 'High PCT with falling platelets indicates DIC developing in sepsis', 'PCT >10 + Platelets <100K = sepsis with DIC; ICU admission urgent', true),
('ESR', 'Lymphocytes', 'differential', 'TB Assessment', 'High ESR with lymphocytosis pattern suggests tuberculosis', 'ESR >50 + Lymphocytes >40% = consider tuberculosis especially in India', true);

-- ============================================================
-- TABLE 2: DISEASE SIGNATURES
-- ============================================================

CREATE TABLE IF NOT EXISTS disease_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_name TEXT NOT NULL,
  category TEXT NOT NULL,
  required_tests JSONB NOT NULL DEFAULT '[]',
  supporting_tests JSONB NOT NULL DEFAULT '[]',
  description TEXT NOT NULL,
  urgency_if_matched TEXT NOT NULL DEFAULT 'soon',
  confidence_threshold NUMERIC(3,2) DEFAULT 0.6,
  is_active BOOLEAN DEFAULT true
);

CREATE INDEX idx_disease_sig_category ON disease_signatures(category);

INSERT INTO disease_signatures (disease_name, category, required_tests, supporting_tests, description, urgency_if_matched, confidence_threshold) VALUES

-- Metabolic
('Type 2 Diabetes', 'metabolic',
 '[{"test_name":"Fasting Glucose","direction":"high","threshold_description":"FBS >126 mg/dL"},{"test_name":"HbA1c","direction":"high","threshold_description":"HbA1c >6.5%"}]'::jsonb,
 '[{"test_name":"Fasting Insulin","direction":"high","weight":0.3},{"test_name":"Triglycerides","direction":"high","weight":0.2},{"test_name":"HDL Cholesterol","direction":"low","weight":0.2}]'::jsonb,
 'Diabetes mellitus type 2 confirmed by elevated fasting glucose and HbA1c. Monitor kidney function, lipids, and eye health.', 'urgent', 0.7),

('Pre-Diabetes', 'metabolic',
 '[{"test_name":"Fasting Glucose","direction":"high","threshold_description":"FBS 100-125 mg/dL"},{"test_name":"HbA1c","direction":"high","threshold_description":"HbA1c 5.7-6.4%"}]'::jsonb,
 '[{"test_name":"Fasting Insulin","direction":"high","weight":0.3},{"test_name":"Triglycerides","direction":"high","weight":0.2}]'::jsonb,
 'Pre-diabetic state detected. Lifestyle intervention (diet, exercise, weight management) can prevent progression to diabetes.', 'soon', 0.6),

('Metabolic Syndrome', 'metabolic',
 '[{"test_name":"Triglycerides","direction":"high","threshold_description":"TG >150 mg/dL"},{"test_name":"Fasting Glucose","direction":"high","threshold_description":"FBS >100 mg/dL"}]'::jsonb,
 '[{"test_name":"HDL Cholesterol","direction":"low","weight":0.4},{"test_name":"Total Cholesterol","direction":"high","weight":0.2},{"test_name":"LDL Cholesterol","direction":"high","weight":0.2}]'::jsonb,
 'Metabolic syndrome pattern detected. Cluster of risk factors increasing cardiovascular disease and diabetes risk significantly.', 'soon', 0.6),

('Insulin Resistance', 'metabolic',
 '[{"test_name":"Fasting Insulin","direction":"high","threshold_description":"Fasting Insulin >15 µIU/mL"}]'::jsonb,
 '[{"test_name":"Fasting Glucose","direction":"high","weight":0.3},{"test_name":"HbA1c","direction":"high","weight":0.3},{"test_name":"Triglycerides","direction":"high","weight":0.2},{"test_name":"HDL Cholesterol","direction":"low","weight":0.2}]'::jsonb,
 'Insulin resistance pattern detected. Body requires more insulin to control blood sugar. Early intervention with lifestyle changes is highly effective.', 'soon', 0.5),

('Dyslipidemia', 'metabolic',
 '[{"test_name":"LDL Cholesterol","direction":"high","threshold_description":"LDL >160 mg/dL"}]'::jsonb,
 '[{"test_name":"Total Cholesterol","direction":"high","weight":0.3},{"test_name":"Triglycerides","direction":"high","weight":0.3},{"test_name":"HDL Cholesterol","direction":"low","weight":0.3},{"test_name":"VLDL Cholesterol","direction":"high","weight":0.2}]'::jsonb,
 'Significant dyslipidemia detected increasing cardiovascular risk. Consider statin therapy if lifestyle modifications insufficient.', 'soon', 0.6),

('Diabetic Ketoacidosis', 'metabolic',
 '[{"test_name":"Fasting Glucose","direction":"high","threshold_description":"Glucose >300 mg/dL"}]'::jsonb,
 '[{"test_name":"HbA1c","direction":"high","weight":0.3},{"test_name":"Potassium","direction":"abnormal","weight":0.2}]'::jsonb,
 'Dangerously elevated glucose suggesting diabetic ketoacidosis risk. Immediate medical evaluation required.', 'emergency', 0.7),

-- Endocrine
('Hypothyroidism', 'endocrine',
 '[{"test_name":"TSH","direction":"high","threshold_description":"TSH >10 mIU/L"}]'::jsonb,
 '[{"test_name":"Free T4","direction":"low","weight":0.4},{"test_name":"Free T3","direction":"low","weight":0.2},{"test_name":"Total Cholesterol","direction":"high","weight":0.2}]'::jsonb,
 'Overt hypothyroidism detected. Thyroid hormone replacement (Levothyroxine) is standard treatment. Monitor TSH every 6-8 weeks until stable.', 'urgent', 0.7),

('Subclinical Hypothyroidism', 'endocrine',
 '[{"test_name":"TSH","direction":"high","threshold_description":"TSH 5-10 mIU/L"}]'::jsonb,
 '[{"test_name":"Free T4","direction":"normal","weight":0.3},{"test_name":"Anti-TPO Antibodies","direction":"high","weight":0.3}]'::jsonb,
 'Subclinical hypothyroidism detected. TSH mildly elevated with normal T4. May need treatment if symptomatic or anti-TPO positive.', 'soon', 0.6),

('Hyperthyroidism', 'endocrine',
 '[{"test_name":"TSH","direction":"low","threshold_description":"TSH <0.1 mIU/L"}]'::jsonb,
 '[{"test_name":"Free T3","direction":"high","weight":0.4},{"test_name":"Free T4","direction":"high","weight":0.4}]'::jsonb,
 'Hyperthyroidism detected. Overactive thyroid producing excess hormones. Needs specialist evaluation for Graves disease vs toxic nodule.', 'urgent', 0.7),

('PCOS (Polycystic Ovary Syndrome)', 'endocrine',
 '[{"test_name":"Testosterone","direction":"high","threshold_description":"Testosterone elevated for female range"}]'::jsonb,
 '[{"test_name":"LH","direction":"high","weight":0.3},{"test_name":"FSH","direction":"low","weight":0.2},{"test_name":"AMH","direction":"high","weight":0.3},{"test_name":"Fasting Insulin","direction":"high","weight":0.3},{"test_name":"DHEA-S","direction":"high","weight":0.2}]'::jsonb,
 'PCOS pattern detected (hyperandrogenism + hormonal imbalance). Common cause of irregular periods, acne, and fertility issues. Manageable with lifestyle changes and medication.', 'soon', 0.6),

('Vitamin D Deficiency', 'endocrine',
 '[{"test_name":"Vitamin D (25-OH)","direction":"low","threshold_description":"Vitamin D <20 ng/mL"}]'::jsonb,
 '[{"test_name":"Calcium","direction":"low","weight":0.3},{"test_name":"Alkaline Phosphatase","direction":"high","weight":0.2},{"test_name":"PTH","direction":"high","weight":0.3}]'::jsonb,
 'Vitamin D deficiency detected. Extremely common in India despite sunshine. Linked to fatigue, bone pain, frequent infections, and mood changes.', 'routine', 0.7),

('Vitamin D Insufficiency', 'endocrine',
 '[{"test_name":"Vitamin D (25-OH)","direction":"low","threshold_description":"Vitamin D 20-29 ng/mL"}]'::jsonb,
 '[{"test_name":"Calcium","direction":"normal","weight":0.2}]'::jsonb,
 'Vitamin D insufficiency detected. Suboptimal levels that should be corrected with supplementation (60,000 IU weekly).', 'routine', 0.6),

-- Hematologic
('Iron Deficiency Anemia', 'hematologic',
 '[{"test_name":"Hemoglobin","direction":"low","threshold_description":"Hb <12 g/dL (F) or <13 g/dL (M)"},{"test_name":"Ferritin","direction":"low","threshold_description":"Ferritin <30 ng/mL"}]'::jsonb,
 '[{"test_name":"Serum Iron","direction":"low","weight":0.3},{"test_name":"TIBC","direction":"high","weight":0.3},{"test_name":"MCV","direction":"low","weight":0.3},{"test_name":"MCH","direction":"low","weight":0.2},{"test_name":"RDW","direction":"high","weight":0.2}]'::jsonb,
 'Iron deficiency anemia confirmed. Most common cause of anemia in India. Investigate cause (dietary, menstrual, GI blood loss). Iron supplementation needed.', 'urgent', 0.7),

('B12 Deficiency', 'hematologic',
 '[{"test_name":"Vitamin B12","direction":"low","threshold_description":"B12 <200 pg/mL"}]'::jsonb,
 '[{"test_name":"MCV","direction":"high","weight":0.3},{"test_name":"Hemoglobin","direction":"low","weight":0.2},{"test_name":"Homocysteine","direction":"high","weight":0.3}]'::jsonb,
 'Vitamin B12 deficiency detected. Common in vegetarians and patients on Metformin/PPIs. Can cause anemia, neuropathy, and cognitive issues. Supplementation needed.', 'urgent', 0.7),

('Thalassemia Trait', 'hematologic',
 '[{"test_name":"MCV","direction":"low","threshold_description":"MCV <75 fL"},{"test_name":"RBC Count","direction":"high","threshold_description":"RBC >5.5 million"}]'::jsonb,
 '[{"test_name":"Hemoglobin","direction":"low","weight":0.3},{"test_name":"MCH","direction":"low","weight":0.3},{"test_name":"RDW","direction":"normal","weight":0.2}]'::jsonb,
 'Thalassemia trait pattern (high RBC + low MCV + normal RDW). Common in India. Genetic counseling recommended before marriage/pregnancy. No treatment needed for trait.', 'routine', 0.6),

('Thrombocytopenia', 'hematologic',
 '[{"test_name":"Platelet Count","direction":"low","threshold_description":"Platelets <100,000/µL"}]'::jsonb,
 '[{"test_name":"WBC Count","direction":"low","weight":0.2},{"test_name":"Hemoglobin","direction":"low","weight":0.2}]'::jsonb,
 'Low platelet count detected. May indicate viral infection (dengue), immune thrombocytopenia, drug effect, or bone marrow issue. Needs evaluation.', 'urgent', 0.7),

('Folate Deficiency', 'hematologic',
 '[{"test_name":"Folic Acid","direction":"low","threshold_description":"Folic Acid <3 ng/mL"}]'::jsonb,
 '[{"test_name":"MCV","direction":"high","weight":0.3},{"test_name":"Hemoglobin","direction":"low","weight":0.2},{"test_name":"Homocysteine","direction":"high","weight":0.3}]'::jsonb,
 'Folate deficiency detected. Important for DNA synthesis and red blood cell formation. Critical to correct before/during pregnancy (neural tube defect prevention).', 'soon', 0.6),

-- Hepatic
('Non-Alcoholic Fatty Liver Disease (NAFLD)', 'hepatic',
 '[{"test_name":"GGT","direction":"high","threshold_description":"GGT elevated"},{"test_name":"SGPT (ALT)","direction":"high","threshold_description":"ALT elevated"}]'::jsonb,
 '[{"test_name":"SGOT (AST)","direction":"high","weight":0.3},{"test_name":"Triglycerides","direction":"high","weight":0.3},{"test_name":"Fasting Glucose","direction":"high","weight":0.2},{"test_name":"Total Bilirubin","direction":"normal","weight":0.2}]'::jsonb,
 'Fatty liver disease pattern detected. Very common in India. Reversible with diet, exercise, and weight loss. May progress to fibrosis/cirrhosis if untreated.', 'soon', 0.6),

('Hepatitis (Acute)', 'hepatic',
 '[{"test_name":"SGPT (ALT)","direction":"high","threshold_description":"ALT >5x upper normal (>200 U/L)"}]'::jsonb,
 '[{"test_name":"SGOT (AST)","direction":"high","weight":0.4},{"test_name":"Total Bilirubin","direction":"high","weight":0.3},{"test_name":"Alkaline Phosphatase","direction":"high","weight":0.2}]'::jsonb,
 'Significantly elevated liver enzymes suggesting acute hepatitis. Needs urgent evaluation for viral hepatitis (A, B, C, E), drug-induced, or autoimmune causes.', 'urgent', 0.7),

('Cholestatic Liver Disease', 'hepatic',
 '[{"test_name":"Alkaline Phosphatase","direction":"high","threshold_description":"ALP >2x upper normal"},{"test_name":"GGT","direction":"high","threshold_description":"GGT elevated"}]'::jsonb,
 '[{"test_name":"Total Bilirubin","direction":"high","weight":0.3},{"test_name":"Direct Bilirubin","direction":"high","weight":0.3}]'::jsonb,
 'Cholestatic pattern detected (elevated ALP + GGT). Suggests bile duct obstruction or intrahepatic cholestasis. Ultrasound abdomen recommended.', 'urgent', 0.7),

-- Renal
('Chronic Kidney Disease (Early)', 'renal',
 '[{"test_name":"Creatinine","direction":"high","threshold_description":"Creatinine >1.3 mg/dL"}]'::jsonb,
 '[{"test_name":"BUN","direction":"high","weight":0.3},{"test_name":"Uric Acid","direction":"high","weight":0.2},{"test_name":"Potassium","direction":"high","weight":0.2},{"test_name":"Calcium","direction":"low","weight":0.2}]'::jsonb,
 'Elevated creatinine suggesting early chronic kidney disease. Monitor regularly. Control blood pressure and blood sugar to prevent progression.', 'urgent', 0.7),

('Nephrotic Syndrome Pattern', 'renal',
 '[{"test_name":"Urine Protein","direction":"high","threshold_description":"Significant proteinuria"}]'::jsonb,
 '[{"test_name":"Albumin","direction":"low","weight":0.4},{"test_name":"Total Cholesterol","direction":"high","weight":0.3},{"test_name":"Triglycerides","direction":"high","weight":0.2}]'::jsonb,
 'Nephrotic syndrome pattern: proteinuria + low albumin + high cholesterol. Needs nephrology evaluation. Multiple causes including diabetes and glomerulonephritis.', 'urgent', 0.7),

-- Cardiac
('High Cardiovascular Risk Profile', 'cardiac',
 '[{"test_name":"LDL Cholesterol","direction":"high","threshold_description":"LDL >130 mg/dL"}]'::jsonb,
 '[{"test_name":"HDL Cholesterol","direction":"low","weight":0.3},{"test_name":"Triglycerides","direction":"high","weight":0.3},{"test_name":"hsCRP","direction":"high","weight":0.3},{"test_name":"Lp(a)","direction":"high","weight":0.3},{"test_name":"Fasting Glucose","direction":"high","weight":0.2}]'::jsonb,
 'Multiple cardiovascular risk factors detected. Combined risk is multiplicative. Aggressive lifestyle modification and likely statin therapy needed.', 'urgent', 0.7),

-- Nutritional
('Iron Overload / Hemochromatosis', 'nutritional',
 '[{"test_name":"Ferritin","direction":"high","threshold_description":"Ferritin >500 ng/mL"}]'::jsonb,
 '[{"test_name":"Serum Iron","direction":"high","weight":0.3},{"test_name":"Transferrin Saturation","direction":"high","weight":0.4},{"test_name":"SGPT (ALT)","direction":"high","weight":0.2}]'::jsonb,
 'Significantly elevated ferritin suggesting possible iron overload or hemochromatosis. Can also indicate inflammation. Transferrin saturation helps differentiate.', 'urgent', 0.6),

-- Infectious
('Dengue Pattern', 'infectious',
 '[{"test_name":"Platelet Count","direction":"low","threshold_description":"Platelets <100K"}]'::jsonb,
 '[{"test_name":"WBC Count","direction":"low","weight":0.4},{"test_name":"Hematocrit","direction":"high","weight":0.3},{"test_name":"SGOT (AST)","direction":"high","weight":0.2}]'::jsonb,
 'Dengue fever pattern detected: low platelets + low WBC. Monitor closely for warning signs. Maintain hydration. Hospitalize if platelets <50K.', 'emergency', 0.6),

('Acute Bacterial Infection', 'infectious',
 '[{"test_name":"WBC Count","direction":"high","threshold_description":"WBC >15,000/µL"}]'::jsonb,
 '[{"test_name":"Neutrophils","direction":"high","weight":0.4},{"test_name":"ESR","direction":"high","weight":0.3},{"test_name":"CRP","direction":"high","weight":0.3}]'::jsonb,
 'Pattern consistent with acute bacterial infection: elevated WBC with neutrophilia and inflammatory markers. Appropriate antibiotic therapy needed.', 'urgent', 0.6),

-- Autoimmune
('Hashimoto Thyroiditis', 'autoimmune',
 '[{"test_name":"Anti-TPO Antibodies","direction":"high","threshold_description":"Anti-TPO positive/elevated"},{"test_name":"TSH","direction":"high","threshold_description":"TSH elevated"}]'::jsonb,
 '[{"test_name":"Free T4","direction":"low","weight":0.3},{"test_name":"Anti-Thyroglobulin Antibodies","direction":"high","weight":0.3}]'::jsonb,
 'Hashimoto thyroiditis (autoimmune hypothyroidism) detected. Most common cause of hypothyroidism. Requires lifelong thyroid hormone replacement.', 'urgent', 0.7),

('Rheumatoid Arthritis Pattern', 'autoimmune',
 '[{"test_name":"Rheumatoid Factor (RF)","direction":"high","threshold_description":"RF positive"}]'::jsonb,
 '[{"test_name":"CRP","direction":"high","weight":0.3},{"test_name":"ESR","direction":"high","weight":0.3},{"test_name":"Anti-CCP Antibodies","direction":"high","weight":0.4}]'::jsonb,
 'Rheumatoid arthritis pattern detected. Anti-CCP is more specific than RF. Early treatment with DMARDs prevents joint damage. Rheumatology referral recommended.', 'soon', 0.6),

('Systemic Lupus Pattern', 'autoimmune',
 '[{"test_name":"ANA","direction":"high","threshold_description":"ANA positive"}]'::jsonb,
 '[{"test_name":"dsDNA Antibodies","direction":"high","weight":0.4},{"test_name":"Complement C3","direction":"low","weight":0.3},{"test_name":"Complement C4","direction":"low","weight":0.3},{"test_name":"ESR","direction":"high","weight":0.2}]'::jsonb,
 'Systemic lupus erythematosus pattern. ANA is sensitive but not specific; dsDNA antibodies and low complement increase specificity. Rheumatology evaluation needed.', 'urgent', 0.6),

-- Additional metabolic/nutritional
('Hyperuricemia / Gout Risk', 'metabolic',
 '[{"test_name":"Uric Acid","direction":"high","threshold_description":"Uric Acid >7 mg/dL (M) or >6 mg/dL (F)"}]'::jsonb,
 '[{"test_name":"Creatinine","direction":"high","weight":0.3},{"test_name":"Triglycerides","direction":"high","weight":0.2},{"test_name":"Fasting Glucose","direction":"high","weight":0.2}]'::jsonb,
 'Elevated uric acid increasing gout and kidney stone risk. Often associated with metabolic syndrome. Dietary modification (reduce purines, alcohol) recommended.', 'routine', 0.6),

('Hypocalcemia', 'nutritional',
 '[{"test_name":"Calcium","direction":"low","threshold_description":"Calcium <8.5 mg/dL"}]'::jsonb,
 '[{"test_name":"Vitamin D (25-OH)","direction":"low","weight":0.4},{"test_name":"PTH","direction":"high","weight":0.3},{"test_name":"Albumin","direction":"low","weight":0.3},{"test_name":"Magnesium","direction":"low","weight":0.2}]'::jsonb,
 'Low calcium detected. May cause muscle cramps, tingling, and bone weakness. Check vitamin D, PTH, and albumin to determine cause.', 'soon', 0.6),

('Hyponatremia', 'metabolic',
 '[{"test_name":"Sodium","direction":"low","threshold_description":"Sodium <135 mEq/L"}]'::jsonb,
 '[{"test_name":"Potassium","direction":"abnormal","weight":0.2},{"test_name":"Creatinine","direction":"high","weight":0.2}]'::jsonb,
 'Low sodium detected. Can cause confusion, nausea, and seizures if severe. May be drug-induced (diuretics, SSRIs) or due to excess water intake.', 'urgent', 0.7),

('Hyperkalemia', 'metabolic',
 '[{"test_name":"Potassium","direction":"high","threshold_description":"Potassium >5.5 mEq/L"}]'::jsonb,
 '[{"test_name":"Creatinine","direction":"high","weight":0.3},{"test_name":"BUN","direction":"high","weight":0.2}]'::jsonb,
 'Elevated potassium detected. Can cause dangerous cardiac arrhythmias. May be related to kidney disease, ACE inhibitors, or potassium supplements. Repeat and ECG recommended.', 'emergency', 0.7),

('Severe Anemia', 'hematologic',
 '[{"test_name":"Hemoglobin","direction":"low","threshold_description":"Hb <7 g/dL"}]'::jsonb,
 '[{"test_name":"Hematocrit","direction":"low","weight":0.3},{"test_name":"RBC Count","direction":"low","weight":0.3}]'::jsonb,
 'Severe anemia detected. May require blood transfusion. Urgent evaluation for cause (bleeding, hemolysis, bone marrow failure) needed.', 'emergency', 0.8),

('Polycythemia', 'hematologic',
 '[{"test_name":"Hemoglobin","direction":"high","threshold_description":"Hb >17 g/dL (M) or >15 g/dL (F)"}]'::jsonb,
 '[{"test_name":"Hematocrit","direction":"high","weight":0.4},{"test_name":"RBC Count","direction":"high","weight":0.3},{"test_name":"WBC Count","direction":"high","weight":0.2},{"test_name":"Platelet Count","direction":"high","weight":0.2}]'::jsonb,
 'Elevated hemoglobin/hematocrit suggesting polycythemia. May be primary (polycythemia vera) or secondary (smoking, chronic hypoxia, dehydration). Hematology referral needed.', 'urgent', 0.6),

('UTI Pattern', 'infectious',
 '[{"test_name":"Urine Pus Cells","direction":"high","threshold_description":"Pus cells >5/hpf"}]'::jsonb,
 '[{"test_name":"Urine Nitrite","direction":"high","weight":0.4},{"test_name":"Urine Leukocyte Esterase","direction":"high","weight":0.3},{"test_name":"Urine Bacteria","direction":"high","weight":0.3}]'::jsonb,
 'Urinary tract infection pattern detected. Common in women. Urine culture recommended for antibiotic sensitivity. Adequate hydration important.', 'soon', 0.6);

-- ============================================================
-- TABLE 3: CAUSAL CHAINS
-- ============================================================

CREATE TABLE IF NOT EXISTS causal_chains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_name TEXT NOT NULL,
  category TEXT NOT NULL,
  trigger_test TEXT NOT NULL,
  trigger_direction TEXT NOT NULL,
  steps JSONB NOT NULL DEFAULT '[]',
  clinical_significance TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true
);

CREATE INDEX idx_causal_chain_trigger ON causal_chains(trigger_test);
CREATE INDEX idx_causal_chain_category ON causal_chains(category);

INSERT INTO causal_chains (chain_name, category, trigger_test, trigger_direction, steps, clinical_significance) VALUES

-- Metabolic Cascades
('Insulin Resistance → Diabetes Cascade', 'metabolic_cascade', 'Fasting Insulin', 'high',
 '[{"step_number":1,"test_name":"Fasting Insulin","expected_direction":"high","description":"Pancreas compensates by producing excess insulin"},{"step_number":2,"test_name":"Triglycerides","expected_direction":"high","description":"Insulin resistance drives hepatic triglyceride production"},{"step_number":3,"test_name":"HDL Cholesterol","expected_direction":"low","description":"TG-HDL inverse relationship in insulin resistance"},{"step_number":4,"test_name":"Fasting Glucose","expected_direction":"high","description":"Pancreas can no longer compensate - glucose rises"},{"step_number":5,"test_name":"HbA1c","expected_direction":"high","description":"Chronic hyperglycemia reflected in HbA1c"}]'::jsonb,
 'Classic metabolic cascade: insulin resistance → dyslipidemia → pre-diabetes → diabetes. Lifestyle intervention at any stage can slow/reverse progression.'),

('Diabetes → Kidney Damage Cascade', 'organ_damage', 'HbA1c', 'high',
 '[{"step_number":1,"test_name":"HbA1c","expected_direction":"high","description":"Chronic hyperglycemia damages renal microvasculature"},{"step_number":2,"test_name":"Urine Microalbumin","expected_direction":"high","description":"Early kidney damage leaks small amounts of albumin"},{"step_number":3,"test_name":"Urine Protein","expected_direction":"high","description":"Progressive damage causes frank proteinuria"},{"step_number":4,"test_name":"Creatinine","expected_direction":"high","description":"Renal filtration declining"},{"step_number":5,"test_name":"BUN","expected_direction":"high","description":"Kidney function deteriorating"}]'::jsonb,
 'Diabetic nephropathy progression. Tight glucose and BP control can significantly slow progression. ACE inhibitors/ARBs are renoprotective.'),

('Metabolic Syndrome → Fatty Liver Cascade', 'metabolic_cascade', 'Triglycerides', 'high',
 '[{"step_number":1,"test_name":"Triglycerides","expected_direction":"high","description":"Excess triglycerides drive hepatic fat accumulation"},{"step_number":2,"test_name":"SGPT (ALT)","expected_direction":"high","description":"Liver inflammation from fat accumulation (NAFLD)"},{"step_number":3,"test_name":"GGT","expected_direction":"high","description":"Hepatocyte damage and bile duct stress"},{"step_number":4,"test_name":"SGOT (AST)","expected_direction":"high","description":"Progressive liver damage (NASH)"}]'::jsonb,
 'Fatty liver cascade from metabolic syndrome. NAFLD is the hepatic manifestation of metabolic syndrome. Weight loss of 7-10% can reverse early fatty liver.'),

-- Thyroid Cascades
('Hypothyroidism → Metabolic Effects', 'hormonal_cascade', 'TSH', 'high',
 '[{"step_number":1,"test_name":"TSH","expected_direction":"high","description":"Thyroid underproduction detected by pituitary"},{"step_number":2,"test_name":"Free T4","expected_direction":"low","description":"Reduced thyroid hormone output"},{"step_number":3,"test_name":"Total Cholesterol","expected_direction":"high","description":"Thyroid hormone needed for cholesterol metabolism"},{"step_number":4,"test_name":"LDL Cholesterol","expected_direction":"high","description":"Reduced LDL receptor expression"},{"step_number":5,"test_name":"Triglycerides","expected_direction":"high","description":"Impaired lipid clearance"}]'::jsonb,
 'Hypothyroidism causes dyslipidemia. Cholesterol often normalizes with thyroid hormone replacement without needing statins.'),

('Hypothyroidism → Anemia Connection', 'hormonal_cascade', 'TSH', 'high',
 '[{"step_number":1,"test_name":"TSH","expected_direction":"high","description":"Hypothyroidism reduces erythropoietin production"},{"step_number":2,"test_name":"Hemoglobin","expected_direction":"low","description":"Reduced red blood cell production"},{"step_number":3,"test_name":"Ferritin","expected_direction":"low","description":"Impaired iron absorption in hypothyroidism"},{"step_number":4,"test_name":"Vitamin B12","expected_direction":"low","description":"Associated autoimmune B12 deficiency (pernicious anemia)"}]'::jsonb,
 'Hypothyroidism can cause or worsen anemia through multiple mechanisms. Treating thyroid may improve anemia.'),

-- Iron Cascades
('Iron Deficiency Progression', 'nutritional_cascade', 'Ferritin', 'low',
 '[{"step_number":1,"test_name":"Ferritin","expected_direction":"low","description":"Iron stores depleted first (latent deficiency)"},{"step_number":2,"test_name":"Serum Iron","expected_direction":"low","description":"Circulating iron drops"},{"step_number":3,"test_name":"TIBC","expected_direction":"high","description":"Body upregulates iron transport capacity"},{"step_number":4,"test_name":"MCV","expected_direction":"low","description":"Red cells become small (microcytic)"},{"step_number":5,"test_name":"Hemoglobin","expected_direction":"low","description":"Frank anemia develops"},{"step_number":6,"test_name":"RDW","expected_direction":"high","description":"Mixed old and new small red cells increase variation"}]'::jsonb,
 'Iron depletion follows a predictable sequence: stores → transport → cell size → anemia. Early detection (low ferritin with normal Hb) allows prevention.'),

-- B12 Cascade
('B12 Deficiency Cascade', 'nutritional_cascade', 'Vitamin B12', 'low',
 '[{"step_number":1,"test_name":"Vitamin B12","expected_direction":"low","description":"B12 stores depleted (dietary or absorption issue)"},{"step_number":2,"test_name":"Homocysteine","expected_direction":"high","description":"B12-dependent methylation impaired"},{"step_number":3,"test_name":"MCV","expected_direction":"high","description":"Red cells become large (megaloblastic)"},{"step_number":4,"test_name":"Hemoglobin","expected_direction":"low","description":"Megaloblastic anemia develops"}]'::jsonb,
 'B12 deficiency causes megaloblastic anemia and neuropathy. Very common in Indian vegetarians. Elevated homocysteine is cardiovascular risk factor.'),

-- Drug-Induced Cascades
('Metformin → B12 Depletion', 'drug_induced', 'Vitamin B12', 'low',
 '[{"step_number":1,"test_name":"Vitamin B12","expected_direction":"low","description":"Metformin impairs B12 absorption in ileum"},{"step_number":2,"test_name":"Homocysteine","expected_direction":"high","description":"B12-dependent pathway impaired"},{"step_number":3,"test_name":"MCV","expected_direction":"high","description":"Red cells enlarge as B12 falls"}]'::jsonb,
 'Metformin depletes B12 in 10-30% of long-term users. Annual B12 monitoring recommended. Supplementation reverses the deficiency.'),

('Statin → Muscle/Liver Effects', 'drug_induced', 'SGPT (ALT)', 'high',
 '[{"step_number":1,"test_name":"SGPT (ALT)","expected_direction":"high","description":"Statins can cause mild hepatocyte stress"},{"step_number":2,"test_name":"SGOT (AST)","expected_direction":"high","description":"Additional liver enzyme elevation"},{"step_number":3,"test_name":"CPK (CK)","expected_direction":"high","description":"Muscle breakdown (statin myopathy)"}]'::jsonb,
 'Statins can cause liver enzyme elevation and muscle damage. Mild ALT elevation (<3x normal) often acceptable. CK elevation needs attention.'),

('PPI → Nutrient Depletion', 'drug_induced', 'Vitamin B12', 'low',
 '[{"step_number":1,"test_name":"Vitamin B12","expected_direction":"low","description":"PPIs reduce gastric acid needed for B12 absorption"},{"step_number":2,"test_name":"Magnesium","expected_direction":"low","description":"Long-term PPIs cause hypomagnesemia"},{"step_number":3,"test_name":"Calcium","expected_direction":"low","description":"PPIs reduce calcium absorption"},{"step_number":4,"test_name":"Serum Iron","expected_direction":"low","description":"Reduced acid impairs non-heme iron absorption"}]'::jsonb,
 'Long-term PPI use depletes multiple nutrients. Consider B12, Magnesium, and Calcium monitoring in patients on PPIs >1 year.'),

('Diuretic → Electrolyte Cascade', 'drug_induced', 'Potassium', 'low',
 '[{"step_number":1,"test_name":"Potassium","expected_direction":"low","description":"Thiazide/loop diuretics increase potassium excretion"},{"step_number":2,"test_name":"Sodium","expected_direction":"low","description":"Diuretics also cause sodium loss"},{"step_number":3,"test_name":"Uric Acid","expected_direction":"high","description":"Diuretics reduce uric acid excretion"},{"step_number":4,"test_name":"Fasting Glucose","expected_direction":"high","description":"Hypokalemia impairs insulin secretion"}]'::jsonb,
 'Diuretics cause electrolyte and metabolic disturbances. Regular monitoring of potassium, sodium, and glucose recommended.'),

('Steroid → Metabolic Effects', 'drug_induced', 'Fasting Glucose', 'high',
 '[{"step_number":1,"test_name":"Fasting Glucose","expected_direction":"high","description":"Steroids increase gluconeogenesis and insulin resistance"},{"step_number":2,"test_name":"HbA1c","expected_direction":"high","description":"Chronic steroid use causes steroid diabetes"},{"step_number":3,"test_name":"WBC Count","expected_direction":"high","description":"Steroids cause demargination neutrophilia"},{"step_number":4,"test_name":"Lymphocytes","expected_direction":"low","description":"Steroid-induced lymphopenia"},{"step_number":5,"test_name":"Calcium","expected_direction":"low","description":"Steroids impair calcium absorption"}]'::jsonb,
 'Corticosteroids cause widespread metabolic effects. Blood glucose should be monitored, especially in diabetics. Bone density at risk with chronic use.'),

-- Kidney Cascades
('CKD → Secondary Effects', 'organ_damage', 'Creatinine', 'high',
 '[{"step_number":1,"test_name":"Creatinine","expected_direction":"high","description":"Declining renal filtration"},{"step_number":2,"test_name":"BUN","expected_direction":"high","description":"Urea accumulation"},{"step_number":3,"test_name":"Potassium","expected_direction":"high","description":"Reduced potassium excretion"},{"step_number":4,"test_name":"Calcium","expected_direction":"low","description":"Reduced vitamin D activation"},{"step_number":5,"test_name":"Phosphorus","expected_direction":"high","description":"Reduced phosphorus excretion"},{"step_number":6,"test_name":"Hemoglobin","expected_direction":"low","description":"Reduced erythropoietin production"}]'::jsonb,
 'CKD causes cascade of metabolic derangements. Electrolyte management, anemia treatment, and bone mineral disease prevention are key.'),

-- PCOS Cascade
('PCOS Metabolic Cascade', 'hormonal_cascade', 'Testosterone', 'high',
 '[{"step_number":1,"test_name":"Testosterone","expected_direction":"high","description":"Excess androgen production from ovaries/adrenals"},{"step_number":2,"test_name":"LH","expected_direction":"high","description":"LH:FSH ratio elevated (typically >2:1)"},{"step_number":3,"test_name":"Fasting Insulin","expected_direction":"high","description":"Insulin resistance drives androgen excess"},{"step_number":4,"test_name":"Triglycerides","expected_direction":"high","description":"Metabolic syndrome component"},{"step_number":5,"test_name":"HbA1c","expected_direction":"high","description":"Insulin resistance progressing toward diabetes"}]'::jsonb,
 'PCOS is a metabolic-hormonal disorder. Insulin resistance is often the root cause. Weight loss and Metformin can improve hormonal profile.'),

-- Inflammatory Cascade
('Chronic Inflammation Cascade', 'inflammatory_cascade', 'CRP', 'high',
 '[{"step_number":1,"test_name":"CRP","expected_direction":"high","description":"Acute phase protein elevated indicating systemic inflammation"},{"step_number":2,"test_name":"ESR","expected_direction":"high","description":"Non-specific inflammation marker elevated"},{"step_number":3,"test_name":"Ferritin","expected_direction":"high","description":"Ferritin rises as acute phase reactant (not true iron overload)"},{"step_number":4,"test_name":"Albumin","expected_direction":"low","description":"Negative acute phase protein decreases"}]'::jsonb,
 'Chronic inflammation pattern. Elevated ferritin in this context is inflammatory, not iron overload. Identify and treat underlying cause.'),

-- Liver Progression
('Alcoholic/Non-Alcoholic Liver Progression', 'organ_damage', 'GGT', 'high',
 '[{"step_number":1,"test_name":"GGT","expected_direction":"high","description":"Early marker of hepatic stress/alcohol use"},{"step_number":2,"test_name":"SGPT (ALT)","expected_direction":"high","description":"Hepatocyte inflammation"},{"step_number":3,"test_name":"SGOT (AST)","expected_direction":"high","description":"When AST:ALT >2, suggests alcoholic hepatitis or advanced fibrosis"},{"step_number":4,"test_name":"Alkaline Phosphatase","expected_direction":"high","description":"Bile duct involvement indicates advancing disease"},{"step_number":5,"test_name":"Albumin","expected_direction":"low","description":"Synthetic liver function declining"},{"step_number":6,"test_name":"Total Bilirubin","expected_direction":"high","description":"Liver unable to conjugate bilirubin - jaundice"}]'::jsonb,
 'Liver disease progression from inflammation to fibrosis to synthetic failure. Early stages are reversible with lifestyle changes.');

-- ============================================================
-- TABLE 4: DRUG-LAB INTERACTIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS drug_lab_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drug_salt TEXT NOT NULL,
  affected_test TEXT NOT NULL,
  effect_direction TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'mild',
  description TEXT NOT NULL,
  clinical_action TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true
);

CREATE INDEX idx_drug_lab_salt ON drug_lab_interactions(drug_salt);
CREATE INDEX idx_drug_lab_test ON drug_lab_interactions(affected_test);

INSERT INTO drug_lab_interactions (drug_salt, affected_test, effect_direction, severity, description, clinical_action) VALUES
-- Metformin
('Metformin', 'Vitamin B12', 'decrease', 'moderate', 'Metformin impairs B12 absorption in the ileum in 10-30% of long-term users', 'Check B12 annually. Supplement with 1000mcg methylcobalamin if low.'),
('Metformin', 'Folic Acid', 'decrease', 'mild', 'Metformin may reduce folate absorption', 'Consider folate supplementation, especially if planning pregnancy.'),
('Metformin', 'Lactic Acid', 'increase', 'severe', 'Rare but potentially fatal lactic acidosis, especially in renal impairment', 'Stop Metformin if creatinine >1.5 (M) or >1.4 (F). Avoid before contrast dye.'),

-- Statins
('Atorvastatin', 'SGPT (ALT)', 'increase', 'moderate', 'Statins can cause hepatocyte stress with enzyme leakage', 'Mild elevation (<3x ULN) usually acceptable. Monitor. Stop if >3x with symptoms.'),
('Atorvastatin', 'SGOT (AST)', 'increase', 'moderate', 'AST elevation often accompanies ALT elevation with statins', 'Monitor liver enzymes at baseline and as clinically indicated.'),
('Atorvastatin', 'CPK (CK)', 'increase', 'severe', 'Statin-induced myopathy can range from myalgia to rhabdomyolysis', 'Check CK if muscle pain/weakness. Stop statin if CK >10x ULN.'),
('Atorvastatin', 'HbA1c', 'increase', 'mild', 'Statins can slightly increase blood glucose and HbA1c', 'Monitor glucose in diabetics. Cardiovascular benefit outweighs small glucose rise.'),
('Rosuvastatin', 'SGPT (ALT)', 'increase', 'moderate', 'Similar hepatic effects as atorvastatin', 'Monitor liver enzymes. Stop if persistent significant elevation.'),
('Rosuvastatin', 'CPK (CK)', 'increase', 'severe', 'Myopathy risk, higher at higher doses (especially 40mg)', 'Start at lower dose. Monitor for muscle symptoms.'),
('Rosuvastatin', 'Urine Protein', 'increase', 'mild', 'Rosuvastatin can cause mild proteinuria at high doses (40mg)', 'Check urine protein periodically at high doses. Usually benign.'),

-- ACE Inhibitors
('Ramipril', 'Potassium', 'increase', 'moderate', 'ACE inhibitors reduce aldosterone causing potassium retention', 'Monitor potassium, especially with renal impairment or potassium supplements.'),
('Ramipril', 'Creatinine', 'increase', 'moderate', 'Initial rise up to 30% from baseline is acceptable and expected', 'Mild initial creatinine rise is normal. Concern if >30% rise or progressive.'),
('Enalapril', 'Potassium', 'increase', 'moderate', 'Same mechanism as Ramipril - aldosterone suppression', 'Monitor K+ levels, avoid potassium supplements unless directed.'),

-- ARBs
('Losartan', 'Potassium', 'increase', 'moderate', 'ARBs also reduce aldosterone, similar to ACE inhibitors', 'Monitor potassium regularly. Avoid K+ supplements.'),
('Telmisartan', 'Potassium', 'increase', 'moderate', 'Potassium retention via RAAS inhibition', 'Regular electrolyte monitoring recommended.'),
('Losartan', 'Uric Acid', 'decrease', 'mild', 'Losartan uniquely has uricosuric properties among ARBs', 'May be preferred ARB in patients with hyperuricemia/gout.'),

-- Diuretics
('Hydrochlorothiazide', 'Potassium', 'decrease', 'moderate', 'Thiazides increase renal potassium excretion', 'Monitor K+. May need potassium supplement or potassium-sparing diuretic.'),
('Hydrochlorothiazide', 'Sodium', 'decrease', 'moderate', 'Can cause significant hyponatremia, especially in elderly', 'Check sodium within 1-2 weeks of starting. Monitor in elderly.'),
('Hydrochlorothiazide', 'Uric Acid', 'increase', 'moderate', 'Reduced uric acid excretion can precipitate gout', 'Monitor uric acid. May need allopurinol if gout develops.'),
('Hydrochlorothiazide', 'Fasting Glucose', 'increase', 'mild', 'Hypokalemia impairs insulin secretion causing glucose rise', 'Monitor glucose in diabetics. Potassium replacement may help.'),
('Hydrochlorothiazide', 'Calcium', 'increase', 'mild', 'Thiazides reduce renal calcium excretion', 'May be beneficial in osteoporosis. Monitor calcium levels.'),
('Furosemide', 'Potassium', 'decrease', 'severe', 'Loop diuretics cause significant potassium wasting', 'Aggressive potassium monitoring and supplementation often needed.'),
('Furosemide', 'Sodium', 'decrease', 'moderate', 'Can cause severe hyponatremia', 'Monitor electrolytes frequently.'),
('Furosemide', 'Magnesium', 'decrease', 'moderate', 'Loop diuretics also deplete magnesium', 'Check magnesium if muscle cramps or cardiac rhythm issues.'),

-- PPIs
('Omeprazole', 'Vitamin B12', 'decrease', 'moderate', 'PPIs reduce gastric acid needed for B12 release from food proteins', 'Check B12 if on PPI >1 year. Consider supplementation.'),
('Omeprazole', 'Magnesium', 'decrease', 'moderate', 'Long-term PPIs can cause hypomagnesemia via altered gut absorption', 'Check magnesium periodically. May need supplementation.'),
('Omeprazole', 'Serum Iron', 'decrease', 'mild', 'Reduced gastric acid impairs non-heme iron absorption', 'Monitor iron studies if on long-term PPI with anemia.'),
('Pantoprazole', 'Vitamin B12', 'decrease', 'moderate', 'Same mechanism as omeprazole', 'Annual B12 monitoring in long-term users.'),
('Pantoprazole', 'Magnesium', 'decrease', 'moderate', 'Class effect of all PPIs', 'Check magnesium if on PPI >1 year.'),

-- Thyroid
('Levothyroxine', 'TSH', 'decrease', 'moderate', 'Expected therapeutic effect - TSH should normalize', 'Target TSH 0.5-2.5 mIU/L on replacement. Check TSH every 6-8 weeks until stable.'),
('Levothyroxine', 'Total Cholesterol', 'variable', 'mild', 'Treating hypothyroidism often normalizes elevated cholesterol', 'Re-evaluate cholesterol after TSH normalized. May not need statins.'),

-- Corticosteroids
('Prednisolone', 'Fasting Glucose', 'increase', 'moderate', 'Steroids increase gluconeogenesis and cause insulin resistance', 'Monitor glucose. May need diabetes medication adjustment during steroid course.'),
('Prednisolone', 'WBC Count', 'increase', 'mild', 'Steroids cause demargination of neutrophils - false elevated WBC', 'WBC elevation on steroids is expected. Do not treat as infection without other signs.'),
('Prednisolone', 'Lymphocytes', 'decrease', 'mild', 'Steroid-induced lymphopenia is expected', 'Expected finding. Concern only if severe or persistent after stopping.'),
('Prednisolone', 'Potassium', 'decrease', 'moderate', 'Mineralocorticoid effect causes potassium wasting', 'Monitor K+ during prolonged steroid courses.'),
('Prednisolone', 'Calcium', 'decrease', 'moderate', 'Steroids reduce calcium absorption and increase excretion', 'Supplement calcium + Vitamin D during prolonged steroid use. Bone density monitoring.'),
('Dexamethasone', 'Fasting Glucose', 'increase', 'moderate', 'More potent steroid with significant glucose-raising effect', 'Close glucose monitoring. Insulin may be needed.'),
('Dexamethasone', 'Cortisol', 'decrease', 'severe', 'Exogenous steroid suppresses HPA axis and endogenous cortisol', 'Do NOT check cortisol while on steroids. Taper gradually to prevent adrenal crisis.'),

-- Anticoagulants
('Warfarin', 'INR', 'increase', 'severe', 'Expected therapeutic effect - INR should be in target range', 'Target INR 2.0-3.0 for most indications. Regular monitoring essential.'),
('Warfarin', 'PT (Prothrombin Time)', 'increase', 'severe', 'PT prolongation is the mechanism of warfarin anticoagulation', 'Monitor PT/INR regularly. Many drug and food interactions.'),

-- Aspirin
('Aspirin', 'Bleeding Time', 'increase', 'moderate', 'Irreversible COX-1 inhibition impairs platelet aggregation', 'Stop 5-7 days before surgery. Increased bleeding risk with other anticoagulants.'),
('Aspirin', 'Uric Acid', 'variable', 'mild', 'Low-dose aspirin reduces uric acid excretion; high-dose increases it', 'Low-dose aspirin may worsen gout. Consider allopurinol if needed.'),

-- Beta-blockers
('Metoprolol', 'Fasting Glucose', 'variable', 'mild', 'Beta-blockers can mask hypoglycemia symptoms and slightly impair glucose tolerance', 'Monitor glucose in diabetics. Cardioselective beta-blockers preferred in diabetes.'),
('Atenolol', 'Triglycerides', 'increase', 'mild', 'Non-selective beta-blockers worsen lipid profile more than selective', 'Consider switching to cardioselective beta-blocker if dyslipidemia significant.'),

-- Antiepileptics
('Phenytoin', 'Folic Acid', 'decrease', 'moderate', 'Phenytoin impairs folate absorption and metabolism', 'Supplement folic acid. Critical in women of childbearing age.'),
('Phenytoin', 'Vitamin D (25-OH)', 'decrease', 'moderate', 'Phenytoin increases vitamin D catabolism via CYP induction', 'Monitor vitamin D and bone density. Supplement as needed.'),
('Carbamazepine', 'Sodium', 'decrease', 'moderate', 'Carbamazepine causes SIADH-like hyponatremia', 'Monitor sodium, especially in elderly. May need dose adjustment.'),
('Valproate', 'Platelet Count', 'decrease', 'moderate', 'Valproate can cause dose-dependent thrombocytopenia', 'Monitor CBC regularly. May need dose reduction if significant.'),
('Valproate', 'SGPT (ALT)', 'increase', 'severe', 'Hepatotoxicity is a serious risk, especially in children under 2', 'Monitor liver enzymes. Stop if symptomatic hepatitis develops.'),
('Valproate', 'Ammonia', 'increase', 'moderate', 'Valproate inhibits urea cycle causing hyperammonemia', 'Check ammonia if unexplained confusion/lethargy on valproate.'),

-- SSRIs
('Escitalopram', 'Sodium', 'decrease', 'moderate', 'SSRIs can cause SIADH leading to hyponatremia', 'Check sodium within 2 weeks of starting, especially in elderly.'),
('Sertraline', 'Sodium', 'decrease', 'moderate', 'Same SIADH mechanism as escitalopram', 'Monitor sodium, especially in elderly taking diuretics.'),
('Fluoxetine', 'Platelet Function', 'decrease', 'moderate', 'SSRIs impair serotonin-mediated platelet aggregation', 'Increased bleeding risk with NSAIDs/anticoagulants. Caution before surgery.'),

-- Oral Contraceptives
('Ethinyl Estradiol', 'Triglycerides', 'increase', 'moderate', 'Estrogen increases hepatic VLDL production', 'Monitor lipids. Consider progestin-only method if severe hypertriglyceridemia.'),
('Ethinyl Estradiol', 'Thyroid Binding Globulin', 'increase', 'mild', 'Estrogen increases TBG which raises total T4 but free T4 remains normal', 'Total T4 may appear falsely elevated. Always use Free T4 and TSH for thyroid assessment on OCP.'),

-- Methotrexate
('Methotrexate', 'SGPT (ALT)', 'increase', 'severe', 'Hepatotoxicity is dose-limiting side effect of methotrexate', 'Monitor LFTs every 1-2 months. Stop if ALT >3x ULN. Avoid alcohol.'),
('Methotrexate', 'WBC Count', 'decrease', 'severe', 'Bone marrow suppression - pancytopenia risk', 'Monitor CBC weekly initially, then monthly. Ensure adequate folate supplementation.'),
('Methotrexate', 'Creatinine', 'increase', 'moderate', 'Methotrexate is renally cleared; nephrotoxicity possible', 'Check renal function before each dose. Reduce dose in renal impairment.'),

-- Lithium
('Lithium', 'TSH', 'increase', 'moderate', 'Lithium inhibits thyroid hormone synthesis and release', 'Monitor TSH every 6 months. 20-40% develop hypothyroidism. May need levothyroxine.'),
('Lithium', 'Creatinine', 'increase', 'moderate', 'Long-term lithium can cause nephrogenic diabetes insipidus and CKD', 'Monitor renal function every 6 months. Check urine osmolality if polyuria.'),

-- Allopurinol
('Allopurinol', 'Uric Acid', 'decrease', 'moderate', 'Expected therapeutic effect', 'Target uric acid <6 mg/dL. Initial flare prophylaxis with colchicine needed.'),

-- Anti-TB
('Isoniazid', 'SGPT (ALT)', 'increase', 'severe', 'Isoniazid hepatotoxicity is common, especially with rifampicin', 'Monitor LFTs monthly during first 3 months. Stop if ALT >5x ULN or >3x with symptoms.'),
('Rifampicin', 'SGPT (ALT)', 'increase', 'severe', 'Rifampicin hepatotoxicity synergistic with isoniazid', 'Monitor LFTs. Direct and indirect bilirubin elevation common.'),
('Rifampicin', 'Total Bilirubin', 'increase', 'moderate', 'Rifampicin competes for bilirubin excretion', 'Mild isolated bilirubin rise is expected. Concern if with ALT elevation.'),

-- Iron Supplements
('Ferrous Sulfate', 'Ferritin', 'increase', 'mild', 'Expected therapeutic response to iron supplementation', 'Recheck ferritin after 3 months. Target Ferritin >50 ng/mL.'),
('Ferrous Sulfate', 'Hemoglobin', 'increase', 'mild', 'Expected therapeutic response', 'Hb should rise 1-2 g/dL per month with adequate iron repletion.');

-- ============================================================
-- TABLE 5: REVERSIBILITY STAGING
-- ============================================================

CREATE TABLE IF NOT EXISTS reversibility_staging (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  condition_name TEXT NOT NULL,
  stages JSONB NOT NULL DEFAULT '[]',
  is_active BOOLEAN DEFAULT true
);

INSERT INTO reversibility_staging (condition_name, stages) VALUES

('Insulin Resistance → Diabetes', '[
  {"stage_number":1,"stage_name":"Normal","criteria":"FBS <100, HbA1c <5.7, Fasting Insulin <10","reversibility":"not_applicable","description":"Normal glucose metabolism","action":"Maintain healthy lifestyle"},
  {"stage_number":2,"stage_name":"Insulin Resistance","criteria":"Fasting Insulin >15, FBS normal or borderline","reversibility":"fully_reversible","description":"Pancreas compensating with excess insulin. No glucose elevation yet.","action":"Lifestyle changes: low-carb diet, exercise 150min/week, weight loss 5-7%. Highly reversible at this stage."},
  {"stage_number":3,"stage_name":"Pre-Diabetes","criteria":"FBS 100-125 OR HbA1c 5.7-6.4","reversibility":"mostly_reversible","description":"Glucose starting to rise. Pancreas losing compensation.","action":"Intensive lifestyle intervention. Consider Metformin if BMI >35 or age <60. Up to 58% can revert to normal."},
  {"stage_number":4,"stage_name":"Early Diabetes","criteria":"FBS >126 OR HbA1c 6.5-7.5","reversibility":"partially_reversible","description":"Diabetes diagnosed. Beta-cell function declining.","action":"Medication + lifestyle changes. Remission possible in first 5 years with significant weight loss (>15kg). Target HbA1c <7%."},
  {"stage_number":5,"stage_name":"Established Diabetes","criteria":"HbA1c >7.5, possibly on multiple medications","reversibility":"manageable","description":"Established diabetes requiring ongoing management.","action":"Optimize medication regimen. Monitor for complications (kidneys, eyes, nerves). Prevent progression."}
]'::jsonb),

('Chronic Kidney Disease', '[
  {"stage_number":1,"stage_name":"CKD Stage 1","criteria":"eGFR >90 with kidney damage markers","reversibility":"fully_reversible","description":"Normal kidney function but markers of damage (protein in urine)","action":"Control blood pressure and blood sugar. ACE inhibitor/ARB for proteinuria. Monitor every 6 months."},
  {"stage_number":2,"stage_name":"CKD Stage 2","criteria":"eGFR 60-89 with kidney damage","reversibility":"mostly_reversible","description":"Mildly reduced kidney function","action":"Aggressive BP control (<130/80). Avoid nephrotoxins (NSAIDs, contrast dye). Monitor every 3-6 months."},
  {"stage_number":3,"stage_name":"CKD Stage 3","criteria":"eGFR 30-59","reversibility":"partially_reversible","description":"Moderately reduced kidney function. Complications begin.","action":"Nephrologist referral. Dietary protein restriction. Phosphate binders if needed. Avoid potassium-rich foods."},
  {"stage_number":4,"stage_name":"CKD Stage 4","criteria":"eGFR 15-29","reversibility":"irreversible","description":"Severely reduced kidney function. Prepare for RRT.","action":"Dialysis planning (fistula creation). Transplant evaluation. Manage anemia (ESA), bone disease, electrolytes."},
  {"stage_number":5,"stage_name":"CKD Stage 5 (ESRD)","criteria":"eGFR <15","reversibility":"irreversible","description":"End-stage renal disease. Kidneys have failed.","action":"Dialysis or transplant required. Strict fluid and electrolyte management."}
]'::jsonb),

('Fatty Liver Disease Progression', '[
  {"stage_number":1,"stage_name":"Simple Steatosis (NAFLD)","criteria":"Elevated GGT, mild ALT elevation, normal bilirubin","reversibility":"fully_reversible","description":"Fat accumulation in liver without significant inflammation","action":"Weight loss 7-10%, exercise, avoid alcohol, reduce refined carbs. Completely reversible with lifestyle changes."},
  {"stage_number":2,"stage_name":"Steatohepatitis (NASH)","criteria":"ALT >2x ULN, elevated GGT and AST, possible mild fibrosis","reversibility":"mostly_reversible","description":"Liver inflammation with fat. Beginning of damage.","action":"Aggressive weight management. Vitamin E (if non-diabetic). Consider pioglitazone. Monitor closely."},
  {"stage_number":3,"stage_name":"Fibrosis","criteria":"AST:ALT ratio increasing, low albumin, possibly elevated bilirubin","reversibility":"partially_reversible","description":"Scar tissue forming in liver","action":"Hepatologist referral. Fibroscan/biopsy for staging. Avoid ALL hepatotoxins. May need liver transplant evaluation."},
  {"stage_number":4,"stage_name":"Cirrhosis","criteria":"Low albumin, elevated bilirubin, prolonged PT, portal hypertension signs","reversibility":"irreversible","description":"Extensive scarring with liver failure","action":"Liver transplant evaluation. Variceal screening. HCC surveillance every 6 months. Manage complications."}
]'::jsonb),

('Iron Deficiency Progression', '[
  {"stage_number":1,"stage_name":"Iron Depletion (Latent)","criteria":"Ferritin <30 with normal Hb and MCV","reversibility":"fully_reversible","description":"Iron stores depleted but no anemia yet","action":"Oral iron supplementation. Investigate cause (dietary, menstrual, GI). Ferritin should rise within 1-2 months."},
  {"stage_number":2,"stage_name":"Iron-Deficient Erythropoiesis","criteria":"Ferritin <15, low serum iron, high TIBC, normal or low-normal Hb","reversibility":"fully_reversible","description":"Insufficient iron for red cell production but Hb still borderline","action":"Iron supplementation more urgently needed. Check for GI blood loss if no obvious cause."},
  {"stage_number":3,"stage_name":"Iron Deficiency Anemia","criteria":"Hb <12 (F)/<13 (M), Ferritin <15, low MCV, high RDW","reversibility":"fully_reversible","description":"Frank anemia with small, pale red cells","action":"Oral or IV iron. Investigate cause: menorrhagia, GI bleeding, celiac disease. Recheck in 4-8 weeks."},
  {"stage_number":4,"stage_name":"Severe Iron Deficiency Anemia","criteria":"Hb <7, very low ferritin, symptoms of anemia","reversibility":"fully_reversible","description":"Severe anemia possibly requiring transfusion","action":"May need blood transfusion. IV iron preferred. Urgent GI workup to rule out bleeding source."}
]'::jsonb),

('Vitamin D Status', '[
  {"stage_number":1,"stage_name":"Optimal","criteria":"Vitamin D 30-100 ng/mL","reversibility":"not_applicable","description":"Adequate vitamin D levels","action":"Maintain with 1000-2000 IU daily or 60,000 IU monthly. Sun exposure 15-20 min daily."},
  {"stage_number":2,"stage_name":"Insufficiency","criteria":"Vitamin D 20-29 ng/mL","reversibility":"fully_reversible","description":"Suboptimal levels affecting calcium absorption","action":"Supplement 60,000 IU weekly for 8 weeks, then monthly maintenance. Check after 3 months."},
  {"stage_number":3,"stage_name":"Deficiency","criteria":"Vitamin D 10-19 ng/mL","reversibility":"fully_reversible","description":"Deficient levels causing fatigue, bone pain, mood changes, frequent infections","action":"High-dose supplementation: 60,000 IU weekly for 8-12 weeks. Add calcium 500mg. Recheck after 3 months."},
  {"stage_number":4,"stage_name":"Severe Deficiency","criteria":"Vitamin D <10 ng/mL","reversibility":"fully_reversible","description":"Severely deficient. Risk of osteomalacia, secondary hyperparathyroidism","action":"Aggressive supplementation. Check PTH and Calcium. May need IM injection if absorption issues. Monitor closely."}
]'::jsonb),

('B12 Deficiency Staging', '[
  {"stage_number":1,"stage_name":"Normal","criteria":"B12 >400 pg/mL","reversibility":"not_applicable","description":"Adequate B12 stores","action":"No action needed. Vegetarians should supplement prophylactically."},
  {"stage_number":2,"stage_name":"Subclinical Deficiency","criteria":"B12 200-400 pg/mL","reversibility":"fully_reversible","description":"Low-normal B12 with possible elevated homocysteine","action":"Oral supplementation 1000mcg methylcobalamin daily. Very common in Indian vegetarians."},
  {"stage_number":3,"stage_name":"Clinical Deficiency","criteria":"B12 <200 pg/mL with hematologic changes","reversibility":"mostly_reversible","description":"Frank deficiency with macrocytic anemia developing","action":"B12 injections (1000mcg IM weekly x 4, then monthly) or high-dose oral. Check MMA for confirmation."},
  {"stage_number":4,"stage_name":"Severe Deficiency with Neuropathy","criteria":"B12 <100 pg/mL with neurological symptoms","reversibility":"partially_reversible","description":"Severe deficiency with nerve damage (tingling, numbness, balance issues)","action":"Urgent B12 injections. Neurological damage may be partially irreversible. Longer treatment course needed."}
]'::jsonb),

('Thyroid Disease Staging', '[
  {"stage_number":1,"stage_name":"Euthyroid with Antibodies","criteria":"Normal TSH and FT4, elevated anti-TPO","reversibility":"monitoring","description":"Autoimmune process present but thyroid function still normal","action":"Monitor TSH every 6-12 months. 2-4% progress to hypothyroidism annually."},
  {"stage_number":2,"stage_name":"Subclinical Hypothyroidism","criteria":"TSH 5-10, normal FT4","reversibility":"variable","description":"Mild thyroid failure. May or may not need treatment.","action":"Treat if TSH >10, or if symptomatic, or if anti-TPO positive, or if pregnant/planning pregnancy."},
  {"stage_number":3,"stage_name":"Overt Hypothyroidism","criteria":"TSH >10, low FT4","reversibility":"manageable","description":"Clear thyroid failure requiring treatment","action":"Levothyroxine replacement. Start 1.6mcg/kg/day. Recheck TSH in 6-8 weeks. Lifelong treatment usually needed."}
]'::jsonb),

('Diabetic Kidney Disease', '[
  {"stage_number":1,"stage_name":"Normoalbuminuria","criteria":"Urine microalbumin normal, normal creatinine","reversibility":"preventable","description":"No kidney damage detected yet","action":"Optimize glucose (HbA1c <7%) and BP (<130/80). ACE inhibitor/ARB if diabetic with any risk factors."},
  {"stage_number":2,"stage_name":"Microalbuminuria","criteria":"Urine microalbumin 30-300 mg/day","reversibility":"mostly_reversible","description":"Early diabetic kidney damage detected","action":"ACE inhibitor/ARB mandatory. Tight glucose and BP control. Can reverse to normoalbuminuria with aggressive management."},
  {"stage_number":3,"stage_name":"Macroalbuminuria","criteria":"Urine protein >300 mg/day, possibly rising creatinine","reversibility":"partially_reversible","description":"Significant kidney damage with proteinuria","action":"Nephrologist referral. Maximum tolerated ACE/ARB dose. Protein restriction. Monitor GFR closely."},
  {"stage_number":4,"stage_name":"Renal Failure","criteria":"eGFR <30, elevated creatinine, symptoms of uremia","reversibility":"irreversible","description":"Advanced diabetic nephropathy approaching dialysis","action":"Dialysis planning. Transplant evaluation. Manage anemia, bone disease, electrolytes."}
]'::jsonb),

('Dyslipidemia Risk Staging', '[
  {"stage_number":1,"stage_name":"Borderline Risk","criteria":"LDL 130-159, no other risk factors","reversibility":"fully_reversible","description":"Mildly elevated cholesterol","action":"Lifestyle modification: diet (reduce saturated fat, increase fiber), exercise, weight management. Recheck in 3-6 months."},
  {"stage_number":2,"stage_name":"Moderate Risk","criteria":"LDL 160-189 or LDL 130-159 with 2+ risk factors","reversibility":"manageable","description":"Significant cardiovascular risk","action":"Lifestyle changes + consider statin therapy. 10-year ASCVD risk assessment. Target LDL <100 if diabetic."},
  {"stage_number":3,"stage_name":"High Risk","criteria":"LDL >190 or established CVD or diabetes with LDL >70","reversibility":"manageable","description":"High cardiovascular risk requiring treatment","action":"High-intensity statin (Atorvastatin 40-80mg or Rosuvastatin 20-40mg). LDL target <70. Consider adding Ezetimibe if needed."}
]'::jsonb),

('Metabolic Syndrome Progression', '[
  {"stage_number":1,"stage_name":"At Risk","criteria":"1-2 metabolic criteria present (of waist, TG, HDL, BP, glucose)","reversibility":"fully_reversible","description":"Some metabolic risk factors present but syndrome not yet diagnosed","action":"Aggressive lifestyle intervention targeting weight loss, exercise, and dietary improvement. Prevent progression."},
  {"stage_number":2,"stage_name":"Metabolic Syndrome","criteria":"3 or more criteria present","reversibility":"mostly_reversible","description":"Full metabolic syndrome diagnosed. Significantly increased CVD and diabetes risk.","action":"Structured lifestyle program. May need medication for individual components (BP, glucose, lipids). Target weight loss >7%."},
  {"stage_number":3,"stage_name":"Metabolic Syndrome with Complications","criteria":"MetS with established diabetes, CVD, or fatty liver","reversibility":"partially_reversible","description":"Complications of metabolic syndrome have developed","action":"Aggressive multi-drug therapy targeting all risk factors. Specialist referral for complications. Bariatric surgery consideration if BMI >35."}
]'::jsonb);

-- ============================================================
-- ROW LEVEL SECURITY FOR ALL KNOWLEDGE BASE TABLES
-- ============================================================

ALTER TABLE test_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE disease_signatures ENABLE ROW LEVEL SECURITY;
ALTER TABLE causal_chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE drug_lab_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE reversibility_staging ENABLE ROW LEVEL SECURITY;

-- Read-only policies: anyone authenticated can read knowledge base data
CREATE POLICY "Anyone can read test_relationships" ON test_relationships FOR SELECT USING (true);
CREATE POLICY "Anyone can read disease_signatures" ON disease_signatures FOR SELECT USING (true);
CREATE POLICY "Anyone can read causal_chains" ON causal_chains FOR SELECT USING (true);
CREATE POLICY "Anyone can read drug_lab_interactions" ON drug_lab_interactions FOR SELECT USING (true);
CREATE POLICY "Anyone can read reversibility_staging" ON reversibility_staging FOR SELECT USING (true);
