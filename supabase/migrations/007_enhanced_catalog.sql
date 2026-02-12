-- ============================================================
-- 007_enhanced_catalog.sql
-- Enhanced Test Catalog: Expanded status flags, ~55 new tests,
-- conditional personalized targets, and status reprocessing
-- Run AFTER 006_manual_entries.sql
-- ============================================================

-- ============================================================
-- PART 1: SCHEMA CHANGES
-- ============================================================

-- 1A. Drop and recreate status_flag CHECK constraint to allow new statuses
ALTER TABLE medical_record_results DROP CONSTRAINT IF EXISTS medical_record_results_status_flag_check;
ALTER TABLE medical_record_results ADD CONSTRAINT medical_record_results_status_flag_check
  CHECK (status_flag IN (
    'normal', 'low', 'high', 'critical_low', 'critical_high',
    'borderline_low', 'borderline_high', 'unknown'
  ));

-- 1B. Add conditional_targets JSONB column to test_catalog
ALTER TABLE test_catalog ADD COLUMN IF NOT EXISTS conditional_targets JSONB NOT NULL DEFAULT '[]';


-- ============================================================
-- PART 2: INSERT ~55 NEW CATALOG ENTRIES (missing from 005)
-- ============================================================

-- ===================== CBC Extras =====================

INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES

('Absolute Neutrophil Count', '["ANC", "Absolute Neutrophils", "Neutrophils - Absolute Count"]', 'Complete Blood Count',
 '["WBC Count", "Neutrophils", "Lymphocytes"]',
 '{"high": ["Bacterial Infection", "Acute Inflammation", "Steroid Use"], "low": ["Viral Infection", "Chemotherapy", "Aplastic Anemia", "Drug-Induced Neutropenia"]}',
 'cells/uL',
 '{"default": {"low": 2000, "high": 7000}}',
 '["Infections", "Chemotherapy", "Bone Marrow Disorders"]'),

('Absolute Lymphocyte Count', '["ALC", "Absolute Lymphocytes", "Lymphocytes - Absolute Count"]', 'Complete Blood Count',
 '["WBC Count", "Lymphocytes", "Neutrophils"]',
 '{"high": ["Viral Infection", "CLL", "Lymphoma"], "low": ["HIV/AIDS", "Steroid Use", "Chemotherapy"]}',
 'cells/uL',
 '{"default": {"low": 1000, "high": 3000}}',
 '["Viral Infections", "HIV", "Lymphoma"]'),

('Absolute Monocyte Count', '["AMC", "Absolute Monocytes", "Monocytes - Absolute Count"]', 'Complete Blood Count',
 '["WBC Count", "Monocytes"]',
 '{"high": ["Chronic Infection", "Tuberculosis", "Monocytic Leukemia"], "low": ["Aplastic Anemia"]}',
 'cells/uL',
 '{"default": {"low": 200, "high": 800}}',
 '["Tuberculosis", "Chronic Infections"]'),

('Absolute Eosinophil Count', '["AEC", "Absolute Eosinophils", "Eosinophils - Absolute Count"]', 'Complete Blood Count',
 '["WBC Count", "Eosinophils"]',
 '{"high": ["Allergic Conditions", "Parasitic Infections", "Asthma", "Eosinophilic Disorders"], "low": ["Cushing Syndrome", "Acute Stress"]}',
 'cells/uL',
 '{"default": {"low": 40, "high": 400}}',
 '["Allergies", "Parasitic Infections", "Asthma"]'),

('Absolute Basophil Count', '["ABC", "Absolute Basophils", "Basophils - Absolute Count"]', 'Complete Blood Count',
 '["WBC Count", "Basophils"]',
 '{"high": ["CML", "Myeloproliferative Disorders", "Allergic Reactions"], "low": ["Generally not clinically significant"]}',
 'cells/uL',
 '{"default": {"low": 0, "high": 100}}',
 '["CML", "Allergic Reactions"]'),

('MPV', '["Mean Platelet Volume"]', 'Complete Blood Count',
 '["Platelet Count", "RDW"]',
 '{"high": ["ITP", "Hyperthyroidism", "Diabetes", "Preeclampsia"], "low": ["Aplastic Anemia", "Chemotherapy", "Wiskott-Aldrich Syndrome"]}',
 'fL',
 '{"default": {"low": 7.5, "high": 11.5}}',
 '["ITP", "Diabetes", "Myeloproliferative Disorders"]'),

('Immature Granulocytes', '["IG", "IG%", "Immature Granulocyte Count", "Immature Granulocytes %"]', 'Complete Blood Count',
 '["WBC Count", "Neutrophils"]',
 '{"high": ["Severe Infection", "Sepsis", "Myeloproliferative Disorders", "Acute Inflammation"], "low": ["Generally not clinically significant"]}',
 '%',
 '{"default": {"low": 0, "high": 0.5}}',
 '["Sepsis", "Severe Infections", "Myeloproliferative Disorders"]'),

('Nucleated RBC', '["NRBC", "Nucleated Red Blood Cells", "NRBC%"]', 'Complete Blood Count',
 '["Hemoglobin", "RBC Count", "Reticulocyte Count"]',
 '{"high": ["Severe Anemia", "Hemolytic Anemia", "Myelofibrosis", "Thalassemia Major", "Bone Marrow Infiltration"], "low": ["Normal — should be absent in adults"]}',
 '/100 WBC',
 '{"default": {"low": 0, "high": 0}}',
 '["Severe Anemia", "Myelofibrosis", "Thalassemia"]')

ON CONFLICT (standardized_name) DO NOTHING;

-- ===================== Derived Indices =====================

INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES

('BUN/Creatinine Ratio', '["BUN Creatinine Ratio", "Urea Creatinine Ratio"]', 'Kidney Function',
 '["Blood Urea Nitrogen", "Serum Creatinine", "eGFR"]',
 '{"high": ["Pre-renal AKI", "Dehydration", "GI Bleeding", "High Protein Diet", "Catabolic States"], "low": ["Liver Disease", "Malnutrition", "Rhabdomyolysis"]}',
 '',
 '{"default": {"low": 10, "high": 20}}',
 '["Dehydration", "GI Bleeding", "Acute Kidney Injury"]'),

