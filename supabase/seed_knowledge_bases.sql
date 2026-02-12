-- ============================================================
-- SEED: Knowledge Base Tables for Diagnostic Intelligence Engine
-- Adapted to match deployed DDL schema (015 lines 1-97)
-- Run this in Supabase SQL Editor
-- ============================================================

-- ============================================================
-- TABLE 1: test_relationships (schema matches — insert as-is)
-- ============================================================
INSERT INTO test_relationships (test_a, test_b, relationship_type, condition_context, clinical_significance, example_pattern, bidirectional) VALUES
-- Iron Panel
('Hemoglobin', 'Ferritin', 'confirms', 'Iron Deficiency Anemia', 'Low Hb + low Ferritin confirms iron deficiency as the cause of anemia', 'Hb 9 + Ferritin 8 = confirmed iron deficiency anemia', true),
('Serum Iron', 'TIBC', 'confirms', 'Iron Status Assessment', 'Low iron with high TIBC indicates iron deficiency (body trying to absorb more iron)', 'Serum Iron 30 + TIBC 450 = iron deficiency pattern', true),
('Serum Iron', 'Ferritin', 'confirms', 'Iron Status Assessment', 'Both reflect iron stores; concordant results increase diagnostic certainty', 'Both low = definite iron deficiency; Ferritin high with low iron = inflammation', true),
('Transferrin Saturation', 'Ferritin', 'confirms', 'Iron Status Assessment', 'Low transferrin saturation with low ferritin confirms iron depletion', 'TSAT 12% + Ferritin 10 = significant iron depletion', true),
('Hemoglobin', 'MCV', 'differential', 'Anemia Classification', 'MCV helps classify anemia type: low MCV = iron/thalassemia, high MCV = B12/folate, normal MCV = chronic disease', 'Hb 10 + MCV 68 = microcytic anemia (think iron deficiency or thalassemia)', true),
('MCV', 'RDW', 'differential', 'Iron Deficiency vs Thalassemia', 'High RDW with low MCV suggests iron deficiency; normal RDW with low MCV suggests thalassemia trait', 'MCV 70 + RDW 18% = iron deficiency; MCV 68 + RDW 13% = thalassemia trait', true),
('Hemoglobin', 'RBC Count', 'differential', 'Polycythemia vs Anemia', 'High Hb with high RBC may indicate polycythemia; low values indicate anemia', 'Hb 18 + RBC 6.2 = polycythemia pattern; Hb 8 + RBC 3.0 = significant anemia', true),
('Hemoglobin', 'Hematocrit', 'confirms', 'Anemia or Polycythemia', 'Hematocrit roughly equals 3x hemoglobin; concordance confirms the finding', 'Hb 18 + HCT 54% = confirmed polycythemia; Hb 8 + HCT 24% = confirmed anemia', true),

-- Thyroid Panel
('TSH', 'Free T4', 'confirms', 'Thyroid Function Assessment', 'TSH and Free T4 move inversely; high TSH + low FT4 = hypothyroidism', 'TSH 15 + FT4 0.5 = overt hypothyroidism requiring treatment', true),
('TSH', 'Free T3', 'confirms', 'Thyroid Function Assessment', 'T3 helps assess severity of thyroid dysfunction', 'TSH 0.01 + FT3 8.5 = thyrotoxicosis (T3 thyrotoxicosis if FT4 normal)', true),

-- Diabetes Panel
('HbA1c', 'Fasting Glucose', 'confirms', 'Diabetes Assessment', 'Both elevated confirms diabetes; discordance may indicate lab error or hemoglobin variant', 'HbA1c 8.5% + FBS 180 = poorly controlled diabetes; HbA1c 5.8% + FBS 110 = early pre-diabetes', true),
('Fasting Insulin', 'HOMA-IR', 'confirms', 'Insulin Resistance', 'HOMA-IR calculated from fasting insulin and glucose; confirms insulin resistance', 'Fasting Insulin 25 + HOMA-IR 5.6 = significant insulin resistance', true),
('Triglycerides', 'HDL Cholesterol', 'confirms', 'Metabolic Syndrome', 'TG:HDL ratio is a surrogate marker for insulin resistance; high TG + low HDL = metabolic syndrome component', 'TG 250 + HDL 35 = TG:HDL ratio 7.1 indicating significant insulin resistance', true),
('HbA1c', 'HOMA-IR', 'confirms', 'Insulin Resistance Progression', 'High HOMA-IR with borderline HbA1c suggests insulin resistance progressing toward diabetes', 'HOMA-IR 3.5 + HbA1c 5.8 = pre-diabetic insulin resistance, intervention can prevent diabetes', true),

-- Lipid Panel
('LDL Cholesterol', 'Total Cholesterol', 'confirms', 'Hypercholesterolemia', 'LDL is the major component of total cholesterol; both high = true hypercholesterolemia', 'LDL 190 + TC 280 = significant hypercholesterolemia requiring treatment', true),
('Triglycerides', 'VLDL Cholesterol', 'confirms', 'Hypertriglyceridemia', 'VLDL is calculated from TG (TG/5); both elevated confirms hypertriglyceridemia', 'TG 300 + VLDL 60 = significant hypertriglyceridemia, check for metabolic syndrome', true),
('HDL Cholesterol', 'LDL Cholesterol', 'differential', 'Cardiovascular Risk', 'Low HDL with high LDL significantly increases cardiovascular risk (atherogenic dyslipidemia)', 'HDL 32 + LDL 180 = high cardiovascular risk profile', true),

-- Liver Panel
('SGPT (ALT)', 'SGOT (AST)', 'confirms', 'Liver Damage Assessment', 'Both elevated confirms hepatocellular damage; AST:ALT ratio helps differentiate causes', 'ALT 120 + AST 90 (ALT>AST) = viral/NAFLD; AST 200 + ALT 80 (AST>ALT) = alcoholic liver disease', true),
('Total Bilirubin', 'Direct Bilirubin', 'differential', 'Jaundice Classification', 'Direct:Total ratio helps classify jaundice. >50% direct = obstructive; <20% direct = hemolytic', 'Total 3.5 + Direct 2.8 = obstructive jaundice; Total 3.0 + Direct 0.4 = hemolytic/Gilbert', true),
('Total Bilirubin', 'Indirect Bilirubin', 'confirms', 'Unconjugated Hyperbilirubinemia', 'High indirect bilirubin with normal direct suggests Gilbert syndrome or hemolysis', 'Total 2.5 + Indirect 2.1 = likely Gilbert syndrome (common, benign) or hemolysis', true),
('SGPT (ALT)', 'GGT', 'differential', 'Fatty Liver vs Alcohol', 'Elevated GGT with mildly elevated ALT suggests fatty liver or alcohol use', 'ALT 65 + GGT 120 = likely fatty liver disease; GGT disproportionately high = consider alcohol', true),

-- Kidney Panel
('Creatinine', 'BUN', 'confirms', 'Kidney Function Assessment', 'Both elevated suggests renal dysfunction; BUN:Creatinine ratio helps differentiate causes', 'Creatinine 2.5 + BUN 45 = renal impairment; BUN:Creatinine >20 = pre-renal (dehydration)', true),
('Creatinine', 'Uric Acid', 'confirms', 'Renal Function Decline', 'Uric acid rises as kidney function declines; both elevated suggests CKD with hyperuricemia', 'Creatinine 1.8 + Uric Acid 9.5 = CKD with secondary hyperuricemia', true),

-- Electrolytes
('Calcium', 'Vitamin D (25-OH)', 'confirms', 'Calcium-Vitamin D Axis', 'Low vitamin D leads to low calcium via reduced absorption; both low = vitamin D deficiency', 'Calcium 8.0 + Vitamin D 12 = vitamin D deficiency causing hypocalcemia', true),
('Calcium', 'Phosphorus', 'differential', 'Calcium-Phosphorus Balance', 'Inverse relationship; high calcium + low phosphorus may indicate hyperparathyroidism', 'Calcium 11.5 + Phosphorus 2.0 = primary hyperparathyroidism pattern', true),
('Sodium', 'Potassium', 'monitoring', 'Electrolyte Balance', 'Both must be monitored together, especially on diuretics, ACE inhibitors, or ARBs', 'Na 128 + K 5.8 = concerning pattern, check medications and kidney function', true),