('Mentzer Index', '["Mentzer Ratio"]', 'Complete Blood Count',
 '["MCV", "RBC Count", "Hemoglobin"]',
 '{"high": ["Suggests Iron Deficiency Anemia (>13)"], "low": ["Suggests Thalassemia Trait (<13)"]}',
 '',
 '{"default": {"low": 0, "high": 13}}',
 '["Thalassemia", "Iron Deficiency Anemia"]'),

('HOMA-%B', '["HOMA Beta", "Beta Cell Function Index"]', 'Blood Sugar',
 '["Fasting Insulin", "Fasting Glucose", "HOMA-IR", "HbA1c"]',
 '{"high": ["Insulin Resistance with compensatory beta cell hypersecretion"], "low": ["Beta Cell Dysfunction", "Late-Stage Type 2 Diabetes", "Type 1 Diabetes"]}',
 '%',
 '{"default": {"low": 60, "high": 200}}',
 '["Diabetes", "Insulin Resistance", "Beta Cell Failure"]'),

('HOMA-%S', '["HOMA Sensitivity", "Insulin Sensitivity Index"]', 'Blood Sugar',
 '["Fasting Insulin", "Fasting Glucose", "HOMA-IR"]',
 '{"high": ["Good Insulin Sensitivity"], "low": ["Insulin Resistance", "Metabolic Syndrome", "PCOS"]}',
 '%',
 '{"default": {"low": 60, "high": 200}}',
 '["Insulin Resistance", "Metabolic Syndrome"]'),

('Estimated Average Glucose', '["eAG", "Estimated Average Blood Glucose"]', 'Blood Sugar',
 '["HbA1c", "Fasting Glucose", "Post-Prandial Glucose"]',
 '{"high": ["Poor Glycemic Control", "Diabetes Management Concern"], "low": ["Generally not clinically significant"]}',
 'mg/dL',
 '{"default": {"low": 70, "high": 126}}',
 '["Diabetes", "Prediabetes"]'),

('Non-HDL Cholesterol', '["Non HDL Cholesterol", "Non-HDL-C"]', 'Lipid Profile',
 '["Total Cholesterol", "HDL Cholesterol", "LDL Cholesterol", "Triglycerides"]',
 '{"high": ["Cardiovascular Disease Risk", "Metabolic Syndrome"], "low": ["Generally not clinically significant"]}',
 'mg/dL',
 '{"default": {"low": 0, "high": 130}}',
 '["Cardiovascular Disease", "Metabolic Syndrome"]'),

('LDL/HDL Ratio', '["LDL HDL Ratio"]', 'Lipid Profile',
 '["LDL Cholesterol", "HDL Cholesterol"]',
 '{"high": ["Increased Cardiovascular Risk"], "low": ["Lower Cardiovascular Risk"]}',
 '',
 '{"male": {"low": 0, "high": 3.5}, "female": {"low": 0, "high": 3.0}}',
 '["Cardiovascular Disease"]')

ON CONFLICT (standardized_name) DO NOTHING;

-- ===================== Lipid Extras =====================

INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES

('Apolipoprotein A1', '["Apo A1", "Apo-A1", "ApoA1"]', 'Lipid Profile',
 '["HDL Cholesterol", "Apolipoprotein B", "Total Cholesterol"]',
 '{"high": ["Protective — associated with lower cardiovascular risk"], "low": ["Cardiovascular Disease Risk", "Metabolic Syndrome", "Familial Hypoalphalipoproteinemia"]}',
 'mg/dL',
 '{"male": {"low": 120, "high": 176}, "female": {"low": 140, "high": 200}}',
 '["Cardiovascular Disease", "Metabolic Syndrome"]'),

('Apolipoprotein B', '["Apo B", "Apo-B", "ApoB"]', 'Lipid Profile',
 '["LDL Cholesterol", "Apolipoprotein A1", "Total Cholesterol", "Non-HDL Cholesterol"]',
 '{"high": ["Cardiovascular Disease Risk", "Familial Hypercholesterolemia", "Metabolic Syndrome"], "low": ["Hypobetalipoproteinemia", "Malnutrition"]}',
 'mg/dL',
 '{"default": {"low": 40, "high": 100}}',
 '["Cardiovascular Disease", "Familial Hypercholesterolemia"]'),

('Apo B/Apo A1 Ratio', '["ApoB/ApoA1 Ratio", "Apolipoprotein B to A1 Ratio"]', 'Lipid Profile',
 '["Apolipoprotein A1", "Apolipoprotein B"]',
 '{"high": ["Increased Cardiovascular Risk"], "low": ["Lower Cardiovascular Risk"]}',
 '',
 '{"male": {"low": 0, "high": 0.9}, "female": {"low": 0, "high": 0.8}}',
 '["Cardiovascular Disease"]')

ON CONFLICT (standardized_name) DO NOTHING;

-- ===================== Tumor Markers =====================

INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES

('CA 72.4', '["Cancer Antigen 72.4", "CA72.4", "Tumor Associated Glycoprotein 72"]', 'Other',
 '["CEA", "CA 19.9", "CA 125"]',
 '{"high": ["Gastric Cancer", "Ovarian Cancer", "Colorectal Cancer", "Pancreatic Cancer", "Benign conditions (rare)"], "low": ["Normal"]}',
 'U/mL',
 '{"default": {"low": 0, "high": 6.9}}',
 '["Gastric Cancer", "Ovarian Cancer", "Colorectal Cancer"]'),

('CA 19.9', '["Cancer Antigen 19-9", "CA19.9", "Carbohydrate Antigen 19-9"]', 'Other',
 '["CEA", "CA 72.4", "Amylase", "Alkaline Phosphatase"]',
 '{"high": ["Pancreatic Cancer", "Bile Duct Cancer", "Colorectal Cancer", "Pancreatitis", "Liver Cirrhosis"], "low": ["Normal"]}',
 'U/mL',
 '{"default": {"low": 0, "high": 37}}',
 '["Pancreatic Cancer", "Bile Duct Cancer", "Pancreatitis"]'),

('CEA', '["Carcinoembryonic Antigen"]', 'Other',
 '["CA 19.9", "CA 72.4"]',
 '{"high": ["Colorectal Cancer", "Pancreatic Cancer", "Lung Cancer", "Breast Cancer", "Smoking", "IBD"], "low": ["Normal"]}',
 'ng/mL',
 '{"default": {"low": 0, "high": 5.0}}',
 '["Colorectal Cancer", "Lung Cancer", "Smoking"]'),

('AFP', '["Alpha-Fetoprotein", "Alpha Fetoprotein"]', 'Other',
 '["ALT", "AST", "Total Bilirubin"]',
 '{"high": ["Hepatocellular Carcinoma", "Germ Cell Tumors", "Hepatitis", "Cirrhosis", "Pregnancy (normal)"], "low": ["Normal"]}',
 'ng/mL',
 '{"default": {"low": 0, "high": 10}}',
 '["Liver Cancer", "Germ Cell Tumors", "Cirrhosis"]'),

('Free PSA', '["Free Prostate Specific Antigen", "fPSA"]', 'Other',
 '["PSA"]',
 '{"high": ["BPH (higher ratio suggests benign)"], "low": ["Prostate Cancer Risk (lower ratio)"]}',
 'ng/mL',
 '{"male": {"low": 0, "high": 4.0}}',
 '["Prostate Cancer", "BPH"]'),

('Free/Total PSA Ratio', '["fPSA/tPSA Ratio", "PSA Ratio", "Free PSA Ratio"]', 'Other',
 '["PSA", "Free PSA"]',
 '{"high": ["Suggests BPH (benign)"], "low": ["Suggests Prostate Cancer Risk (<25%)"]}',
 '%',
 '{"male": {"low": 25, "high": 100}}',
 '["Prostate Cancer", "BPH"]')

ON CONFLICT (standardized_name) DO NOTHING;

-- ===================== Enzymes =====================

INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES

('Amylase', '["Serum Amylase", "S. Amylase", "Pancreatic Amylase"]', 'Other',
 '["Lipase", "ALT", "AST"]',
 '{"high": ["Acute Pancreatitis", "Chronic Pancreatitis", "Salivary Gland Disease", "Intestinal Obstruction"], "low": ["Pancreatic Insufficiency", "Cystic Fibrosis"]}',
 'U/L',
 '{"default": {"low": 28, "high": 100}}',
 '["Pancreatitis", "Salivary Gland Disease"]'),

('Lipase', '["Serum Lipase", "S. Lipase"]', 'Other',
 '["Amylase", "ALT", "AST"]',
 '{"high": ["Acute Pancreatitis", "Chronic Pancreatitis", "Pancreatic Cancer", "Kidney Disease"], "low": ["Generally not clinically significant"]}',
 'U/L',
 '{"default": {"low": 0, "high": 60}}',
 '["Pancreatitis", "Pancreatic Cancer"]'),

('LDH', '["Lactate Dehydrogenase", "Lactic Dehydrogenase", "LD"]', 'Other',
 '["ALT", "AST", "CK-MB"]',
 '{"high": ["Tissue Damage", "Hemolytic Anemia", "Liver Disease", "Cancer", "Myocardial Infarction", "Pulmonary Embolism"], "low": ["Generally not clinically significant"]}',
 'U/L',
 '{"default": {"low": 140, "high": 280}}',
 '["Cancer", "Hemolytic Anemia", "Liver Disease", "Myocardial Infarction"]'),

('CPK', '["Creatine Phosphokinase", "CK", "Creatine Kinase", "Total CK"]', 'Other',
 '["CK-MB", "Troponin", "LDH"]',
 '{"high": ["Muscle Injury", "Rhabdomyolysis", "Myocardial Infarction", "Statin Use", "Intense Exercise"], "low": ["Low Muscle Mass"]}',
 'U/L',
 '{"male": {"low": 39, "high": 308}, "female": {"low": 26, "high": 192}}',
 '["Rhabdomyolysis", "Muscle Injury", "Myocardial Infarction"]')

ON CONFLICT (standardized_name) DO NOTHING;

-- ===================== Urine Analysis (sub-tests) =====================

INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES

('Urine Colour', '["Urine Color", "Colour (Urine)", "Color (Urine)"]', 'Urine Analysis',
 '["Urine Specific Gravity", "Urine pH"]',
 '{"high": ["Dark amber — Dehydration", "Red/Pink — Hematuria, Beets, Rifampin", "Brown — Liver Disease, Rhabdomyolysis"], "low": ["Very pale — Overhydration, Diabetes Insipidus"]}',
 '',
 '{}',
 '["Dehydration", "Hematuria", "Liver Disease"]'),

('Urine Transparency', '["Urine Appearance", "Transparency (Urine)", "Clarity (Urine)"]', 'Urine Analysis',
 '["Urine Colour", "Urine Specific Gravity"]',
 '{"high": ["Turbid/Cloudy — UTI, Crystals, Protein, Mucus"], "low": ["Clear — Normal"]}',
 '',
 '{}',
 '["UTI", "Kidney Stones"]'),

('Urine Ketones', '["Ketones (Urine)", "Ketone Bodies"]', 'Urine Analysis',
 '["Fasting Glucose", "HbA1c", "Urine Glucose"]',
 '{"high": ["Diabetic Ketoacidosis", "Starvation", "Low-Carb Diet", "Prolonged Fasting", "Alcoholic Ketoacidosis"], "low": ["Normal"]}',
 '',
 '{}',
 '["Diabetes", "Starvation", "Ketogenic Diet"]'),

('Urine Bilirubin', '["Bilirubin (Urine)"]', 'Urine Analysis',
 '["Total Bilirubin", "Direct Bilirubin", "Urine Urobilinogen"]',
 '{"high": ["Obstructive Jaundice", "Hepatitis", "Liver Disease"], "low": ["Normal"]}',
 '',
 '{}',
 '["Jaundice", "Hepatitis", "Liver Disease"]'),

('Urine Urobilinogen', '["Urobilinogen (Urine)"]', 'Urine Analysis',
 '["Total Bilirubin", "Direct Bilirubin", "Urine Bilirubin"]',
 '{"high": ["Hemolytic Anemia", "Hepatitis", "Liver Disease"], "low": ["Obstructive Jaundice", "Bile Duct Obstruction"]}',
 'mg/dL',
 '{"default": {"low": 0.1, "high": 1.0}}',
 '["Hemolytic Anemia", "Liver Disease"]'),