-- CBC Relationships
('WBC Count', 'Neutrophils', 'confirms', 'Infection Assessment', 'High WBC with high neutrophils (left shift) indicates bacterial infection', 'WBC 18000 + Neutrophils 85% = likely bacterial infection needing antibiotics', true),
('Platelet Count', 'MPV', 'differential', 'Platelet Disorder Assessment', 'High MPV with low platelets suggests peripheral destruction; low MPV with low platelets suggests production failure', 'Platelets 80K + MPV 12 = ITP or consumption; Platelets 80K + MPV 7 = bone marrow issue', true),
('WBC Count', 'Lymphocytes', 'differential', 'Viral vs Bacterial Infection', 'Lymphocyte predominance suggests viral infection; neutrophil predominance suggests bacterial', 'WBC 12K + Lymphocytes 60% = viral infection; WBC 18K + Neutrophils 85% = bacterial', true),
('WBC Count', 'Eosinophils', 'confirms', 'Allergic or Parasitic Condition', 'Eosinophilia with elevated WBC suggests allergic disorder or parasitic infection', 'WBC 12K + Eosinophils 12% = significant eosinophilia - check allergies, parasites, or drug reaction', true),
('WBC Count', 'Monocytes', 'confirms', 'Chronic Infection or Recovery', 'Monocytosis indicates chronic infection, granulomatous disease, or recovery phase', 'WBC 11K + Monocytes 14% = chronic infection or recovery pattern', true),
('Hemoglobin', 'Platelet Count', 'monitoring', 'Pancytopenia Screen', 'Both low suggests bone marrow problem; add WBC for complete pancytopenia assessment', 'Hb 8.5 + Platelets 90K + WBC low = pancytopenia, needs bone marrow evaluation', true),
('RBC Count', 'Hematocrit', 'confirms', 'Polycythemia Assessment', 'Both elevated together with high hemoglobin confirms polycythemia pattern', 'RBC 6.5 + HCT 55% + Hb 19 = polycythemia vera needs JAK2 testing', true),

-- Vitamin & Nutritional
('Vitamin B12', 'MCV', 'confirms', 'B12 Deficiency Anemia', 'Low B12 with high MCV confirms megaloblastic anemia from B12 deficiency', 'B12 120 + MCV 108 = megaloblastic anemia from B12 deficiency, common in vegetarians', true),
('Vitamin B12', 'Homocysteine', 'confirms', 'B12 Functional Deficiency', 'High homocysteine with low B12 confirms functional B12 deficiency even with borderline B12 levels', 'B12 250 + Homocysteine 22 = functional B12 deficiency despite borderline B12', true),

-- Urine Tests
('Urine Protein', 'Creatinine', 'confirms', 'Kidney Damage Assessment', 'Proteinuria with elevated creatinine suggests renal damage; quantify with urine protein:creatinine ratio', 'Protein ++ + Creatinine 1.8 = significant renal damage, needs nephrology referral', true),
('Urine Pus Cells', 'Urine Bacteria', 'confirms', 'Urinary Tract Infection', 'Pus cells with bacteria in urine confirms UTI; culture recommended for antibiotic sensitivity', 'Pus cells 20/hpf + Bacteria ++ = confirmed UTI, send urine culture', true),

-- Inflammation
('CRP', 'ESR', 'confirms', 'Inflammation Assessment', 'Both elevated confirms systemic inflammation; CRP is more specific and responds faster', 'CRP 45 + ESR 60 = significant inflammation, investigate cause', true),

-- Cardiac
('Troponin', 'CPK (CK)', 'confirms', 'Cardiac Damage Assessment', 'Both elevated suggests acute myocardial injury; troponin is more cardiac-specific', 'Troponin 2.5 + CK 800 = acute myocardial infarction, emergency management needed', true),

-- Cross-System Correlations
('Triglycerides', 'HOMA-IR', 'confirms', 'Insulin Resistance Pattern', 'High triglycerides and high HOMA-IR together strongly indicate insulin resistance', 'TG 250 + HOMA-IR 4.2 = metabolic insulin resistance driving dyslipidemia', true),
('Uric Acid', 'Triglycerides', 'confirms', 'Metabolic Syndrome Component', 'Both elevated together suggest metabolic syndrome with gout risk', 'Uric Acid 8.5 + TG 220 = metabolic syndrome pattern with gout risk', true),
('Uric Acid', 'Creatinine', 'confirms', 'Renal Urate Handling', 'Both elevated suggests kidney-related hyperuricemia; kidney cannot excrete uric acid properly', 'Uric Acid 9.2 + Creatinine 1.6 = renal-associated hyperuricemia', true),

-- India-specific correlations
('Hemoglobin', 'TIBC', 'confirms', 'Iron Deficiency Assessment', 'High TIBC with low Hb is classic iron deficiency pattern, very common in Indian population', 'Hb 9.5 + TIBC 450 = iron deficiency anemia pattern', true),
('Vitamin D (25-OH)', 'Calcium', 'confirms', 'Vitamin D-Calcium Axis', 'Low vitamin D with low calcium; extremely common in Indian population despite tropical climate', 'Vitamin D 12 + Calcium 8.2 = vitamin D deficiency with secondary hypocalcemia', true),
('ESR', 'Lymphocytes', 'differential', 'TB Assessment', 'High ESR with lymphocytosis pattern suggests tuberculosis', 'ESR >50 + Lymphocytes >40% = consider tuberculosis especially in India', true);


-- ============================================================
-- TABLE 2: disease_signatures
-- Adapted from seed data to match deployed DDL schema
-- Key changes: test_name→test, add weight to required_tests,
--   confidence_threshold→min_confidence_to_flag, add missing columns
-- ============================================================
INSERT INTO disease_signatures (disease_name, icd10_code, category, required_tests, supporting_tests, exclusion_criteria, prevalence_india, min_confidence_to_flag, key_differentials, recommended_followup, lifestyle_relevance) VALUES

-- Metabolic
('Type 2 Diabetes', 'E11', 'metabolic',
 '[{"test":"Fasting Glucose","direction":"high","weight":1.0},{"test":"HbA1c","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Fasting Insulin","direction":"high","weight":0.3},{"test":"Triglycerides","direction":"high","weight":0.2},{"test":"HDL Cholesterol","direction":"low","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.7,
 '{"Type 1 Diabetes","Steroid-induced diabetes","LADA"}',
 '{"Kidney function test (eGFR, urine microalbumin)","Eye examination (fundoscopy)","Lipid profile","HbA1c every 3 months"}',
 '{"Low-carb diet","Regular exercise 150min/week","Weight management","Avoid refined sugars"}'),

('Pre-Diabetes', 'R73.03', 'metabolic',
 '[{"test":"Fasting Glucose","direction":"high","weight":1.0},{"test":"HbA1c","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Fasting Insulin","direction":"high","weight":0.3},{"test":"Triglycerides","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.6,
 '{"Type 2 Diabetes","Metabolic Syndrome","Insulin Resistance"}',
 '{"Repeat FBS and HbA1c in 3 months","OGTT if borderline","Lipid profile"}',
 '{"Weight loss 5-7%","Exercise 150min/week","Reduce refined carbohydrates","Mediterranean diet"}'),

('Metabolic Syndrome', 'E88.81', 'metabolic',
 '[{"test":"Triglycerides","direction":"high","weight":1.0},{"test":"Fasting Glucose","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"HDL Cholesterol","direction":"low","weight":0.4},{"test":"Total Cholesterol","direction":"high","weight":0.2},{"test":"LDL Cholesterol","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.6,
 '{"Type 2 Diabetes","Cardiovascular Disease","NAFLD"}',
 '{"Waist circumference measurement","Blood pressure check","Liver function tests","HbA1c"}',
 '{"Weight loss >7%","Regular exercise","Reduce refined carbs and sugars","Limit alcohol"}'),

('Insulin Resistance', 'E88.81', 'metabolic',
 '[{"test":"HOMA-IR","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Fasting Glucose","direction":"high","weight":0.3},{"test":"HbA1c","direction":"high","weight":0.3},{"test":"Triglycerides","direction":"high","weight":0.2},{"test":"HDL Cholesterol","direction":"low","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.5,
 '{"Pre-Diabetes","PCOS","Metabolic Syndrome"}',
 '{"OGTT","Fasting insulin levels","Lipid profile","Liver function tests"}',
 '{"Low glycemic index diet","High-intensity interval training","Weight loss","Adequate sleep"}'),

('Dyslipidemia', 'E78.5', 'metabolic',
 '[{"test":"LDL Cholesterol","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Total Cholesterol","direction":"high","weight":0.3},{"test":"Triglycerides","direction":"high","weight":0.3},{"test":"HDL Cholesterol","direction":"low","weight":0.3},{"test":"VLDL Cholesterol","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.6,
 '{"Familial hypercholesterolemia","Secondary dyslipidemia (hypothyroid, nephrotic)"}',
 '{"Repeat lipid profile fasting","TSH to rule out hypothyroidism","Liver function tests","10-year ASCVD risk"}',
 '{"Reduce saturated fat","Increase fiber intake","Regular aerobic exercise","Omega-3 rich foods"}'),

('Hyperuricemia / Gout Risk', 'E79.0', 'metabolic',
 '[{"test":"Uric Acid","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Creatinine","direction":"high","weight":0.3},{"test":"Triglycerides","direction":"high","weight":0.2},{"test":"Fasting Glucose","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'common', 0.6,
 '{"Gout","CKD with secondary hyperuricemia","Drug-induced hyperuricemia"}',
 '{"24-hour urine uric acid","Kidney function tests","Joint fluid analysis if symptomatic"}',
 '{"Reduce purine-rich foods","Avoid alcohol (especially beer)","Stay well hydrated","Maintain healthy weight"}'),

-- Endocrine
('Hypothyroidism', 'E03.9', 'endocrine',
 '[{"test":"TSH","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Free T4","direction":"low","weight":0.4},{"test":"Free T3","direction":"low","weight":0.2},{"test":"Total Cholesterol","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.7,
 '{"Subclinical hypothyroidism","Sick euthyroid syndrome","Hashimoto thyroiditis"}',
 '{"Anti-TPO antibodies","Thyroid ultrasound","Lipid profile","Repeat TSH in 6-8 weeks"}',
 '{"Adequate iodine intake","Regular exercise","Manage stress","Avoid excessive soy"}'),

('Hyperthyroidism', 'E05.90', 'endocrine',
 '[{"test":"TSH","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"Free T3","direction":"high","weight":0.4},{"test":"Free T4","direction":"high","weight":0.4}]'::jsonb,
 '{}', 'common', 0.7,
 '{"Graves disease","Toxic nodular goiter","Thyroiditis","Drug-induced"}',
 '{"TSH receptor antibodies","Thyroid scan","Thyroid ultrasound","CBC"}',
 '{"Avoid excess iodine","Adequate calcium and vitamin D","Regular bone density check","Manage stress"}'),

('Vitamin D Deficiency', 'E55.9', 'endocrine',
 '[{"test":"Vitamin D (25-OH)","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"Calcium","direction":"low","weight":0.3},{"test":"Alkaline Phosphatase","direction":"high","weight":0.2},{"test":"PTH","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'very_common', 0.7,
 '{"Osteomalacia","Secondary hyperparathyroidism","Osteoporosis"}',
 '{"Calcium levels","PTH levels","DEXA bone density scan","Repeat Vitamin D after supplementation"}',
 '{"Sunlight exposure 15-20 min daily","Vitamin D supplementation","Calcium-rich diet","Weight-bearing exercise"}'),

-- Hematologic
('Iron Deficiency Anemia', 'D50.9', 'hematologic',
 '[{"test":"Hemoglobin","direction":"low","weight":1.0},{"test":"Ferritin","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"Serum Iron","direction":"low","weight":0.3},{"test":"TIBC","direction":"high","weight":0.3},{"test":"MCV","direction":"low","weight":0.3},{"test":"MCH","direction":"low","weight":0.2},{"test":"RDW","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.7,
 '{"Thalassemia trait","Chronic disease anemia","B12 deficiency"}',
 '{"Peripheral blood smear","Stool occult blood","Upper GI endoscopy if male or postmenopausal"}',
 '{"Iron-rich diet (spinach, dates, jaggery)","Vitamin C with meals for iron absorption","Avoid tea/coffee with meals","Cook in iron utensils"}'),

('B12 Deficiency', 'D51.9', 'hematologic',
 '[{"test":"Vitamin B12","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"MCV","direction":"high","weight":0.3},{"test":"Hemoglobin","direction":"low","weight":0.2},{"test":"Homocysteine","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'very_common', 0.7,
 '{"Folate deficiency","Pernicious anemia","Drug-induced (Metformin, PPI)"}',
 '{"Methylmalonic acid","Anti-intrinsic factor antibodies","Peripheral nerve conduction study if neuropathy"}',
 '{"B12 supplementation","Include dairy, eggs, meat in diet","Regular monitoring for vegetarians"}'),

('Thalassemia Trait', 'D56.3', 'hematologic',
 '[{"test":"MCV","direction":"low","weight":1.0},{"test":"RBC Count","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Hemoglobin","direction":"low","weight":0.3},{"test":"MCH","direction":"low","weight":0.3}]'::jsonb,
 '{}', 'common', 0.6,
 '{"Iron deficiency anemia","Chronic disease anemia","Alpha thalassemia"}',
 '{"Hemoglobin electrophoresis (HPLC)","Iron studies","Genetic counseling before marriage/pregnancy"}',
 '{"Folic acid supplementation","Avoid unnecessary iron supplements","Genetic counseling"}'),

('Polycythemia', 'D75.1', 'hematologic',
 '[{"test":"Hemoglobin","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Hematocrit","direction":"high","weight":0.4},{"test":"RBC Count","direction":"high","weight":0.3},{"test":"WBC Count","direction":"high","weight":0.2},{"test":"Platelet Count","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'uncommon', 0.6,
 '{"Polycythemia vera","Secondary polycythemia (smoking, COPD)","Dehydration"}',
 '{"JAK2 mutation testing","Erythropoietin level","Oxygen saturation","Bone marrow biopsy"}',
 '{"Stay hydrated","Avoid smoking","Regular phlebotomy if PV","Low-dose aspirin"}'),

('Thrombocytopenia', 'D69.6', 'hematologic',
 '[{"test":"Platelet Count","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"WBC Count","direction":"low","weight":0.2},{"test":"Hemoglobin","direction":"low","weight":0.2}]'::jsonb,
 '{}', 'common', 0.7,
 '{"ITP","Dengue","Drug-induced","Bone marrow failure","Hypersplenism"}',
 '{"Peripheral blood smear","Dengue serology if febrile","Reticulocyte count","Bone marrow if persistent"}',
 '{"Avoid NSAIDs and aspirin","Avoid contact sports if severe","Report any unusual bleeding"}'),

-- Hepatic
('Non-Alcoholic Fatty Liver Disease (NAFLD)', 'K76.0', 'hepatic',
 '[{"test":"GGT","direction":"high","weight":1.0},{"test":"SGPT (ALT)","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"SGOT (AST)","direction":"high","weight":0.3},{"test":"Triglycerides","direction":"high","weight":0.3},{"test":"Fasting Glucose","direction":"high","weight":0.2},{"test":"Total Bilirubin","direction":"low","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.6,
 '{"Alcoholic liver disease","Viral hepatitis","Drug-induced liver injury"}',
 '{"Liver ultrasound","Fibroscan","Hepatitis B and C serology","Lipid profile"}',
 '{"Weight loss 7-10%","Avoid alcohol completely","Regular exercise","Reduce refined carbs and fructose"}'),

('Hepatitis (Acute)', 'K72.0', 'hepatic',
 '[{"test":"SGPT (ALT)","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"SGOT (AST)","direction":"high","weight":0.4},{"test":"Total Bilirubin","direction":"high","weight":0.3},{"test":"Alkaline Phosphatase","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'common', 0.7,
 '{"Viral hepatitis (A, B, C, E)","Drug-induced","Autoimmune hepatitis","Alcoholic hepatitis"}',
 '{"Hepatitis A, B, C, E serology","Liver ultrasound","PT/INR","Albumin"}',
 '{"Complete rest","Avoid hepatotoxic drugs","Avoid alcohol","Small frequent meals"}'),