('Urine Blood', '["Blood (Urine)", "Occult Blood (Urine)", "Urine Hemoglobin"]', 'Urine Analysis',
 '["RBC (Urine)", "Urine Protein", "Serum Creatinine"]',
 '{"high": ["UTI", "Kidney Stones", "Glomerulonephritis", "Bladder Cancer", "Menstruation"], "low": ["Normal"]}',
 '',
 '{}',
 '["UTI", "Kidney Stones", "Glomerulonephritis", "Bladder Cancer"]'),

('Urine Leukocyte Esterase', '["Leukocyte Esterase (Urine)", "LE (Urine)"]', 'Urine Analysis',
 '["Urine Nitrite", "Pus Cells (Urine)", "WBC Count"]',
 '{"high": ["UTI", "Interstitial Nephritis", "Contamination"], "low": ["Normal"]}',
 '',
 '{}',
 '["UTI", "Kidney Infection"]'),

('Urine Nitrite', '["Nitrite (Urine)"]', 'Urine Analysis',
 '["Urine Leukocyte Esterase", "Pus Cells (Urine)", "Bacteria (Urine)"]',
 '{"high": ["UTI (Gram-negative bacteria)"], "low": ["Normal — does not rule out UTI"]}',
 '',
 '{}',
 '["UTI"]'),

('RBC (Urine)', '["Red Blood Cells (Urine)", "Urine RBC", "RBC in Urine"]', 'Urine Analysis',
 '["Urine Blood", "Urine Protein", "Serum Creatinine"]',
 '{"high": ["UTI", "Kidney Stones", "Glomerulonephritis", "Bladder Cancer", "Trauma"], "low": ["Normal"]}',
 '/HPF',
 '{"default": {"low": 0, "high": 2}}',
 '["UTI", "Kidney Stones", "Glomerulonephritis"]'),

('Pus Cells (Urine)', '["WBC (Urine)", "White Blood Cells (Urine)", "Urine WBC", "Pus Cells", "Leucocytes (Urine)"]', 'Urine Analysis',
 '["Urine Leukocyte Esterase", "Urine Nitrite", "Bacteria (Urine)"]',
 '{"high": ["UTI", "Kidney Infection", "Interstitial Nephritis", "STI"], "low": ["Normal"]}',
 '/HPF',
 '{"default": {"low": 0, "high": 5}}',
 '["UTI", "Kidney Infection"]'),

('Epithelial Cells (Urine)', '["Epithelial Cells", "Squamous Epithelial Cells (Urine)"]', 'Urine Analysis',
 '["Pus Cells (Urine)", "RBC (Urine)"]',
 '{"high": ["Contamination", "UTI", "Nephrotic Syndrome (renal tubular cells)"], "low": ["Normal"]}',
 '/HPF',
 '{"default": {"low": 0, "high": 5}}',
 '["UTI", "Contamination"]'),

('Casts (Urine)', '["Urinary Casts", "Casts"]', 'Urine Analysis',
 '["Serum Creatinine", "eGFR", "Urine Protein"]',
 '{"high": ["Glomerulonephritis (RBC casts)", "Pyelonephritis (WBC casts)", "ATN (granular casts)", "CKD (waxy/broad casts)"], "low": ["Normal — rare hyaline casts normal after exercise"]}',
 '/LPF',
 '{}',
 '["Glomerulonephritis", "CKD", "ATN"]'),

('Crystals (Urine)', '["Urinary Crystals"]', 'Urine Analysis',
 '["Urine pH", "Uric Acid", "Serum Calcium"]',
 '{"high": ["Kidney Stones Risk", "Gout (uric acid crystals)", "Metabolic Disorders"], "low": ["Normal"]}',
 '',
 '{}',
 '["Kidney Stones", "Gout"]'),

('Bacteria (Urine)', '["Bacteriuria"]', 'Urine Analysis',
 '["Urine Nitrite", "Urine Leukocyte Esterase", "Pus Cells (Urine)"]',
 '{"high": ["UTI", "Contamination"], "low": ["Normal"]}',
 '',
 '{}',
 '["UTI"]'),

('Mucus (Urine)', '["Mucus Threads", "Mucous (Urine)"]', 'Urine Analysis',
 '["Pus Cells (Urine)", "Bacteria (Urine)"]',
 '{"high": ["UTI", "Contamination", "Vaginal Contamination"], "low": ["Normal"]}',
 '',
 '{}',
 '["UTI", "Contamination"]'),

('Yeast Cells (Urine)', '["Yeast (Urine)", "Fungal Elements"]', 'Urine Analysis',
 '["Urine Glucose", "Pus Cells (Urine)"]',
 '{"high": ["Candidiasis", "Uncontrolled Diabetes", "Immunosuppression"], "low": ["Normal"]}',
 '',
 '{}',
 '["Candidiasis", "Diabetes"]')

ON CONFLICT (standardized_name) DO NOTHING;

-- ===================== Miscellaneous Missing Tests =====================

INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES

('Reticulocyte Count', '["Retic Count", "Reticulocytes", "Reticulocyte %"]', 'Complete Blood Count',
 '["Hemoglobin", "RBC Count", "MCV"]',
 '{"high": ["Hemolytic Anemia", "Hemorrhage Recovery", "Effective Treatment Response"], "low": ["Aplastic Anemia", "Iron Deficiency", "Bone Marrow Failure"]}',
 '%',
 '{"default": {"low": 0.5, "high": 2.5}}',
 '["Anemia", "Bone Marrow Disorders"]'),

('Magnesium', '["Serum Magnesium", "S. Magnesium", "Mg"]', 'Kidney Function',
 '["Serum Calcium", "Potassium", "Serum Phosphorus"]',
 '{"high": ["Kidney Disease", "Excessive Supplementation", "Hypothyroidism"], "low": ["Malabsorption", "Alcoholism", "Diuretic Use", "Diabetes", "Chronic Diarrhea"]}',
 'mg/dL',
 '{"default": {"low": 1.7, "high": 2.2}}',
 '["Kidney Disease", "Diabetes", "Alcoholism"]'),

('Vitamin B1', '["Thiamine", "Thiamin"]', 'Vitamins',
 '["Vitamin B12", "Folate"]',
 '{"high": ["Supplementation"], "low": ["Beriberi", "Wernicke Encephalopathy", "Alcoholism", "Malnutrition"]}',
 'ng/mL',
 '{"default": {"low": 70, "high": 180}}',
 '["Beriberi", "Alcoholism", "Malnutrition"]'),

('Vitamin B6', '["Pyridoxine", "Pyridoxal Phosphate"]', 'Vitamins',
 '["Vitamin B12", "Folate", "Homocysteine"]',
 '{"high": ["Excessive Supplementation — may cause neuropathy"], "low": ["Peripheral Neuropathy", "Anemia", "Seizures"]}',
 'ng/mL',
 '{"default": {"low": 5, "high": 50}}',
 '["Neuropathy", "Anemia"]'),

('Vitamin A', '["Retinol", "Serum Retinol"]', 'Vitamins',
 '["Vitamin D (25-OH)", "Vitamin E"]',
 '{"high": ["Vitamin A Toxicity", "Liver Damage"], "low": ["Night Blindness", "Xerophthalmia", "Impaired Immunity"]}',
 'ug/dL',
 '{"default": {"low": 30, "high": 65}}',
 '["Night Blindness", "Liver Disease"]'),

('Vitamin E', '["Alpha-Tocopherol", "Tocopherol"]', 'Vitamins',
 '["Vitamin A", "Vitamin D (25-OH)"]',
 '{"high": ["Excessive Supplementation — may increase bleeding risk"], "low": ["Ataxia", "Neuropathy", "Malabsorption"]}',
 'mg/L',
 '{"default": {"low": 5.5, "high": 17.0}}',
 '["Malabsorption", "Neuropathy"]'),

('Omega-3 Index', '["Omega 3 Index", "EPA+DHA Index"]', 'Lipid Profile',
 '["Triglycerides", "Total Cholesterol", "HDL Cholesterol"]',
 '{"high": ["Optimal cardiovascular protection"], "low": ["Cardiovascular Disease Risk", "Inflammatory Risk"]}',
 '%',
 '{"default": {"low": 8, "high": 12}}',
 '["Cardiovascular Disease", "Inflammation"]'),

('GlycoMark', '["1,5-Anhydroglucitol", "1,5-AG"]', 'Blood Sugar',
 '["HbA1c", "Fasting Glucose", "Post-Prandial Glucose"]',
 '{"high": ["Good glycemic control"], "low": ["Post-meal hyperglycemia spikes", "Poor glycemic control despite normal HbA1c"]}',
 'ug/mL',
 '{"default": {"low": 10, "high": 32}}',
 '["Diabetes", "Postprandial Hyperglycemia"]'),

('Anti-TPO', '["TPO Antibodies", "Thyroid Peroxidase Antibodies", "Anti-Thyroid Peroxidase"]', 'Thyroid',
 '["TSH", "Free T3", "Free T4", "Anti-Thyroglobulin"]',
 '{"high": ["Hashimoto Thyroiditis", "Graves Disease", "Autoimmune Thyroid Disease"], "low": ["Normal"]}',
 'IU/mL',
 '{"default": {"low": 0, "high": 34}}',
 '["Hashimoto Thyroiditis", "Graves Disease", "Autoimmune Thyroid Disease"]'),

('Anti-Thyroglobulin', '["ATG", "Thyroglobulin Antibodies", "Anti-TG", "Anti-Tg Antibodies"]', 'Thyroid',
 '["TSH", "Anti-TPO", "Free T4"]',
 '{"high": ["Hashimoto Thyroiditis", "Graves Disease", "Thyroid Cancer Follow-up"], "low": ["Normal"]}',
 'IU/mL',
 '{"default": {"low": 0, "high": 115}}',
 '["Hashimoto Thyroiditis", "Thyroid Cancer"]'),

('Urine Microalbumin', '["Microalbumin (Urine)", "Urine Albumin", "Microalbuminuria"]', 'Urine Analysis',
 '["Urine Protein", "eGFR", "Serum Creatinine", "HbA1c"]',
 '{"high": ["Diabetic Nephropathy (early)", "Hypertensive Nephropathy", "Cardiovascular Risk"], "low": ["Normal"]}',
 'mg/L',
 '{"default": {"low": 0, "high": 30}}',
 '["Diabetic Nephropathy", "Hypertension", "CKD"]'),

('ACR', '["Albumin Creatinine Ratio", "Urine ACR", "UACR"]', 'Urine Analysis',
 '["Urine Microalbumin", "Serum Creatinine", "eGFR"]',
 '{"high": ["Diabetic Nephropathy", "Hypertensive Nephropathy", "CKD Progression"], "low": ["Normal"]}',
 'mg/g',
 '{"default": {"low": 0, "high": 30}}',
 '["Diabetic Nephropathy", "CKD", "Hypertension"]'),

('Urine Creatinine', '["Creatinine (Urine)"]', 'Urine Analysis',
 '["Serum Creatinine", "eGFR", "ACR"]',
 '{"high": ["High Muscle Mass", "Meat-Rich Diet"], "low": ["Kidney Disease", "Low Muscle Mass"]}',
 'mg/dL',
 '{"male": {"low": 39, "high": 259}, "female": {"low": 28, "high": 217}}',
 '["Kidney Disease"]'),

('PTH', '["Parathyroid Hormone", "Intact PTH", "iPTH"]', 'Hormones',
 '["Serum Calcium", "Serum Phosphorus", "Vitamin D (25-OH)"]',
 '{"high": ["Primary Hyperparathyroidism", "Secondary Hyperparathyroidism (CKD)", "Vitamin D Deficiency"], "low": ["Hypoparathyroidism", "Vitamin D Toxicity", "Post-Thyroidectomy"]}',
 'pg/mL',
 '{"default": {"low": 15, "high": 65}}',
 '["Hyperparathyroidism", "Hypoparathyroidism", "CKD", "Vitamin D Deficiency"]'),