('Cholestatic Liver Disease', 'K83.1', 'hepatic',
 '[{"test":"Alkaline Phosphatase","direction":"high","weight":1.0},{"test":"GGT","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Total Bilirubin","direction":"high","weight":0.3},{"test":"Direct Bilirubin","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'uncommon', 0.7,
 '{"Bile duct obstruction","Primary biliary cholangitis","Drug-induced cholestasis"}',
 '{"Liver ultrasound","MRCP","AMA antibodies","Hepatobiliary specialist"}',
 '{"Low-fat diet","Adequate hydration","Avoid hepatotoxic substances"}'),

-- Renal
('Chronic Kidney Disease (Early)', 'N18.9', 'renal',
 '[{"test":"Creatinine","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"BUN","direction":"high","weight":0.3},{"test":"Uric Acid","direction":"high","weight":0.2},{"test":"Potassium","direction":"high","weight":0.2},{"test":"Calcium","direction":"low","weight":0.2}]'::jsonb,
 '{}', 'common', 0.7,
 '{"Acute kidney injury","Pre-renal azotemia (dehydration)","Drug-induced nephrotoxicity"}',
 '{"eGFR calculation","Urine protein:creatinine ratio","Kidney ultrasound","Electrolytes panel"}',
 '{"Control blood pressure <130/80","Limit salt intake","Adequate hydration","Avoid NSAIDs"}'),

-- Cardiac
('High Cardiovascular Risk Profile', 'I25.10', 'cardiac',
 '[{"test":"LDL Cholesterol","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"HDL Cholesterol","direction":"low","weight":0.3},{"test":"Triglycerides","direction":"high","weight":0.3},{"test":"hsCRP","direction":"high","weight":0.3},{"test":"Fasting Glucose","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.7,
 '{"Familial hypercholesterolemia","Secondary dyslipidemia","Metabolic syndrome"}',
 '{"10-year ASCVD risk score","Coronary calcium score","Carotid intima-media thickness","Stress test"}',
 '{"Heart-healthy diet","Regular aerobic exercise","Smoking cessation","Stress management"}'),

-- Infectious
('Dengue Pattern', 'A90', 'infectious',
 '[{"test":"Platelet Count","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"WBC Count","direction":"low","weight":0.4},{"test":"Hematocrit","direction":"high","weight":0.3},{"test":"SGOT (AST)","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'common', 0.6,
 '{"Chikungunya","Malaria","Viral fever","ITP"}',
 '{"Dengue NS1 antigen","Dengue IgM/IgG","Daily platelet count","Hematocrit monitoring"}',
 '{"Maintain hydration (ORS)","Avoid NSAIDs/Aspirin","Rest","Monitor for warning signs"}'),

('Acute Bacterial Infection', 'R78.81', 'infectious',
 '[{"test":"WBC Count","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Neutrophils","direction":"high","weight":0.4},{"test":"ESR","direction":"high","weight":0.3},{"test":"CRP","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'common', 0.6,
 '{"Viral infection","Steroid-induced leukocytosis","Stress response","CML"}',
 '{"Blood culture","Urine culture","Chest X-ray","Procalcitonin"}',
 '{"Complete antibiotic course","Adequate rest","Hydration","Follow up after treatment"}'),

('UTI Pattern', 'N39.0', 'infectious',
 '[{"test":"Urine Pus Cells","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Urine Nitrite","direction":"high","weight":0.4},{"test":"Urine Leukocyte Esterase","direction":"high","weight":0.3},{"test":"Urine Bacteria","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'very_common', 0.6,
 '{"Vaginitis","Interstitial cystitis","STI","Kidney stones"}',
 '{"Urine culture and sensitivity","Kidney ultrasound if recurrent","Blood sugar check"}',
 '{"Drink plenty of water","Urinate frequently","Proper hygiene","Cranberry supplements"}'),

-- Autoimmune
('Hashimoto Thyroiditis', 'E06.3', 'autoimmune',
 '[{"test":"Anti-TPO Antibodies","direction":"high","weight":1.0},{"test":"TSH","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Free T4","direction":"low","weight":0.3},{"test":"Anti-Thyroglobulin Antibodies","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'common', 0.7,
 '{"Non-autoimmune hypothyroidism","Subacute thyroiditis","Drug-induced hypothyroidism"}',
 '{"Thyroid ultrasound","Repeat TSH in 6-8 weeks","Screen for other autoimmune conditions"}',
 '{"Selenium supplementation (200mcg)","Gluten-free diet trial","Stress management","Regular thyroid monitoring"}'),

-- Additional metabolic/nutritional
('Hyponatremia', 'E87.1', 'metabolic',
 '[{"test":"Sodium","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"Potassium","direction":"any_abnormal","weight":0.2},{"test":"Creatinine","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'common', 0.7,
 '{"SIADH","Drug-induced (diuretics, SSRIs)","Adrenal insufficiency","Psychogenic polydipsia"}',
 '{"Serum osmolality","Urine sodium","Urine osmolality","Cortisol if adrenal insufficiency suspected"}',
 '{"Fluid restriction if dilutional","Review medications","Adequate salt intake"}'),

('Hyperkalemia', 'E87.5', 'metabolic',
 '[{"test":"Potassium","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Creatinine","direction":"high","weight":0.3},{"test":"BUN","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'common', 0.7,
 '{"Pseudohyperkalemia (hemolyzed sample)","CKD","Drug-induced (ACE/ARB, K-sparing diuretics)","Addison disease"}',
 '{"Repeat potassium (confirm not hemolyzed)","ECG immediately","Renal function tests","Review medications"}',
 '{"Low potassium diet","Avoid potassium supplements","Review ACE/ARB dosing"}'),

('Severe Anemia', 'D64.9', 'hematologic',
 '[{"test":"Hemoglobin","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"Hematocrit","direction":"low","weight":0.3},{"test":"RBC Count","direction":"low","weight":0.3}]'::jsonb,
 '{}', 'common', 0.8,
 '{"Iron deficiency","B12/folate deficiency","Hemolytic anemia","Bone marrow failure","Chronic disease"}',
 '{"Peripheral blood smear","Reticulocyte count","Iron studies","B12 and folate levels","LDH and haptoglobin"}',
 '{"Iron-rich diet","B12 supplementation if vegetarian","Avoid blood loss triggers","Regular monitoring"}');


-- ============================================================
-- TABLE 3: causal_chains
-- Adapted: test_name→test in steps JSONB, clinical_significance→clinical_explanation,
--   added recommended_action, mapped categories to valid CHECK values
-- ============================================================
INSERT INTO causal_chains (chain_name, category, trigger_test, trigger_direction, steps, clinical_explanation, recommended_action) VALUES

('Insulin Resistance → Diabetes Cascade', 'metabolic', 'HOMA-IR', 'high',
 '[{"test":"HOMA-IR","expected_direction":"high","explanation":"Elevated insulin resistance index indicates pancreas is compensating"},{"test":"Triglycerides","expected_direction":"high","explanation":"Insulin resistance drives hepatic triglyceride production"},{"test":"HDL Cholesterol","expected_direction":"low","explanation":"TG-HDL inverse relationship in insulin resistance"},{"test":"Fasting Glucose","expected_direction":"high","explanation":"Pancreas can no longer compensate - glucose rises"},{"test":"HbA1c","expected_direction":"high","explanation":"Chronic hyperglycemia reflected in HbA1c"}]'::jsonb,
 'Classic metabolic cascade: insulin resistance → dyslipidemia → pre-diabetes → diabetes. Lifestyle intervention at any stage can slow or reverse progression.',
 'Lifestyle changes: low-carb diet, exercise 150min/week, weight loss 5-7%. Consider Metformin if BMI >35.'),