('Bicarbonate', '["HCO3", "Serum Bicarbonate", "CO2 Content", "Total CO2"]', 'Kidney Function',
 '["Sodium", "Potassium", "Chloride", "Serum Creatinine"]',
 '{"high": ["Metabolic Alkalosis", "Vomiting", "Diuretic Use", "Cushing Syndrome"], "low": ["Metabolic Acidosis", "DKA", "Renal Tubular Acidosis", "Diarrhea"]}',
 'mEq/L',
 '{"default": {"low": 22, "high": 29}}',
 '["Metabolic Acidosis", "CKD", "DKA"]')

ON CONFLICT (standardized_name) DO NOTHING;

-- ============================================================
-- PART 3: SEED CONDITIONAL TARGETS (Personalized Rules)
-- ============================================================

-- Uric Acid targets for Kidney Stones and Gout
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Kidney Stones",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "kidney stones",
    "target_low": 0,
    "target_high": 6.0,
    "reasoning": "Elevated uric acid increases risk of uric acid stone formation. Keeping levels below 6.0 mg/dL helps prevent recurrence.",
    "evidence_summary": "AUA/Endourology Society guidelines recommend maintaining serum uric acid <6.0 in recurrent stone formers.",
    "severity": "important"
  },
  {
    "condition_trigger": "Gout",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "gout",
    "target_low": 0,
    "target_high": 6.0,
    "reasoning": "Target uric acid <6.0 mg/dL prevents crystal deposition and reduces gout flare frequency.",
    "evidence_summary": "ACR/EULAR guidelines recommend treating to target <6 mg/dL (or <5 mg/dL in tophaceous gout).",
    "severity": "important"
  }
]' WHERE standardized_name = 'Uric Acid';

-- HbA1c targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Diabetes Family History",
    "trigger_type": "family_history",
    "trigger_match_field": "family_conditions",
    "trigger_match_value": "diabetes",
    "target_low": 4.0,
    "target_high": 5.6,
    "reasoning": "Family history of diabetes increases your risk. Keeping HbA1c in the strict normal range (<5.7%) helps prevent progression to prediabetes.",
    "evidence_summary": "ADA recommends screening and strict glycemic targets for individuals with first-degree relatives with diabetes.",
    "severity": "info"
  },
  {
    "condition_trigger": "Type 2 Diabetes",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "type 2 diabetes",
    "target_low": 4.0,
    "target_high": 7.0,
    "reasoning": "For most adults with Type 2 Diabetes, an HbA1c target <7.0% is recommended to reduce microvascular complications.",
    "evidence_summary": "ADA Standards of Care 2024: A reasonable A1c goal for many nonpregnant adults is <7%.",
    "severity": "important"
  },
  {
    "condition_trigger": "Prediabetes",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "prediabetes",
    "target_low": 4.0,
    "target_high": 5.6,
    "reasoning": "With prediabetes, the goal is to bring HbA1c back to normal (<5.7%) through lifestyle changes to prevent diabetes.",
    "evidence_summary": "DPP trial showed lifestyle intervention reduced diabetes progression by 58% in prediabetic individuals.",
    "severity": "important"
  }
]' WHERE standardized_name = 'HbA1c';

-- Fasting Glucose targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Diabetes Family History",
    "trigger_type": "family_history",
    "trigger_match_field": "family_conditions",
    "trigger_match_value": "diabetes",
    "target_low": 70,
    "target_high": 90,
    "reasoning": "With a family history of diabetes, maintaining fasting glucose <90 mg/dL provides a safety buffer against prediabetes.",
    "evidence_summary": "Research shows fasting glucose >90 mg/dL is associated with increased diabetes risk over 10 years.",
    "severity": "info"
  }
]' WHERE standardized_name = 'Fasting Glucose';

-- LDL Cholesterol targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Heart Disease",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "heart disease",
    "target_low": 0,
    "target_high": 70,
    "reasoning": "Patients with established cardiovascular disease benefit from aggressive LDL lowering to <70 mg/dL to prevent recurrent events.",
    "evidence_summary": "ACC/AHA guidelines recommend LDL <70 for very high-risk patients with established ASCVD.",
    "severity": "critical"
  },
  {
    "condition_trigger": "Heart Disease Family History",
    "trigger_type": "family_history",
    "trigger_match_field": "family_conditions",
    "trigger_match_value": "heart disease",
    "target_low": 0,
    "target_high": 100,
    "reasoning": "Family history of heart disease is a strong risk factor. Keeping LDL <100 mg/dL reduces your cardiovascular risk.",
    "evidence_summary": "AHA recommends LDL <100 for individuals with significant family history of premature CAD.",
    "severity": "important"
  },
  {
    "condition_trigger": "Diabetes",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "diabetes",
    "target_low": 0,
    "target_high": 100,
    "reasoning": "Diabetes significantly increases cardiovascular risk. LDL <100 mg/dL is recommended for diabetic patients.",
    "evidence_summary": "ADA/ACC guidelines recommend LDL <100 for diabetics; <70 if additional cardiovascular risk factors.",
    "severity": "important"
  }
]' WHERE standardized_name = 'LDL Cholesterol';

-- Total Cholesterol/HDL Ratio targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Heart Disease Family History",
    "trigger_type": "family_history",
    "trigger_match_field": "family_conditions",
    "trigger_match_value": "heart disease",
    "target_low": 0,
    "target_high": 4.0,
    "reasoning": "With family history of heart disease, maintaining TC/HDL ratio <4.0 provides better cardiovascular protection.",
    "evidence_summary": "Framingham Heart Study data shows TC/HDL ratio is a strong predictor of cardiovascular events.",
    "severity": "info"
  }
]' WHERE standardized_name = 'Total Cholesterol/HDL Ratio';

-- TSH targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Pregnancy / Trying to Conceive",
    "trigger_type": "womens_health",
    "trigger_match_field": "womens_health",
    "trigger_match_value": "pregnancy",
    "target_low": 0.5,
    "target_high": 2.5,
    "reasoning": "During pregnancy and when trying to conceive, TSH should be maintained at 0.5-2.5 mIU/mL to support fetal development.",
    "evidence_summary": "ATA 2017 guidelines recommend TSH <2.5 mIU/mL in the first trimester and when planning pregnancy.",
    "severity": "critical"
  },
  {
    "condition_trigger": "Hypothyroidism on Medication",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "hypothyroidism",
    "target_low": 0.5,
    "target_high": 2.5,
    "reasoning": "When on thyroid medication, optimal TSH is 0.5-2.5 mIU/mL rather than the full normal range.",
    "evidence_summary": "Endocrinology guidelines suggest a tighter TSH range of 0.5-2.5 for patients on levothyroxine.",
    "severity": "important"
  }
]' WHERE standardized_name = 'TSH';

-- Ferritin targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Anemia History",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "anemia",
    "target_low": 50,
    "target_high": 300,
    "reasoning": "With a history of anemia, ferritin should be maintained above 50 ng/mL to ensure adequate iron stores and prevent recurrence.",
    "evidence_summary": "Hematology guidelines recommend ferritin >50 ng/mL as optimal for preventing iron deficiency recurrence.",
    "severity": "important"
  }
]' WHERE standardized_name = 'Ferritin';

-- Vitamin D targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Osteoporosis",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "osteoporosis",
    "target_low": 40,
    "target_high": 60,
    "reasoning": "With osteoporosis, vitamin D levels of 40-60 ng/mL optimize calcium absorption and bone mineralization.",
    "evidence_summary": "NOF and Endocrine Society recommend vitamin D 40-60 ng/mL for patients with osteoporosis.",
    "severity": "important"
  },
  {
    "condition_trigger": "Autoimmune Disease",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "autoimmune",
    "target_low": 40,
    "target_high": 60,
    "reasoning": "Emerging evidence suggests higher vitamin D levels (40-60 ng/mL) may modulate autoimmune activity.",
    "evidence_summary": "Multiple studies show vitamin D supplementation reduces autoimmune disease risk (VITAL study 2022).",
    "severity": "info"
  }
]' WHERE standardized_name = 'Vitamin D (25-OH)';

-- Vitamin B12 targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Vegan Diet",
    "trigger_type": "lifestyle",
    "trigger_match_field": "diet_type",
    "trigger_match_value": "vegan",
    "target_low": 400,
    "target_high": 900,
    "reasoning": "Vegans are at high risk for B12 deficiency. Maintaining levels >400 pg/mL ensures adequate neurological function.",
    "evidence_summary": "Studies show 50-60% of vegans are B12 deficient. Supplementation is universally recommended.",
    "severity": "important"
  },
  {
    "condition_trigger": "Vegetarian Diet",
    "trigger_type": "lifestyle",
    "trigger_match_field": "diet_type",
    "trigger_match_value": "vegetarian",
    "target_low": 350,
    "target_high": 900,
    "reasoning": "Vegetarians may have suboptimal B12. Levels >350 pg/mL provide a comfortable buffer against deficiency.",
    "evidence_summary": "Prevalence of B12 deficiency is 20-40% in vegetarians. Regular monitoring recommended.",
    "severity": "info"
  }
]' WHERE standardized_name = 'Vitamin B12';

-- Homocysteine targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Heart Disease Family History",
    "trigger_type": "family_history",
    "trigger_match_field": "family_conditions",
    "trigger_match_value": "heart disease",
    "target_low": 5,
    "target_high": 10,
    "reasoning": "With family history of heart disease, keeping homocysteine <10 µmol/L reduces an independent cardiovascular risk factor.",
    "evidence_summary": "Meta-analyses show elevated homocysteine is an independent risk factor for CVD, especially with family history.",
    "severity": "info"
  }
]' WHERE standardized_name = 'Homocysteine';

-- Triglycerides targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Diabetes",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "diabetes",
    "target_low": 0,
    "target_high": 100,
    "reasoning": "Diabetics should aim for triglycerides <100 mg/dL for optimal cardiovascular protection.",
    "evidence_summary": "ADA recommends triglyceride management as part of comprehensive cardiovascular risk reduction in diabetes.",
    "severity": "important"
  },
  {
    "condition_trigger": "Pancreatitis History",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "pancreatitis",
    "target_low": 0,
    "target_high": 100,
    "reasoning": "History of pancreatitis requires strict triglyceride control. Levels >500 mg/dL can trigger acute pancreatitis.",
    "evidence_summary": "ACG guidelines recommend keeping triglycerides <100 in patients with history of hypertriglyceridemic pancreatitis.",
    "severity": "critical"
  }
]' WHERE standardized_name = 'Triglycerides';

-- Serum Creatinine targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "CKD / Single Kidney",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "ckd",
    "target_low": 0.6,
    "target_high": 1.0,
    "reasoning": "With CKD or a single kidney, even high-normal creatinine warrants attention. Tighter monitoring prevents further decline.",
    "evidence_summary": "KDIGO guidelines recommend proactive monitoring when creatinine trends upward in CKD patients.",
    "severity": "important"
  }
]' WHERE standardized_name = 'Serum Creatinine';

-- Fasting Insulin targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "PCOS",
    "trigger_type": "womens_health",
    "trigger_match_field": "conditions",
    "trigger_match_value": "pcos",
    "target_low": 2.6,
    "target_high": 10,
    "reasoning": "With PCOS, fasting insulin <10 µIU/mL indicates good insulin sensitivity and better hormonal balance.",
    "evidence_summary": "Endocrine Society PCOS guidelines recommend monitoring and optimizing insulin sensitivity.",
    "severity": "important"
  }
]' WHERE standardized_name = 'Fasting Insulin';

-- HOMA-IR targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "PCOS",
    "trigger_type": "womens_health",
    "trigger_match_field": "conditions",
    "trigger_match_value": "pcos",
    "target_low": 0,
    "target_high": 1.5,
    "reasoning": "With PCOS, optimal HOMA-IR is <1.5, indicating good insulin sensitivity. Values >2.5 suggest significant resistance.",
    "evidence_summary": "Studies show HOMA-IR >2.5 in PCOS correlates with metabolic syndrome and infertility.",
    "severity": "important"
  },
  {
    "condition_trigger": "Diabetes Family History",
    "trigger_type": "family_history",
    "trigger_match_field": "family_conditions",
    "trigger_match_value": "diabetes",
    "target_low": 0,
    "target_high": 1.5,
    "reasoning": "With diabetes family history, maintaining low HOMA-IR helps detect early insulin resistance before glucose levels rise.",
    "evidence_summary": "Insulin resistance precedes glucose elevations by 10-15 years. Early detection enables prevention.",
    "severity": "info"
  }
]' WHERE standardized_name = 'HOMA-IR';