('Diabetes → Kidney Damage Cascade', 'cascade', 'HbA1c', 'high',
 '[{"test":"HbA1c","expected_direction":"high","explanation":"Chronic hyperglycemia damages renal microvasculature"},{"test":"Urine Microalbumin","expected_direction":"high","explanation":"Early kidney damage leaks small amounts of albumin"},{"test":"Urine Protein","expected_direction":"high","explanation":"Progressive damage causes frank proteinuria"},{"test":"Creatinine","expected_direction":"high","explanation":"Renal filtration declining"},{"test":"BUN","expected_direction":"high","explanation":"Kidney function deteriorating"}]'::jsonb,
 'Diabetic nephropathy progression. Tight glucose and BP control can significantly slow progression. ACE inhibitors/ARBs are renoprotective.',
 'Target HbA1c <7%, BP <130/80. Start ACE inhibitor/ARB at first sign of microalbuminuria.'),

('Metabolic Syndrome → Fatty Liver Cascade', 'metabolic', 'Triglycerides', 'high',
 '[{"test":"Triglycerides","expected_direction":"high","explanation":"Excess triglycerides drive hepatic fat accumulation"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"Liver inflammation from fat accumulation (NAFLD)"},{"test":"GGT","expected_direction":"high","explanation":"Hepatocyte damage and bile duct stress"},{"test":"SGOT (AST)","expected_direction":"high","explanation":"Progressive liver damage (NASH)"}]'::jsonb,
 'Fatty liver cascade from metabolic syndrome. NAFLD is the hepatic manifestation of metabolic syndrome. Weight loss of 7-10% can reverse early fatty liver.',
 'Weight loss 7-10%, reduce refined carbs and fructose, increase exercise, avoid alcohol.'),

('Hypothyroidism → Metabolic Effects', 'cascade', 'TSH', 'high',
 '[{"test":"TSH","expected_direction":"high","explanation":"Thyroid underproduction detected by pituitary"},{"test":"Free T4","expected_direction":"low","explanation":"Reduced thyroid hormone output"},{"test":"Total Cholesterol","expected_direction":"high","explanation":"Thyroid hormone needed for cholesterol metabolism"},{"test":"LDL Cholesterol","expected_direction":"high","explanation":"Reduced LDL receptor expression"},{"test":"Triglycerides","expected_direction":"high","explanation":"Impaired lipid clearance"}]'::jsonb,
 'Hypothyroidism causes dyslipidemia. Cholesterol often normalizes with thyroid hormone replacement without needing statins.',
 'Start Levothyroxine replacement. Recheck lipids after TSH normalizes before adding statin.'),

('Iron Deficiency Progression', 'progression', 'Ferritin', 'low',
 '[{"test":"Ferritin","expected_direction":"low","explanation":"Iron stores depleted first (latent deficiency)"},{"test":"Serum Iron","expected_direction":"low","explanation":"Circulating iron drops"},{"test":"TIBC","expected_direction":"high","explanation":"Body upregulates iron transport capacity"},{"test":"MCV","expected_direction":"low","explanation":"Red cells become small (microcytic)"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Frank anemia develops"},{"test":"RDW","expected_direction":"high","explanation":"Mixed old and new small red cells increase variation"}]'::jsonb,
 'Iron depletion follows a predictable sequence: stores → transport → cell size → anemia. Early detection (low ferritin with normal Hb) allows prevention.',
 'Oral iron supplementation (ferrous sulfate 200mg with vitamin C). Investigate cause: dietary, menstrual, GI blood loss.'),

('B12 Deficiency Cascade', 'progression', 'Vitamin B12', 'low',
 '[{"test":"Vitamin B12","expected_direction":"low","explanation":"B12 stores depleted (dietary or absorption issue)"},{"test":"Homocysteine","expected_direction":"high","explanation":"B12-dependent methylation impaired"},{"test":"MCV","expected_direction":"high","explanation":"Red cells become large (megaloblastic)"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Megaloblastic anemia develops"}]'::jsonb,
 'B12 deficiency causes megaloblastic anemia and neuropathy. Very common in Indian vegetarians. Elevated homocysteine is cardiovascular risk factor.',
 'Methylcobalamin 1000mcg daily oral or weekly IM injections. Include dairy, eggs in diet. Monitor MCV and homocysteine.'),

('Metformin → B12 Depletion', 'cascade', 'Vitamin B12', 'low',
 '[{"test":"Vitamin B12","expected_direction":"low","explanation":"Metformin impairs B12 absorption in ileum"},{"test":"Homocysteine","expected_direction":"high","explanation":"B12-dependent pathway impaired"},{"test":"MCV","expected_direction":"high","explanation":"Red cells enlarge as B12 falls"}]'::jsonb,
 'Metformin depletes B12 in 10-30% of long-term users. Annual B12 monitoring recommended. Supplementation reverses the deficiency.',
 'Supplement with Methylcobalamin 1000mcg daily. Monitor B12 annually while on Metformin.'),

('CKD → Secondary Effects', 'cascade', 'Creatinine', 'high',
 '[{"test":"Creatinine","expected_direction":"high","explanation":"Declining renal filtration"},{"test":"BUN","expected_direction":"high","explanation":"Urea accumulation"},{"test":"Potassium","expected_direction":"high","explanation":"Reduced potassium excretion"},{"test":"Calcium","expected_direction":"low","explanation":"Reduced vitamin D activation"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Reduced erythropoietin production"}]'::jsonb,
 'CKD causes cascade of metabolic derangements. Electrolyte management, anemia treatment, and bone mineral disease prevention are key.',
 'Nephrology referral. Monitor electrolytes, Hb, calcium, phosphorus regularly. ACE/ARB for proteinuria.'),

('Alcoholic/Non-Alcoholic Liver Progression', 'progression', 'GGT', 'high',
 '[{"test":"GGT","expected_direction":"high","explanation":"Early marker of hepatic stress"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"Hepatocyte inflammation"},{"test":"SGOT (AST)","expected_direction":"high","explanation":"When AST:ALT >2, suggests alcoholic hepatitis or advanced fibrosis"},{"test":"Alkaline Phosphatase","expected_direction":"high","explanation":"Bile duct involvement indicates advancing disease"},{"test":"Albumin","expected_direction":"low","explanation":"Synthetic liver function declining"},{"test":"Total Bilirubin","expected_direction":"high","explanation":"Liver unable to conjugate bilirubin"}]'::jsonb,
 'Liver disease progression from inflammation to fibrosis to synthetic failure. Early stages are reversible with lifestyle changes.',
 'Avoid alcohol completely. Weight loss if overweight. Hepatologist referral. Fibroscan for fibrosis staging.'),

('Chronic Inflammation Cascade', 'cascade', 'CRP', 'high',
 '[{"test":"CRP","expected_direction":"high","explanation":"Acute phase protein elevated indicating systemic inflammation"},{"test":"ESR","expected_direction":"high","explanation":"Non-specific inflammation marker elevated"},{"test":"Ferritin","expected_direction":"high","explanation":"Ferritin rises as acute phase reactant (not true iron overload)"},{"test":"Albumin","expected_direction":"low","explanation":"Negative acute phase protein decreases"}]'::jsonb,
 'Chronic inflammation pattern. Elevated ferritin in this context is inflammatory, not iron overload. Identify and treat underlying cause.',
 'Investigate source of inflammation: autoimmune workup, infection screening, malignancy screening as appropriate.');


-- ============================================================
-- TABLE 4: drug_lab_interactions
-- Adapted: severity→magnitude, description→mechanism, clinical_action→clinical_note
-- ============================================================
INSERT INTO drug_lab_interactions (drug_salt, affected_test, effect_direction, magnitude, mechanism, clinical_note, common_brands) VALUES
-- Metformin
('Metformin', 'Vitamin B12', 'decrease', 'moderate', 'Metformin impairs B12 absorption in the ileum in 10-30% of long-term users', 'Check B12 annually. Supplement with 1000mcg methylcobalamin if low.', '{"Glycomet","Glucophage","Glycomet GP"}'),
('Metformin', 'Folic Acid', 'decrease', 'minimal', 'Metformin may reduce folate absorption', 'Consider folate supplementation, especially if planning pregnancy.', '{"Glycomet","Glucophage"}'),
('Metformin', 'Lactic Acid', 'increase', 'significant', 'Rare but potentially fatal lactic acidosis, especially in renal impairment', 'Stop Metformin if creatinine >1.5 (M) or >1.4 (F). Avoid before contrast dye.', '{"Glycomet","Glucophage","Glycomet GP"}'),