-- hsCRP targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Heart Disease",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "heart disease",
    "target_low": 0,
    "target_high": 1.0,
    "reasoning": "With established heart disease, hsCRP <1.0 mg/L indicates lower residual inflammatory risk.",
    "evidence_summary": "CANTOS trial showed reducing inflammation (hsCRP) independently reduces cardiovascular events.",
    "severity": "important"
  },
  {
    "condition_trigger": "Heart Disease Family History",
    "trigger_type": "family_history",
    "trigger_match_field": "family_conditions",
    "trigger_match_value": "heart disease",
    "target_low": 0,
    "target_high": 1.0,
    "reasoning": "Family history of heart disease combined with elevated hsCRP indicates higher cardiovascular risk.",
    "evidence_summary": "hsCRP >3 mg/L doubles cardiovascular risk in individuals with family history of CAD.",
    "severity": "info"
  }
]' WHERE standardized_name = 'hsCRP';

-- Non-HDL Cholesterol targets
UPDATE test_catalog SET conditional_targets = '[
  {
    "condition_trigger": "Heart Disease",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "heart disease",
    "target_low": 0,
    "target_high": 100,
    "reasoning": "With established heart disease, non-HDL cholesterol <100 mg/dL is the secondary target after LDL.",
    "evidence_summary": "ACC/AHA guidelines recommend non-HDL as a secondary target, typically 30 mg/dL above LDL goal.",
    "severity": "important"
  },
  {
    "condition_trigger": "Diabetes",
    "trigger_type": "condition",
    "trigger_match_field": "conditions",
    "trigger_match_value": "diabetes",
    "target_low": 0,
    "target_high": 130,
    "reasoning": "Non-HDL cholesterol <130 mg/dL is recommended for diabetics to reduce cardiovascular risk.",
    "evidence_summary": "ADA recommends non-HDL as a better predictor of cardiovascular risk than LDL in diabetics.",
    "severity": "important"
  }
]' WHERE standardized_name = 'Non-HDL Cholesterol';


-- ============================================================
-- PART 4: REPROCESS EXISTING RESULTS — Recompute status_flag
-- ============================================================

-- This function recomputes status_flag for ALL existing results using:
-- Priority: catalog sex-specific range → catalog default range → PDF/report range → unknown
-- Adds borderline (within 10% of range boundary) and critical (>30% beyond range)

DO $$
DECLARE
  r RECORD;
  range_low NUMERIC;
  range_high NUMERIC;
  range_width NUMERIC;
  borderline_margin NUMERIC;
  critical_margin NUMERIC;
  new_status TEXT;
  user_sex TEXT;
  cat_range JSONB;
BEGIN
  FOR r IN
    SELECT
      mrr.id AS result_id,
      mrr.value,
      mrr.reference_range_low AS pdf_range_low,
      mrr.reference_range_high AS pdf_range_high,
      mrr.test_catalog_id,
      mrr.user_id,
      tc.reference_range AS catalog_range
    FROM medical_record_results mrr
    LEFT JOIN test_catalog tc ON mrr.test_catalog_id = tc.id
    WHERE mrr.value IS NOT NULL
  LOOP
    -- Get user sex
    SELECT sex INTO user_sex FROM user_profiles WHERE user_id = r.user_id LIMIT 1;

    -- Determine range (priority: catalog sex-specific → catalog default → PDF range)
    range_low := NULL;
    range_high := NULL;
    cat_range := r.catalog_range;

    IF cat_range IS NOT NULL AND cat_range != '{}' THEN
      -- Try sex-specific first
      IF user_sex = 'male' AND cat_range->'male' IS NOT NULL AND cat_range->'male' != 'null' THEN
        range_low := (cat_range->'male'->>'low')::NUMERIC;
        range_high := (cat_range->'male'->>'high')::NUMERIC;
      ELSIF user_sex = 'female' AND cat_range->'female' IS NOT NULL AND cat_range->'female' != 'null' THEN
        range_low := (cat_range->'female'->>'low')::NUMERIC;
        range_high := (cat_range->'female'->>'high')::NUMERIC;
      END IF;

      -- Fallback to default
      IF range_low IS NULL AND cat_range->'default' IS NOT NULL AND cat_range->'default' != 'null' THEN
        range_low := (cat_range->'default'->>'low')::NUMERIC;
        range_high := (cat_range->'default'->>'high')::NUMERIC;
      END IF;
    END IF;

    -- Fallback to PDF range
    IF range_low IS NULL AND r.pdf_range_low IS NOT NULL THEN
      range_low := r.pdf_range_low;
      range_high := r.pdf_range_high;
    END IF;

    -- If no range at all, set unknown
    IF range_low IS NULL OR range_high IS NULL THEN
      new_status := 'unknown';
    ELSE
      range_width := range_high - range_low;
      IF range_width <= 0 THEN
        range_width := 1; -- Prevent division by zero
      END IF;

      borderline_margin := range_width * 0.10;
      critical_margin := range_width * 0.30;

      IF r.value < (range_low - critical_margin) THEN
        new_status := 'critical_low';
      ELSIF r.value > (range_high + critical_margin) THEN
        new_status := 'critical_high';
      ELSIF r.value < range_low THEN
        new_status := 'low';
      ELSIF r.value > range_high THEN
        new_status := 'high';
      ELSIF r.value < (range_low + borderline_margin) THEN
        new_status := 'borderline_low';
      ELSIF r.value > (range_high - borderline_margin) THEN
        new_status := 'borderline_high';
      ELSE
        new_status := 'normal';
      END IF;
    END IF;

    -- Update the result
    UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
  END LOOP;

  -- For text-only values (value IS NULL, value_text IS NOT NULL), set unknown if no status
  UPDATE medical_record_results
    SET status_flag = 'unknown'
    WHERE value IS NULL
      AND value_text IS NOT NULL
      AND (status_flag IS NULL OR status_flag NOT IN ('normal', 'low', 'high', 'critical_low', 'critical_high'));
END $$;