-- Statins
('Atorvastatin', 'SGPT (ALT)', 'increase', 'moderate', 'Statins can cause hepatocyte stress with enzyme leakage', 'Mild elevation (<3x ULN) usually acceptable. Monitor. Stop if >3x with symptoms.', '{"Atorva","Lipitor","Atorlip"}'),
('Atorvastatin', 'SGOT (AST)', 'increase', 'moderate', 'AST elevation often accompanies ALT elevation with statins', 'Monitor liver enzymes at baseline and as clinically indicated.', '{"Atorva","Lipitor","Atorlip"}'),
('Atorvastatin', 'CPK (CK)', 'increase', 'significant', 'Statin-induced myopathy can range from myalgia to rhabdomyolysis', 'Check CK if muscle pain/weakness. Stop statin if CK >10x ULN.', '{"Atorva","Lipitor"}'),
('Atorvastatin', 'HbA1c', 'increase', 'minimal', 'Statins can slightly increase blood glucose and HbA1c', 'Monitor glucose in diabetics. Cardiovascular benefit outweighs small glucose rise.', '{"Atorva","Lipitor"}'),
('Rosuvastatin', 'SGPT (ALT)', 'increase', 'moderate', 'Similar hepatic effects as atorvastatin', 'Monitor liver enzymes. Stop if persistent significant elevation.', '{"Rosuvas","Crestor","Rozavel"}'),
('Rosuvastatin', 'CPK (CK)', 'increase', 'significant', 'Myopathy risk, higher at higher doses (especially 40mg)', 'Start at lower dose. Monitor for muscle symptoms.', '{"Rosuvas","Crestor","Rozavel"}'),

-- ACE Inhibitors
('Ramipril', 'Potassium', 'increase', 'moderate', 'ACE inhibitors reduce aldosterone causing potassium retention', 'Monitor potassium, especially with renal impairment or potassium supplements.', '{"Cardace","Ramipril"}'),
('Ramipril', 'Creatinine', 'increase', 'moderate', 'Initial rise up to 30% from baseline is acceptable and expected', 'Mild initial creatinine rise is normal. Concern if >30% rise or progressive.', '{"Cardace"}'),
('Enalapril', 'Potassium', 'increase', 'moderate', 'Same mechanism as Ramipril - aldosterone suppression', 'Monitor K+ levels, avoid potassium supplements unless directed.', '{"Envas","Enalapril"}'),

-- ARBs
('Losartan', 'Potassium', 'increase', 'moderate', 'ARBs also reduce aldosterone, similar to ACE inhibitors', 'Monitor potassium regularly. Avoid K+ supplements.', '{"Losar","Losacar","Repace"}'),
('Telmisartan', 'Potassium', 'increase', 'moderate', 'Potassium retention via RAAS inhibition', 'Regular electrolyte monitoring recommended.', '{"Telma","Telmikind","Telvas"}'),
('Losartan', 'Uric Acid', 'decrease', 'minimal', 'Losartan uniquely has uricosuric properties among ARBs', 'May be preferred ARB in patients with hyperuricemia/gout.', '{"Losar","Losacar","Repace"}'),

-- Diuretics
('Hydrochlorothiazide', 'Potassium', 'decrease', 'moderate', 'Thiazides increase renal potassium excretion', 'Monitor K+. May need potassium supplement or potassium-sparing diuretic.', '{"Aquazide","Hydrochlorothiazide"}'),
('Hydrochlorothiazide', 'Sodium', 'decrease', 'moderate', 'Can cause significant hyponatremia, especially in elderly', 'Check sodium within 1-2 weeks of starting. Monitor in elderly.', '{"Aquazide"}'),
('Hydrochlorothiazide', 'Uric Acid', 'increase', 'moderate', 'Reduced uric acid excretion can precipitate gout', 'Monitor uric acid. May need allopurinol if gout develops.', '{"Aquazide"}'),
('Hydrochlorothiazide', 'Fasting Glucose', 'increase', 'minimal', 'Hypokalemia impairs insulin secretion causing glucose rise', 'Monitor glucose in diabetics. Potassium replacement may help.', '{"Aquazide"}'),
('Furosemide', 'Potassium', 'decrease', 'significant', 'Loop diuretics cause significant potassium wasting', 'Aggressive potassium monitoring and supplementation often needed.', '{"Lasix","Frusenex"}'),
('Furosemide', 'Sodium', 'decrease', 'moderate', 'Can cause severe hyponatremia', 'Monitor electrolytes frequently.', '{"Lasix","Frusenex"}'),
('Furosemide', 'Magnesium', 'decrease', 'moderate', 'Loop diuretics also deplete magnesium', 'Check magnesium if muscle cramps or cardiac rhythm issues.', '{"Lasix","Frusenex"}'),

-- PPIs
('Omeprazole', 'Vitamin B12', 'decrease', 'moderate', 'PPIs reduce gastric acid needed for B12 release from food proteins', 'Check B12 if on PPI >1 year. Consider supplementation.', '{"Omez","Ocid"}'),
('Omeprazole', 'Magnesium', 'decrease', 'moderate', 'Long-term PPIs can cause hypomagnesemia via altered gut absorption', 'Check magnesium periodically. May need supplementation.', '{"Omez","Ocid"}'),
('Omeprazole', 'Serum Iron', 'decrease', 'minimal', 'Reduced gastric acid impairs non-heme iron absorption', 'Monitor iron studies if on long-term PPI with anemia.', '{"Omez","Ocid"}'),
('Pantoprazole', 'Vitamin B12', 'decrease', 'moderate', 'Same mechanism as omeprazole', 'Annual B12 monitoring in long-term users.', '{"Pan 40","Pantop","Nexpro"}'),
('Pantoprazole', 'Magnesium', 'decrease', 'moderate', 'Class effect of all PPIs', 'Check magnesium if on PPI >1 year.', '{"Pan 40","Pantop","Nexpro"}'),

-- Thyroid
('Levothyroxine', 'TSH', 'decrease', 'moderate', 'Expected therapeutic effect - TSH should normalize', 'Target TSH 0.5-2.5 mIU/L on replacement. Check every 6-8 weeks until stable.', '{"Thyronorm","Eltroxin","Thyrox"}'),

-- Corticosteroids
('Prednisolone', 'Fasting Glucose', 'increase', 'moderate', 'Steroids increase gluconeogenesis and cause insulin resistance', 'Monitor glucose. May need diabetes medication adjustment during steroid course.', '{"Wysolone","Prednisolone"}'),
('Prednisolone', 'WBC Count', 'increase', 'minimal', 'Steroids cause demargination of neutrophils - false elevated WBC', 'WBC elevation on steroids is expected. Do not treat as infection without other signs.', '{"Wysolone","Prednisolone"}'),
('Prednisolone', 'Potassium', 'decrease', 'moderate', 'Mineralocorticoid effect causes potassium wasting', 'Monitor K+ during prolonged steroid courses.', '{"Wysolone"}'),
('Prednisolone', 'Calcium', 'decrease', 'moderate', 'Steroids reduce calcium absorption and increase excretion', 'Supplement calcium + Vitamin D during prolonged steroid use.', '{"Wysolone"}'),

-- Anticoagulants
('Warfarin', 'INR', 'increase', 'significant', 'Expected therapeutic effect - INR should be in target range', 'Target INR 2.0-3.0 for most indications. Regular monitoring essential.', '{"Warf","Acitrom"}'),

-- Aspirin
('Aspirin', 'Uric Acid', 'variable', 'minimal', 'Low-dose aspirin reduces uric acid excretion; high-dose increases it', 'Low-dose aspirin may worsen gout. Consider allopurinol if needed.', '{"Ecosprin","Disprin","Aspirin"}'),

-- Anti-TB
('Isoniazid', 'SGPT (ALT)', 'increase', 'significant', 'Isoniazid hepatotoxicity is common, especially with rifampicin', 'Monitor LFTs monthly during first 3 months. Stop if ALT >5x ULN or >3x with symptoms.', '{"INH","Isokin"}'),
('Rifampicin', 'SGPT (ALT)', 'increase', 'significant', 'Rifampicin hepatotoxicity synergistic with isoniazid', 'Monitor LFTs. Direct and indirect bilirubin elevation common.', '{"R-Cinex","Rifampicin"}'),
('Rifampicin', 'Total Bilirubin', 'increase', 'moderate', 'Rifampicin competes for bilirubin excretion', 'Mild isolated bilirubin rise is expected. Concern if with ALT elevation.', '{"R-Cinex","Rifampicin"}'),

-- SSRIs
('Escitalopram', 'Sodium', 'decrease', 'moderate', 'SSRIs can cause SIADH leading to hyponatremia', 'Check sodium within 2 weeks of starting, especially in elderly.', '{"Nexito","Cipralex","S-Citadep"}'),
('Sertraline', 'Sodium', 'decrease', 'moderate', 'Same SIADH mechanism as escitalopram', 'Monitor sodium, especially in elderly taking diuretics.', '{"Daxid","Serlift","Sertraline"}'),

-- Antiepileptics
('Phenytoin', 'Vitamin D (25-OH)', 'decrease', 'moderate', 'Phenytoin increases vitamin D catabolism via CYP induction', 'Monitor vitamin D and bone density. Supplement as needed.', '{"Eptoin","Dilantin"}'),
('Valproate', 'Platelet Count', 'decrease', 'moderate', 'Valproate can cause dose-dependent thrombocytopenia', 'Monitor CBC regularly. May need dose reduction if significant.', '{"Encorate","Valparin","Depakote"}'),
('Valproate', 'SGPT (ALT)', 'increase', 'significant', 'Hepatotoxicity is a serious risk, especially in children under 2', 'Monitor liver enzymes. Stop if symptomatic hepatitis develops.', '{"Encorate","Valparin"}'),

-- Iron Supplements
('Ferrous Sulfate', 'Ferritin', 'increase', 'minimal', 'Expected therapeutic response to iron supplementation', 'Recheck ferritin after 3 months. Target Ferritin >50 ng/mL.', '{"Orofer","Autrin","Dexorange"}'),
('Ferrous Sulfate', 'Hemoglobin', 'increase', 'minimal', 'Expected therapeutic response', 'Hb should rise 1-2 g/dL per month with adequate iron repletion.', '{"Orofer","Autrin","Dexorange"}'),

-- Allopurinol
('Allopurinol', 'Uric Acid', 'decrease', 'moderate', 'Expected therapeutic effect - xanthine oxidase inhibition', 'Target uric acid <6 mg/dL. Initial flare prophylaxis with colchicine needed.', '{"Zyloric","Allopurinol"}');


-- ============================================================
-- TABLE 5: reversibility_staging
-- Adapted: condition_name→condition, added key_monitoring_tests, added reversal_evidence,
--   adapted stage JSONB format: stage_number→stage, stage_name→name,
--   criteria as Record<string,string>, added time_to_reverse, action→interventions(array)
-- ============================================================
INSERT INTO reversibility_staging (condition, stages, key_monitoring_tests, reversal_evidence) VALUES

('Insulin Resistance → Diabetes', '[
  {"stage":1,"name":"Normal","criteria":{"Fasting Glucose":"<100 mg/dL","HbA1c":"<5.7%"},"reversibility":"not_applicable","time_to_reverse":"N/A","interventions":["Maintain healthy lifestyle","Annual screening if risk factors present"]},
  {"stage":2,"name":"Insulin Resistance","criteria":{"HOMA-IR":">2.5","Fasting Glucose":"Normal or borderline","Triglycerides":"Elevated"},"reversibility":"fully_reversible","time_to_reverse":"3-6 months with lifestyle changes","interventions":["Low-carb diet","Exercise 150min/week","Weight loss 5-7%","Consider Metformin if BMI >35"]},
  {"stage":3,"name":"Pre-Diabetes","criteria":{"Fasting Glucose":"100-125 mg/dL","HbA1c":"5.7-6.4%"},"reversibility":"mostly_reversible","time_to_reverse":"6-12 months with intensive intervention","interventions":["Intensive lifestyle intervention","Consider Metformin","Up to 58% can revert to normal","Diabetes Prevention Program"]},
  {"stage":4,"name":"Early Diabetes","criteria":{"Fasting Glucose":">126 mg/dL","HbA1c":"6.5-7.5%"},"reversibility":"partially_reversible","time_to_reverse":"Remission possible in first 5 years with >15kg weight loss","interventions":["Medication (Metformin first-line)","Lifestyle changes","Target HbA1c <7%","Monitor for complications"]},
  {"stage":5,"name":"Established Diabetes","criteria":{"HbA1c":">7.5%"},"reversibility":"manageable","time_to_reverse":"Ongoing management required","interventions":["Optimize medication regimen","Monitor kidneys, eyes, nerves","Prevent progression","Consider insulin if needed"]}
]'::jsonb,
 '{"Fasting Glucose","HbA1c","HOMA-IR","Fasting Insulin","Triglycerides"}',
 'Diabetes Prevention Program showed 58% reduction in diabetes with lifestyle intervention. Early intervention at insulin resistance stage is most effective.'),

('Fatty Liver Disease Progression', '[
  {"stage":1,"name":"Simple Steatosis (NAFLD)","criteria":{"GGT":"Elevated","SGPT (ALT)":"Mildly elevated","Total Bilirubin":"Normal"},"reversibility":"fully_reversible","time_to_reverse":"3-6 months with lifestyle changes","interventions":["Weight loss 7-10%","Exercise regularly","Avoid alcohol","Reduce refined carbs and fructose"]},
  {"stage":2,"name":"Steatohepatitis (NASH)","criteria":{"SGPT (ALT)":">2x ULN","GGT":"Elevated","SGOT (AST)":"Elevated"},"reversibility":"mostly_reversible","time_to_reverse":"6-12 months with aggressive management","interventions":["Aggressive weight management","Vitamin E if non-diabetic","Consider pioglitazone","Hepatologist referral"]},
  {"stage":3,"name":"Fibrosis","criteria":{"SGOT (AST)":"AST:ALT ratio increasing","Albumin":"Low","Total Bilirubin":"Possibly elevated"},"reversibility":"partially_reversible","time_to_reverse":"Years with sustained management","interventions":["Hepatologist referral","Fibroscan for staging","Avoid ALL hepatotoxins","Liver transplant evaluation if advanced"]},
  {"stage":4,"name":"Cirrhosis","criteria":{"Albumin":"Low","Total Bilirubin":"Elevated","Platelet Count":"Low"},"reversibility":"irreversible","time_to_reverse":"Irreversible - manage complications","interventions":["Liver transplant evaluation","Variceal screening","HCC surveillance every 6 months","Manage complications"]}
]'::jsonb,
 '{"SGPT (ALT)","SGOT (AST)","GGT","Albumin","Total Bilirubin"}',
 'Weight loss of 7-10% reverses simple steatosis in most patients. Even NASH can improve with sustained lifestyle changes.'),

('Iron Deficiency Progression', '[
  {"stage":1,"name":"Iron Depletion (Latent)","criteria":{"Ferritin":"<30 ng/mL","Hemoglobin":"Normal","MCV":"Normal"},"reversibility":"fully_reversible","time_to_reverse":"1-2 months with supplementation","interventions":["Oral iron supplementation","Investigate cause (dietary, menstrual, GI)","Ferritin should rise within 1-2 months"]},
  {"stage":2,"name":"Iron-Deficient Erythropoiesis","criteria":{"Ferritin":"<15 ng/mL","Serum Iron":"Low","TIBC":"High","Hemoglobin":"Low-normal"},"reversibility":"fully_reversible","time_to_reverse":"2-3 months with iron replacement","interventions":["Iron supplementation more urgently needed","Check for GI blood loss if no obvious cause","Vitamin C to enhance absorption"]},
  {"stage":3,"name":"Iron Deficiency Anemia","criteria":{"Hemoglobin":"<12 (F) or <13 (M)","Ferritin":"<15 ng/mL","MCV":"Low","RDW":"High"},"reversibility":"fully_reversible","time_to_reverse":"4-8 weeks for Hb to rise","interventions":["Oral or IV iron","Investigate cause: menorrhagia, GI bleeding, celiac disease","Recheck Hb in 4-8 weeks"]},
  {"stage":4,"name":"Severe Iron Deficiency Anemia","criteria":{"Hemoglobin":"<7 g/dL","Ferritin":"Very low"},"reversibility":"fully_reversible","time_to_reverse":"Days to weeks with transfusion + IV iron","interventions":["May need blood transfusion","IV iron preferred","Urgent GI workup to rule out bleeding source"]}
]'::jsonb,
 '{"Hemoglobin","Ferritin","Serum Iron","TIBC","MCV","RDW","Transferrin Saturation"}',
 'Iron deficiency is fully reversible at all stages with appropriate supplementation and treatment of underlying cause.'),

('Vitamin D Status', '[
  {"stage":1,"name":"Optimal","criteria":{"Vitamin D (25-OH)":"30-100 ng/mL"},"reversibility":"not_applicable","time_to_reverse":"N/A","interventions":["Maintain with 1000-2000 IU daily or 60,000 IU monthly","Sun exposure 15-20 min daily"]},
  {"stage":2,"name":"Insufficiency","criteria":{"Vitamin D (25-OH)":"20-29 ng/mL"},"reversibility":"fully_reversible","time_to_reverse":"8-12 weeks with supplementation","interventions":["60,000 IU weekly for 8 weeks","Then monthly maintenance","Check after 3 months"]},
  {"stage":3,"name":"Deficiency","criteria":{"Vitamin D (25-OH)":"10-19 ng/mL"},"reversibility":"fully_reversible","time_to_reverse":"8-12 weeks with high-dose supplementation","interventions":["60,000 IU weekly for 8-12 weeks","Add calcium 500mg","Recheck after 3 months"]},
  {"stage":4,"name":"Severe Deficiency","criteria":{"Vitamin D (25-OH)":"<10 ng/mL"},"reversibility":"fully_reversible","time_to_reverse":"3-6 months with aggressive supplementation","interventions":["Aggressive supplementation","Check PTH and Calcium","May need IM injection if absorption issues","Monitor closely"]}
]'::jsonb,
 '{"Vitamin D (25-OH)","Calcium","PTH","Alkaline Phosphatase"}',
 'Vitamin D deficiency is fully reversible with appropriate supplementation. Extremely common in India despite tropical climate.'),

('B12 Deficiency Staging', '[
  {"stage":1,"name":"Normal","criteria":{"Vitamin B12":">400 pg/mL"},"reversibility":"not_applicable","time_to_reverse":"N/A","interventions":["No action needed","Vegetarians should supplement prophylactically"]},
  {"stage":2,"name":"Subclinical Deficiency","criteria":{"Vitamin B12":"200-400 pg/mL"},"reversibility":"fully_reversible","time_to_reverse":"1-3 months with supplementation","interventions":["Oral methylcobalamin 1000mcg daily","Very common in Indian vegetarians"]},
  {"stage":3,"name":"Clinical Deficiency","criteria":{"Vitamin B12":"<200 pg/mL","MCV":"High"},"reversibility":"mostly_reversible","time_to_reverse":"3-6 months for hematologic recovery","interventions":["B12 injections 1000mcg IM weekly x 4, then monthly","Or high-dose oral","Check MMA for confirmation"]},
  {"stage":4,"name":"Severe Deficiency with Neuropathy","criteria":{"Vitamin B12":"<100 pg/mL"},"reversibility":"partially_reversible","time_to_reverse":"Neurological damage may be partially irreversible","interventions":["Urgent B12 injections","Neurological damage may be partially irreversible","Longer treatment course needed"]}
]'::jsonb,
 '{"Vitamin B12","MCV","Homocysteine","Hemoglobin"}',
 'B12 deficiency is reversible for hematologic manifestations. Neurological damage (neuropathy) may be only partially reversible if treatment is delayed.'),

('Chronic Kidney Disease', '[
  {"stage":1,"name":"CKD Stage 1","criteria":{"Creatinine":"Normal","Urine Protein":"Present"},"reversibility":"fully_reversible","time_to_reverse":"Reversible with BP and glucose control","interventions":["Control blood pressure and blood sugar","ACE inhibitor/ARB for proteinuria","Monitor every 6 months"]},
  {"stage":2,"name":"CKD Stage 2","criteria":{"Creatinine":"Mildly elevated"},"reversibility":"mostly_reversible","time_to_reverse":"Slowing progression with treatment","interventions":["Aggressive BP control (<130/80)","Avoid nephrotoxins (NSAIDs, contrast dye)","Monitor every 3-6 months"]},
  {"stage":3,"name":"CKD Stage 3","criteria":{"Creatinine":"Moderately elevated","Potassium":"May be elevated"},"reversibility":"partially_reversible","time_to_reverse":"Focus on slowing progression","interventions":["Nephrologist referral","Dietary protein restriction","Phosphate binders if needed","Avoid potassium-rich foods"]},
  {"stage":4,"name":"CKD Stage 4-5","criteria":{"Creatinine":"Significantly elevated","BUN":"High","Hemoglobin":"Low"},"reversibility":"irreversible","time_to_reverse":"Irreversible - requires RRT","interventions":["Dialysis planning","Transplant evaluation","Manage anemia, bone disease, electrolytes"]}
]'::jsonb,
 '{"Creatinine","BUN","Potassium","Calcium","Hemoglobin","Urine Protein"}',
 'CKD stages 1-2 are potentially reversible with aggressive BP and glucose control. Stages 3+ focus on slowing progression.'),

('Thyroid Disease Staging', '[
  {"stage":1,"name":"Euthyroid with Antibodies","criteria":{"TSH":"Normal","Anti-TPO Antibodies":"Elevated"},"reversibility":"monitoring","time_to_reverse":"2-4% progress to hypothyroidism annually","interventions":["Monitor TSH every 6-12 months","Selenium supplementation may help"]},
  {"stage":2,"name":"Subclinical Hypothyroidism","criteria":{"TSH":"5-10 mIU/L","Free T4":"Normal"},"reversibility":"variable","time_to_reverse":"May resolve spontaneously or progress","interventions":["Treat if TSH >10","Treat if symptomatic or anti-TPO positive","Treat if pregnant/planning pregnancy"]},
  {"stage":3,"name":"Overt Hypothyroidism","criteria":{"TSH":">10 mIU/L","Free T4":"Low"},"reversibility":"manageable","time_to_reverse":"TSH normalizes in 6-8 weeks with treatment","interventions":["Levothyroxine 1.6mcg/kg/day","Recheck TSH in 6-8 weeks","Lifelong treatment usually needed"]}
]'::jsonb,
 '{"TSH","Free T4","Free T3","Anti-TPO Antibodies"}',
 'Autoimmune thyroid disease (Hashimoto) is the most common cause of hypothyroidism. Manageable with lifelong levothyroxine replacement.'),

('Dyslipidemia Risk Staging', '[
  {"stage":1,"name":"Borderline Risk","criteria":{"LDL Cholesterol":"130-159 mg/dL"},"reversibility":"fully_reversible","time_to_reverse":"3-6 months with lifestyle changes","interventions":["Diet modification (reduce saturated fat, increase fiber)","Exercise regularly","Weight management","Recheck in 3-6 months"]},
  {"stage":2,"name":"Moderate Risk","criteria":{"LDL Cholesterol":"160-189 mg/dL","Triglycerides":"Elevated"},"reversibility":"manageable","time_to_reverse":"Ongoing management needed","interventions":["Lifestyle changes + consider statin therapy","10-year ASCVD risk assessment","Target LDL <100 if diabetic"]},
  {"stage":3,"name":"High Risk","criteria":{"LDL Cholesterol":">190 mg/dL"},"reversibility":"manageable","time_to_reverse":"Ongoing statin therapy required","interventions":["High-intensity statin (Atorvastatin 40-80mg or Rosuvastatin 20-40mg)","LDL target <70","Consider Ezetimibe if needed"]}
]'::jsonb,
 '{"LDL Cholesterol","Total Cholesterol","Triglycerides","HDL Cholesterol","VLDL Cholesterol"}',
 'Lifestyle changes can reduce LDL by 10-15%. Statins reduce LDL by 30-50%. Combination therapy for high-risk patients.');
