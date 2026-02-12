-- ============================================================
-- 005_test_catalog.sql
-- Test Catalog: Normalized test knowledge base + relationship mesh
-- Run AFTER 004_medical_records.sql
-- ============================================================

-- 1. Create test_catalog table (NO RLS — shared reference data)
CREATE TABLE IF NOT EXISTS test_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  standardized_name TEXT NOT NULL UNIQUE,
  aliases JSONB NOT NULL DEFAULT '[]',
  category TEXT NOT NULL,
  related_tests JSONB NOT NULL DEFAULT '[]',
  interpretation_context JSONB NOT NULL DEFAULT '{}',
  unit TEXT,
  reference_range JSONB NOT NULL DEFAULT '{}',
  conditions_affected_by JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- No RLS on test_catalog — it is public reference data
ALTER TABLE test_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "test_catalog_read_all" ON test_catalog FOR SELECT USING (true);

-- 2. Add test_catalog_id FK to medical_record_results
ALTER TABLE medical_record_results
  ADD COLUMN IF NOT EXISTS test_catalog_id UUID REFERENCES test_catalog(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_medical_record_results_catalog_id
  ON medical_record_results(test_catalog_id);

-- ============================================================
-- 3. SEED DATA — Comprehensive Indian lab test catalog
-- ============================================================

-- ===================== CBC (Complete Blood Count) =====================

INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES

('Hemoglobin', '["Hb", "Haemoglobin", "HGB"]', 'Complete Blood Count',
 '["RBC Count", "Hematocrit", "MCV", "MCH", "MCHC", "Ferritin", "Serum Iron"]',
 '{"high": ["Polycythemia Vera", "Dehydration", "Chronic Hypoxia", "Smoking"], "low": ["Iron Deficiency Anemia", "Thalassemia", "Vitamin B12 Deficiency", "Folate Deficiency", "Chronic Kidney Disease", "Aplastic Anemia"]}',
 'g/dL',
 '{"male": {"low": 13.0, "high": 17.0}, "female": {"low": 12.0, "high": 15.5}}',
 '["Anemia", "Thalassemia", "Chronic Kidney Disease", "Malaria", "Dengue", "Cancer", "Pregnancy"]'),

('RBC Count', '["Red Blood Cell Count", "Total RBC", "Erythrocyte Count"]', 'Complete Blood Count',
 '["Hemoglobin", "Hematocrit", "MCV", "MCH", "MCHC", "RDW"]',
 '{"high": ["Polycythemia Vera", "Dehydration", "High Altitude Living", "Chronic Lung Disease"], "low": ["Anemia", "Bone Marrow Failure", "Chronic Disease", "Hemorrhage"]}',
 'million/uL',
 '{"male": {"low": 4.5, "high": 5.5}, "female": {"low": 4.0, "high": 5.0}}',
 '["Anemia", "Polycythemia", "Dehydration", "Bone Marrow Disorders"]'),

('WBC Count', '["White Blood Cell Count", "Total WBC", "TLC", "Total Leucocyte Count", "Leucocyte Count"]', 'Complete Blood Count',
 '["Neutrophils", "Lymphocytes", "Monocytes", "Eosinophils", "Basophils"]',
 '{"high": ["Bacterial Infection", "Leukemia", "Inflammation", "Stress Response", "Steroid Use"], "low": ["Viral Infection", "Bone Marrow Failure", "Autoimmune Disease", "HIV/AIDS", "Chemotherapy"]}',
 'cells/uL',
 '{"default": {"low": 4000, "high": 11000}}',
 '["Infection", "Leukemia", "HIV", "Dengue", "Typhoid", "Chemotherapy", "Autoimmune Disorders"]'),

('Platelet Count', '["Thrombocyte Count", "PLT"]', 'Complete Blood Count',
 '["WBC Count", "Hemoglobin", "ESR"]',
 '{"high": ["Reactive Thrombocytosis", "Iron Deficiency", "Infection", "Myeloproliferative Disorders"], "low": ["Dengue", "Malaria", "ITP", "Aplastic Anemia", "DIC", "Viral Infections"]}',
 'lakh/uL',
 '{"default": {"low": 1.5, "high": 4.0}}',
 '["Dengue", "Malaria", "Typhoid", "Viral Infections", "Chemotherapy", "ITP", "Liver Cirrhosis"]'),

('Hematocrit', '["PCV", "Packed Cell Volume", "HCT"]', 'Complete Blood Count',
 '["Hemoglobin", "RBC Count", "MCV"]',
 '{"high": ["Polycythemia", "Dehydration", "Burns", "COPD"], "low": ["Anemia", "Overhydration", "Hemorrhage", "Bone Marrow Failure"]}',
 '%',
 '{"male": {"low": 38.3, "high": 48.6}, "female": {"low": 35.5, "high": 44.9}}',
 '["Anemia", "Dehydration", "Polycythemia"]'),

('MCV', '["Mean Corpuscular Volume"]', 'Complete Blood Count',
 '["MCH", "MCHC", "RDW", "Hemoglobin", "RBC Count"]',
 '{"high": ["Vitamin B12 Deficiency", "Folate Deficiency", "Liver Disease", "Hypothyroidism", "Alcoholism"], "low": ["Iron Deficiency", "Thalassemia", "Chronic Disease", "Lead Poisoning"]}',
 'fL',
 '{"default": {"low": 80, "high": 100}}',
 '["Iron Deficiency Anemia", "Thalassemia", "Vitamin B12 Deficiency", "Folate Deficiency", "Liver Disease"]'),

('MCH', '["Mean Corpuscular Hemoglobin"]', 'Complete Blood Count',
 '["MCV", "MCHC", "Hemoglobin", "RBC Count"]',
 '{"high": ["Macrocytic Anemia", "Vitamin B12 Deficiency"], "low": ["Iron Deficiency", "Thalassemia"]}',
 'pg',
 '{"default": {"low": 27, "high": 33}}',
 '["Iron Deficiency Anemia", "Thalassemia", "Vitamin B12 Deficiency"]'),

('MCHC', '["Mean Corpuscular Hemoglobin Concentration", "Mean Corpuscular Hb Concentration"]', 'Complete Blood Count',
 '["MCV", "MCH", "Hemoglobin"]',
 '{"high": ["Hereditary Spherocytosis", "Severe Dehydration"], "low": ["Iron Deficiency", "Thalassemia", "Sideroblastic Anemia"]}',
 'g/dL',
 '{"default": {"low": 32, "high": 36}}',
 '["Iron Deficiency Anemia", "Thalassemia", "Spherocytosis"]'),

('RDW', '["Red Cell Distribution Width", "RDW-CV"]', 'Complete Blood Count',
 '["MCV", "MCH", "Hemoglobin", "Ferritin"]',
 '{"high": ["Iron Deficiency Anemia", "Mixed Anemia", "Vitamin B12 Deficiency", "Folate Deficiency", "Thalassemia Trait"], "low": ["Generally not clinically significant"]}',
 '%',
 '{"default": {"low": 11.5, "high": 14.5}}',
 '["Iron Deficiency Anemia", "Mixed Nutritional Deficiency"]'),

('Neutrophils', '["Neutrophil Count", "Neutrophils %", "Polymorphs", "PMN"]', 'Complete Blood Count',
 '["WBC Count", "Lymphocytes", "Monocytes", "Eosinophils", "Basophils"]',
 '{"high": ["Bacterial Infection", "Acute Inflammation", "Stress", "Steroid Use", "Burns"], "low": ["Viral Infection", "Aplastic Anemia", "Chemotherapy", "Drug-Induced Neutropenia"]}',
 '%',
 '{"default": {"low": 40, "high": 70}}',
 '["Bacterial Infections", "Viral Infections", "Chemotherapy", "Bone Marrow Disorders"]'),

('Lymphocytes', '["Lymphocyte Count", "Lymphocytes %"]', 'Complete Blood Count',
 '["WBC Count", "Neutrophils", "Monocytes"]',
 '{"high": ["Viral Infection", "CLL", "Lymphoma", "Tuberculosis", "Pertussis"], "low": ["HIV/AIDS", "Steroid Use", "Chemotherapy", "Lupus"]}',
 '%',
 '{"default": {"low": 20, "high": 40}}',
 '["Viral Infections", "HIV", "Tuberculosis", "Lymphoma"]'),

('Monocytes', '["Monocyte Count", "Monocytes %"]', 'Complete Blood Count',
 '["WBC Count", "Neutrophils", "Lymphocytes"]',
 '{"high": ["Chronic Infection", "Tuberculosis", "Autoimmune Disease", "Monocytic Leukemia"], "low": ["Aplastic Anemia", "Hairy Cell Leukemia"]}',
 '%',
 '{"default": {"low": 2, "high": 8}}',
 '["Tuberculosis", "Chronic Infections", "Autoimmune Disorders"]'),

('Eosinophils', '["Eosinophil Count", "Eosinophils %"]', 'Complete Blood Count',
 '["WBC Count", "Neutrophils", "Basophils"]',
 '{"high": ["Allergic Conditions", "Parasitic Infections", "Asthma", "Drug Reactions", "Eosinophilic Disorders"], "low": ["Cushing Syndrome", "Acute Stress"]}',
 '%',
 '{"default": {"low": 1, "high": 4}}',
 '["Allergies", "Asthma", "Parasitic Infections", "Drug Reactions"]'),

('Basophils', '["Basophil Count", "Basophils %"]', 'Complete Blood Count',
 '["WBC Count", "Eosinophils", "Neutrophils"]',
 '{"high": ["CML", "Myeloproliferative Disorders", "Allergic Reactions", "Hypothyroidism"], "low": ["Generally not clinically significant"]}',
 '%',
 '{"default": {"low": 0, "high": 1}}',
 '["CML", "Allergic Reactions", "Hypothyroidism"]'),

('ESR', '["Erythrocyte Sedimentation Rate", "Sed Rate"]', 'Complete Blood Count',
 '["CRP", "WBC Count", "Hemoglobin"]',
 '{"high": ["Infection", "Inflammation", "Autoimmune Disease", "Cancer", "Anemia", "Pregnancy", "Tuberculosis"], "low": ["Polycythemia", "Sickle Cell Disease", "CHF"]}',
 'mm/hr',
 '{"male": {"low": 0, "high": 15}, "female": {"low": 0, "high": 20}}',
 '["Rheumatoid Arthritis", "Lupus", "Tuberculosis", "Cancer", "Infections"]'),

-- ===================== Liver Function Tests =====================

('ALT', '["SGPT", "Alanine Transaminase", "Alanine Aminotransferase", "ALT (SGPT)"]', 'Liver Function',
 '["AST", "Alkaline Phosphatase", "GGT", "Total Bilirubin", "Direct Bilirubin", "Albumin", "Total Protein"]',
 '{"high": ["Fatty Liver (NAFLD/NASH)", "Hepatitis (Viral/Alcoholic)", "Drug-Induced Liver Injury", "Autoimmune Hepatitis", "Celiac Disease"], "low": ["Generally not clinically significant", "Vitamin B6 Deficiency"]}',
 'U/L',
 '{"male": {"low": 7, "high": 56}, "female": {"low": 7, "high": 45}}',
 '["Fatty Liver", "Hepatitis", "Alcohol-Related Liver Disease", "Drug-Induced Liver Injury", "Dengue", "Malaria"]'),

('AST', '["SGOT", "Aspartate Transaminase", "Aspartate Aminotransferase", "AST (SGOT)"]', 'Liver Function',
 '["ALT", "Alkaline Phosphatase", "GGT", "Total Bilirubin", "Direct Bilirubin", "Albumin"]',
 '{"high": ["Liver Disease", "Heart Attack", "Muscle Damage", "Pancreatitis", "Burns"], "low": ["Generally not clinically significant", "Vitamin B6 Deficiency"]}',
 'U/L',
 '{"male": {"low": 10, "high": 40}, "female": {"low": 9, "high": 32}}',
 '["Liver Disease", "Myocardial Infarction", "Muscle Injury", "Dengue"]'),

('Alkaline Phosphatase', '["ALP", "Alk Phos", "Alkaline Phos"]', 'Liver Function',
 '["ALT", "AST", "GGT", "Total Bilirubin", "Direct Bilirubin", "Serum Calcium"]',
 '{"high": ["Obstructive Jaundice", "Liver Metastases", "Bone Disease", "Paget Disease", "Hyperparathyroidism", "Pregnancy"], "low": ["Hypothyroidism", "Zinc Deficiency", "Malnutrition"]}',
 'U/L',
 '{"male": {"low": 44, "high": 147}, "female": {"low": 44, "high": 147}}',
 '["Obstructive Jaundice", "Bone Disease", "Paget Disease", "Liver Metastases"]'),

('GGT', '["Gamma GT", "GGTP", "Gamma-Glutamyl Transferase", "Gamma-Glutamyl Transpeptidase"]', 'Liver Function',
 '["ALT", "AST", "Alkaline Phosphatase", "Total Bilirubin"]',
 '{"high": ["Alcohol-Related Liver Disease", "Bile Duct Obstruction", "Hepatitis", "Pancreatitis", "Diabetes", "Drug-Induced"], "low": ["Generally not clinically significant"]}',
 'U/L',
 '{"male": {"low": 0, "high": 65}, "female": {"low": 0, "high": 45}}',
 '["Alcoholic Liver Disease", "Bile Duct Disease", "Pancreatitis", "Diabetes"]'),

('Total Bilirubin', '["S. Bilirubin (Total)", "Serum Bilirubin Total", "T. Bilirubin"]', 'Liver Function',
 '["Direct Bilirubin", "Indirect Bilirubin", "ALT", "AST", "Alkaline Phosphatase", "Albumin"]',
 '{"high": ["Jaundice", "Hepatitis", "Gilbert Syndrome", "Hemolytic Anemia", "Bile Duct Obstruction", "Neonatal Jaundice"], "low": ["Generally not clinically significant"]}',
 'mg/dL',
 '{"default": {"low": 0.1, "high": 1.2}}',
 '["Jaundice", "Hepatitis", "Gilbert Syndrome", "Hemolytic Anemia", "Bile Duct Stones"]'),

('Direct Bilirubin', '["Conjugated Bilirubin", "D. Bilirubin"]', 'Liver Function',
 '["Total Bilirubin", "Indirect Bilirubin", "ALT", "AST", "Alkaline Phosphatase"]',
 '{"high": ["Obstructive Jaundice", "Hepatitis", "Bile Duct Obstruction", "Dubin-Johnson Syndrome"], "low": ["Generally not clinically significant"]}',
 'mg/dL',
 '{"default": {"low": 0.0, "high": 0.3}}',
 '["Obstructive Jaundice", "Hepatitis", "Bile Duct Stones"]'),

('Indirect Bilirubin', '["Unconjugated Bilirubin"]', 'Liver Function',
 '["Total Bilirubin", "Direct Bilirubin", "Hemoglobin", "RBC Count"]',
 '{"high": ["Hemolytic Anemia", "Gilbert Syndrome", "Ineffective Erythropoiesis", "Neonatal Jaundice"], "low": ["Generally not clinically significant"]}',
 'mg/dL',
 '{"default": {"low": 0.1, "high": 0.9}}',
 '["Hemolytic Anemia", "Gilbert Syndrome", "Malaria"]'),

('Albumin', '["S. Albumin", "Serum Albumin"]', 'Liver Function',
 '["Total Protein", "Globulin", "A/G Ratio", "ALT", "AST"]',
 '{"high": ["Dehydration"], "low": ["Liver Disease", "Nephrotic Syndrome", "Malnutrition", "Chronic Inflammation", "Burns"]}',
 'g/dL',
 '{"default": {"low": 3.5, "high": 5.5}}',
 '["Liver Cirrhosis", "Nephrotic Syndrome", "Malnutrition", "Burns", "Chronic Inflammation"]'),

('Total Protein', '["S. Total Protein", "Serum Total Protein", "TP"]', 'Liver Function',
 '["Albumin", "Globulin", "A/G Ratio"]',
 '{"high": ["Dehydration", "Multiple Myeloma", "Chronic Infection", "Autoimmune Disease"], "low": ["Liver Disease", "Malnutrition", "Nephrotic Syndrome", "Malabsorption"]}',
 'g/dL',
 '{"default": {"low": 6.0, "high": 8.3}}',
 '["Liver Disease", "Kidney Disease", "Malnutrition", "Multiple Myeloma"]'),

('Globulin', '["S. Globulin", "Serum Globulin"]', 'Liver Function',
 '["Total Protein", "Albumin", "A/G Ratio"]',
 '{"high": ["Chronic Infection", "Multiple Myeloma", "Autoimmune Disease", "Liver Disease"], "low": ["Immunodeficiency", "Nephrotic Syndrome"]}',
 'g/dL',
 '{"default": {"low": 2.0, "high": 3.5}}',
 '["Chronic Infections", "Multiple Myeloma", "Autoimmune Disorders"]'),

('A/G Ratio', '["Albumin Globulin Ratio", "AG Ratio"]', 'Liver Function',
 '["Albumin", "Globulin", "Total Protein"]',
 '{"high": ["Generally not clinically significant — may indicate underproduction of globulins"], "low": ["Liver Disease", "Kidney Disease", "Multiple Myeloma", "Autoimmune Disease"]}',
 '',
 '{"default": {"low": 1.1, "high": 2.5}}',
 '["Liver Disease", "Kidney Disease", "Multiple Myeloma"]'),

-- ===================== Kidney Function Tests =====================

('Serum Creatinine', '["Sr. Creatinine", "S. Creatinine", "Creatinine"]', 'Kidney Function',
 '["Blood Urea Nitrogen", "eGFR", "Uric Acid", "Sodium", "Potassium"]',
 '{"high": ["Chronic Kidney Disease", "Acute Kidney Injury", "Dehydration", "Rhabdomyolysis", "High Protein Diet"], "low": ["Low Muscle Mass", "Malnutrition", "Liver Disease"]}',
 'mg/dL',
 '{"male": {"low": 0.7, "high": 1.3}, "female": {"low": 0.6, "high": 1.1}}',
 '["Chronic Kidney Disease", "Diabetes", "Hypertension", "Dehydration", "Drug Nephrotoxicity"]'),

('Blood Urea Nitrogen', '["BUN", "Blood Urea", "Urea", "S. Urea"]', 'Kidney Function',
 '["Serum Creatinine", "eGFR", "Uric Acid"]',
 '{"high": ["Kidney Disease", "Dehydration", "GI Bleeding", "High Protein Diet", "Heart Failure"], "low": ["Liver Disease", "Malnutrition", "Overhydration"]}',
 'mg/dL',
 '{"default": {"low": 7, "high": 20}}',
 '["Chronic Kidney Disease", "Dehydration", "Heart Failure", "GI Bleeding"]'),

('Uric Acid', '["Serum Uric Acid", "S. Uric Acid"]', 'Kidney Function',
 '["Serum Creatinine", "Blood Urea Nitrogen", "eGFR"]',
 '{"high": ["Gout", "Kidney Disease", "Metabolic Syndrome", "Leukemia", "Tumor Lysis Syndrome", "Diuretic Use"], "low": ["Fanconi Syndrome", "Wilson Disease"]}',
 'mg/dL',
 '{"male": {"low": 3.4, "high": 7.0}, "female": {"low": 2.4, "high": 6.0}}',
 '["Gout", "Kidney Disease", "Metabolic Syndrome", "Leukemia"]'),

('eGFR', '["Estimated GFR", "Glomerular Filtration Rate", "GFR"]', 'Kidney Function',
 '["Serum Creatinine", "Blood Urea Nitrogen", "Uric Acid"]',
 '{"high": ["Generally not concerning — indicates good kidney function"], "low": ["Chronic Kidney Disease", "Acute Kidney Injury", "Diabetic Nephropathy"]}',
 'mL/min/1.73m2',
 '{"default": {"low": 90, "high": 120}}',
 '["Chronic Kidney Disease", "Diabetes", "Hypertension"]'),

('Sodium', '["Na+", "Serum Sodium", "S. Sodium"]', 'Kidney Function',
 '["Potassium", "Chloride", "Blood Urea Nitrogen", "Serum Creatinine"]',
 '{"high": ["Dehydration", "Diabetes Insipidus", "Cushing Syndrome", "Hyperaldosteronism"], "low": ["SIADH", "Heart Failure", "Liver Cirrhosis", "Diuretic Use", "Addison Disease"]}',
 'mEq/L',
 '{"default": {"low": 136, "high": 145}}',
 '["Heart Failure", "Liver Cirrhosis", "SIADH", "Dehydration", "Kidney Disease"]'),

('Potassium', '["K+", "Serum Potassium", "S. Potassium"]', 'Kidney Function',
 '["Sodium", "Chloride", "Serum Creatinine", "eGFR"]',
 '{"high": ["Kidney Disease", "Addison Disease", "ACE Inhibitor Use", "Hemolysis", "Acidosis"], "low": ["Diarrhea", "Vomiting", "Diuretic Use", "Cushing Syndrome", "Alkalosis"]}',
 'mEq/L',
 '{"default": {"low": 3.5, "high": 5.0}}',
 '["Kidney Disease", "Diarrhea", "Vomiting", "Addison Disease", "Diuretic Use"]'),

('Chloride', '["Cl-", "Serum Chloride", "S. Chloride"]', 'Kidney Function',
 '["Sodium", "Potassium", "Serum Creatinine"]',
 '{"high": ["Dehydration", "Renal Tubular Acidosis", "Hyperparathyroidism"], "low": ["Vomiting", "SIADH", "Heart Failure", "Addison Disease"]}',
 'mEq/L',
 '{"default": {"low": 98, "high": 106}}',
 '["Dehydration", "Vomiting", "Kidney Disease"]'),

('Serum Calcium', '["Calcium", "S. Calcium", "Total Calcium"]', 'Kidney Function',
 '["Serum Phosphorus", "Alkaline Phosphatase", "Vitamin D (25-OH)", "PTH"]',
 '{"high": ["Hyperparathyroidism", "Cancer", "Vitamin D Toxicity", "Sarcoidosis", "Thiazide Diuretics"], "low": ["Hypoparathyroidism", "Vitamin D Deficiency", "Chronic Kidney Disease", "Pancreatitis"]}',
 'mg/dL',
 '{"default": {"low": 8.5, "high": 10.5}}',
 '["Hyperparathyroidism", "Cancer", "Vitamin D Deficiency", "Chronic Kidney Disease"]'),

('Serum Phosphorus', '["Phosphorus", "S. Phosphorus", "Inorganic Phosphorus"]', 'Kidney Function',
 '["Serum Calcium", "Vitamin D (25-OH)", "Alkaline Phosphatase"]',
 '{"high": ["Chronic Kidney Disease", "Hypoparathyroidism", "Vitamin D Toxicity", "Tumor Lysis Syndrome"], "low": ["Hyperparathyroidism", "Vitamin D Deficiency", "Malabsorption", "Refeeding Syndrome"]}',
 'mg/dL',
 '{"default": {"low": 2.5, "high": 4.5}}',
 '["Chronic Kidney Disease", "Hyperparathyroidism", "Vitamin D Deficiency"]'),

-- ===================== Lipid Profile =====================

('Total Cholesterol', '["S. Cholesterol", "Serum Cholesterol", "TC"]', 'Lipid Profile',
 '["LDL Cholesterol", "HDL Cholesterol", "Triglycerides", "VLDL Cholesterol", "Total Cholesterol/HDL Ratio"]',
 '{"high": ["Hyperlipidemia", "Hypothyroidism", "Nephrotic Syndrome", "Familial Hypercholesterolemia", "Obesity"], "low": ["Hyperthyroidism", "Liver Disease", "Malnutrition", "Malabsorption"]}',
 'mg/dL',
 '{"default": {"low": 0, "high": 200}}',
 '["Cardiovascular Disease", "Hypothyroidism", "Diabetes", "Obesity"]'),

('LDL Cholesterol', '["LDL", "LDL-C", "LDL Cholesterol (Direct)", "Low Density Lipoprotein"]', 'Lipid Profile',
 '["Total Cholesterol", "HDL Cholesterol", "Triglycerides", "VLDL Cholesterol"]',
 '{"high": ["Cardiovascular Disease Risk", "Familial Hypercholesterolemia", "Hypothyroidism", "Nephrotic Syndrome"], "low": ["Hyperthyroidism", "Malabsorption", "Liver Disease"]}',
 'mg/dL',
 '{"default": {"low": 0, "high": 100}}',
 '["Cardiovascular Disease", "Atherosclerosis", "Diabetes"]'),

('HDL Cholesterol', '["HDL", "HDL-C", "High Density Lipoprotein"]', 'Lipid Profile',
 '["Total Cholesterol", "LDL Cholesterol", "Triglycerides", "Total Cholesterol/HDL Ratio"]',
 '{"high": ["Generally protective — associated with lower cardiovascular risk"], "low": ["Cardiovascular Disease Risk", "Metabolic Syndrome", "Sedentary Lifestyle", "Smoking", "Obesity"]}',
 'mg/dL',
 '{"male": {"low": 40, "high": 200}, "female": {"low": 50, "high": 200}}',
 '["Cardiovascular Disease", "Metabolic Syndrome", "Diabetes"]'),

('Triglycerides', '["TG", "S. Triglycerides", "Serum Triglycerides"]', 'Lipid Profile',
 '["Total Cholesterol", "LDL Cholesterol", "HDL Cholesterol", "VLDL Cholesterol", "Fasting Glucose"]',
 '{"high": ["Metabolic Syndrome", "Diabetes", "Obesity", "Alcohol Excess", "Hypothyroidism", "Pancreatitis Risk"], "low": ["Hyperthyroidism", "Malnutrition", "Malabsorption"]}',
 'mg/dL',
 '{"default": {"low": 0, "high": 150}}',
 '["Diabetes", "Metabolic Syndrome", "Obesity", "Pancreatitis", "Hypothyroidism"]'),

('VLDL Cholesterol', '["VLDL", "Very Low Density Lipoprotein"]', 'Lipid Profile',
 '["Total Cholesterol", "LDL Cholesterol", "HDL Cholesterol", "Triglycerides"]',
 '{"high": ["Metabolic Syndrome", "Diabetes", "Obesity"], "low": ["Generally not clinically significant"]}',
 'mg/dL',
 '{"default": {"low": 2, "high": 30}}',
 '["Metabolic Syndrome", "Diabetes", "Obesity"]'),

('Total Cholesterol/HDL Ratio', '["TC/HDL Ratio", "Cholesterol Ratio", "Atherogenic Index"]', 'Lipid Profile',
 '["Total Cholesterol", "HDL Cholesterol", "LDL Cholesterol"]',
 '{"high": ["Increased Cardiovascular Risk"], "low": ["Lower Cardiovascular Risk"]}',
 '',
 '{"male": {"low": 0, "high": 5.0}, "female": {"low": 0, "high": 4.5}}',
 '["Cardiovascular Disease"]'),

-- ===================== Blood Sugar / Diabetes Panel =====================

('Fasting Glucose', '["FBS", "Fasting Blood Sugar", "Blood Sugar Fasting", "Fasting Blood Glucose", "FBG"]', 'Blood Sugar',
 '["Post-Prandial Glucose", "HbA1c", "Fasting Insulin", "HOMA-IR"]',
 '{"high": ["Diabetes Mellitus", "Prediabetes", "Cushing Syndrome", "Stress Hyperglycemia", "Pancreatitis"], "low": ["Insulinoma", "Adrenal Insufficiency", "Liver Disease", "Excessive Insulin"]}',
 'mg/dL',
 '{"default": {"low": 70, "high": 100}}',
 '["Diabetes", "Prediabetes", "Metabolic Syndrome", "PCOS", "Cushing Syndrome"]'),

('Post-Prandial Glucose', '["PPBS", "Post Prandial Blood Sugar", "Blood Sugar PP", "PP Glucose", "PPG"]', 'Blood Sugar',
 '["Fasting Glucose", "HbA1c", "Fasting Insulin"]',
 '{"high": ["Diabetes Mellitus", "Impaired Glucose Tolerance", "Prediabetes"], "low": ["Reactive Hypoglycemia", "Dumping Syndrome"]}',
 'mg/dL',
 '{"default": {"low": 70, "high": 140}}',
 '["Diabetes", "Prediabetes", "Metabolic Syndrome"]'),

('HbA1c', '["Glycated Hemoglobin", "Glycosylated Hemoglobin", "A1c", "Hemoglobin A1c"]', 'Blood Sugar',
 '["Fasting Glucose", "Post-Prandial Glucose", "Fasting Insulin", "HOMA-IR"]',
 '{"high": ["Diabetes Mellitus (poor control)", "Prediabetes", "Iron Deficiency may falsely elevate"], "low": ["Hemolytic Anemia may falsely lower", "Recent Blood Transfusion", "Chronic Kidney Disease"]}',
 '%',
 '{"default": {"low": 4.0, "high": 5.6}}',
 '["Diabetes", "Prediabetes"]'),

('Fasting Insulin', '["Serum Insulin", "Insulin Fasting", "S. Insulin"]', 'Blood Sugar',
 '["Fasting Glucose", "HbA1c", "HOMA-IR"]',
 '{"high": ["Insulin Resistance", "Metabolic Syndrome", "PCOS", "Insulinoma", "Type 2 Diabetes Early"], "low": ["Type 1 Diabetes", "Late Type 2 Diabetes", "Pancreatectomy"]}',
 'uIU/mL',
 '{"default": {"low": 2.6, "high": 24.9}}',
 '["Insulin Resistance", "PCOS", "Metabolic Syndrome", "Type 2 Diabetes"]'),

('HOMA-IR', '["Homeostatic Model Assessment", "Insulin Resistance Index"]', 'Blood Sugar',
 '["Fasting Glucose", "Fasting Insulin", "HbA1c"]',
 '{"high": ["Insulin Resistance", "Metabolic Syndrome", "PCOS", "Pre-Diabetes"], "low": ["Good Insulin Sensitivity"]}',
 '',
 '{"default": {"low": 0, "high": 2.5}}',
 '["Insulin Resistance", "Metabolic Syndrome", "PCOS", "Type 2 Diabetes"]'),

-- ===================== Thyroid Profile =====================

('TSH', '["Thyroid Stimulating Hormone", "Thyrotropin", "S. TSH"]', 'Thyroid',
 '["Free T3", "Free T4", "Total T3", "Total T4"]',
 '{"high": ["Hypothyroidism (Primary)", "Hashimoto Thyroiditis", "Iodine Deficiency", "Pituitary Adenoma (rare)"], "low": ["Hyperthyroidism", "Graves Disease", "Toxic Nodular Goiter", "Excessive Thyroid Medication"]}',
 'uIU/mL',
 '{"default": {"low": 0.4, "high": 4.0}}',
 '["Hypothyroidism", "Hyperthyroidism", "Hashimoto Thyroiditis", "Graves Disease", "Pregnancy"]'),

('Free T3', '["FT3", "Free Triiodothyronine"]', 'Thyroid',
 '["TSH", "Free T4", "Total T3", "Total T4"]',
 '{"high": ["Hyperthyroidism", "Graves Disease", "T3 Thyrotoxicosis"], "low": ["Hypothyroidism", "Non-Thyroidal Illness (Sick Euthyroid)", "Malnutrition"]}',
 'pg/mL',
 '{"default": {"low": 2.0, "high": 4.4}}',
 '["Hyperthyroidism", "Hypothyroidism", "Graves Disease"]'),

('Free T4', '["FT4", "Free Thyroxine"]', 'Thyroid',
 '["TSH", "Free T3", "Total T3", "Total T4"]',
 '{"high": ["Hyperthyroidism", "Graves Disease", "Thyroiditis", "Excessive Levothyroxine"], "low": ["Hypothyroidism", "Pituitary Insufficiency", "Iodine Deficiency"]}',
 'ng/dL',
 '{"default": {"low": 0.8, "high": 1.8}}',
 '["Hypothyroidism", "Hyperthyroidism", "Graves Disease"]'),

('Total T3', '["T3", "Triiodothyronine Total", "Triiodothyronine"]', 'Thyroid',
 '["TSH", "Total T4", "Free T3", "Free T4"]',
 '{"high": ["Hyperthyroidism", "Pregnancy", "Estrogen Therapy"], "low": ["Hypothyroidism", "Non-Thyroidal Illness", "Malnutrition"]}',
 'ng/dL',
 '{"default": {"low": 80, "high": 200}}',
 '["Hyperthyroidism", "Hypothyroidism"]'),

('Total T4', '["T4", "Thyroxine Total", "Thyroxine"]', 'Thyroid',
 '["TSH", "Total T3", "Free T3", "Free T4"]',
 '{"high": ["Hyperthyroidism", "Pregnancy", "Estrogen Use", "Hepatitis"], "low": ["Hypothyroidism", "Pituitary Insufficiency"]}',
 'ug/dL',
 '{"default": {"low": 4.5, "high": 12.0}}',
 '["Hypothyroidism", "Hyperthyroidism"]'),

-- ===================== Vitamins & Iron Studies =====================

('Vitamin D (25-OH)', '["Vitamin D", "25-Hydroxy Vitamin D", "25-OH Vitamin D", "Cholecalciferol"]', 'Vitamins',
 '["Serum Calcium", "Serum Phosphorus", "Alkaline Phosphatase"]',
 '{"high": ["Vitamin D Toxicity", "Granulomatous Disease"], "low": ["Vitamin D Deficiency", "Osteomalacia", "Rickets", "Osteoporosis Risk", "Chronic Kidney Disease"]}',
 'ng/mL',
 '{"default": {"low": 30, "high": 100}}',
 '["Vitamin D Deficiency", "Osteoporosis", "Rickets", "Chronic Kidney Disease"]'),

('Vitamin B12', '["Cyanocobalamin", "Cobalamin", "B12"]', 'Vitamins',
 '["Folate", "Hemoglobin", "MCV", "Homocysteine"]',
 '{"high": ["Liver Disease", "Myeloproliferative Disorders", "Supplementation"], "low": ["Pernicious Anemia", "Vegetarian/Vegan Diet", "Malabsorption", "Crohn Disease", "Celiac Disease"]}',
 'pg/mL',
 '{"default": {"low": 200, "high": 900}}',
 '["Pernicious Anemia", "Vegetarian Diet Deficiency", "Celiac Disease", "Crohn Disease"]'),

('Folate', '["Folic Acid", "Serum Folate", "Vitamin B9"]', 'Vitamins',
 '["Vitamin B12", "Hemoglobin", "MCV", "Homocysteine"]',
 '{"high": ["Supplementation", "Generally not concerning"], "low": ["Folate Deficiency Anemia", "Malnutrition", "Pregnancy", "Alcoholism", "Celiac Disease"]}',
 'ng/mL',
 '{"default": {"low": 2.7, "high": 17.0}}',
 '["Megaloblastic Anemia", "Pregnancy", "Alcoholism", "Celiac Disease"]'),

('Ferritin', '["S. Ferritin", "Serum Ferritin"]', 'Vitamins',
 '["Serum Iron", "TIBC", "Transferrin Saturation", "Hemoglobin"]',
 '{"high": ["Hemochromatosis", "Chronic Inflammation", "Liver Disease", "Infection", "Malignancy"], "low": ["Iron Deficiency", "Iron Deficiency Anemia"]}',
 'ng/mL',
 '{"male": {"low": 12, "high": 300}, "female": {"low": 12, "high": 150}}',
 '["Iron Deficiency Anemia", "Hemochromatosis", "Chronic Inflammation", "Liver Disease"]'),

('Serum Iron', '["Iron", "S. Iron"]', 'Vitamins',
 '["Ferritin", "TIBC", "Transferrin Saturation", "Hemoglobin"]',
 '{"high": ["Hemochromatosis", "Iron Poisoning", "Hemolytic Anemia", "Liver Disease"], "low": ["Iron Deficiency Anemia", "Chronic Disease", "Malabsorption"]}',
 'ug/dL',
 '{"male": {"low": 65, "high": 175}, "female": {"low": 50, "high": 170}}',
 '["Iron Deficiency Anemia", "Hemochromatosis", "Chronic Disease"]'),

('TIBC', '["Total Iron Binding Capacity"]', 'Vitamins',
 '["Serum Iron", "Ferritin", "Transferrin Saturation"]',
 '{"high": ["Iron Deficiency Anemia", "Pregnancy"], "low": ["Chronic Disease", "Hemochromatosis", "Liver Disease", "Malnutrition"]}',
 'ug/dL',
 '{"default": {"low": 250, "high": 370}}',
 '["Iron Deficiency Anemia", "Chronic Disease", "Hemochromatosis"]'),

('Transferrin Saturation', '["TSAT", "Iron Saturation"]', 'Vitamins',
 '["Serum Iron", "TIBC", "Ferritin"]',
 '{"high": ["Hemochromatosis", "Iron Overload", "Hemolytic Anemia"], "low": ["Iron Deficiency Anemia", "Chronic Disease"]}',
 '%',
 '{"default": {"low": 20, "high": 50}}',
 '["Iron Deficiency Anemia", "Hemochromatosis"]'),

-- ===================== Cardiac Markers =====================

('hsCRP', '["High Sensitivity CRP", "hs-CRP", "Cardiac CRP"]', 'Cardiac Markers',
 '["Homocysteine", "Lipoprotein(a)", "Total Cholesterol", "LDL Cholesterol"]',
 '{"high": ["Cardiovascular Risk", "Chronic Inflammation", "Infection", "Autoimmune Disease"], "low": ["Lower Cardiovascular Risk"]}',
 'mg/L',
 '{"default": {"low": 0, "high": 3.0}}',
 '["Cardiovascular Disease", "Chronic Inflammation", "Metabolic Syndrome"]'),

('Homocysteine', '["Serum Homocysteine", "S. Homocysteine"]', 'Cardiac Markers',
 '["Vitamin B12", "Folate", "hsCRP", "Lipoprotein(a)"]',
 '{"high": ["Cardiovascular Disease Risk", "Vitamin B12 Deficiency", "Folate Deficiency", "Hypothyroidism", "Chronic Kidney Disease"], "low": ["Generally not clinically significant"]}',
 'umol/L',
 '{"default": {"low": 5, "high": 15}}',
 '["Cardiovascular Disease", "Vitamin B12 Deficiency", "Folate Deficiency", "Stroke"]'),

('Lipoprotein(a)', '["Lp(a)", "Lipoprotein A"]', 'Cardiac Markers',
 '["LDL Cholesterol", "Total Cholesterol", "hsCRP", "Homocysteine"]',
 '{"high": ["Increased Cardiovascular Risk", "Genetic Predisposition", "Aortic Stenosis Risk"], "low": ["Generally not clinically significant"]}',
 'nmol/L',
 '{"default": {"low": 0, "high": 75}}',
 '["Cardiovascular Disease", "Aortic Stenosis"]'),

('Troponin', '["Troponin I", "Troponin T", "cTnI", "cTnT", "High Sensitivity Troponin"]', 'Cardiac Markers',
 '["CK-MB", "BNP", "hsCRP"]',
 '{"high": ["Myocardial Infarction", "Myocarditis", "Heart Failure", "Pulmonary Embolism", "Renal Failure"], "low": ["Normal — no cardiac injury"]}',
 'ng/mL',
 '{"default": {"low": 0, "high": 0.04}}',
 '["Myocardial Infarction", "Myocarditis", "Heart Failure"]'),

('CK-MB', '["Creatine Kinase MB", "CK MB Fraction"]', 'Cardiac Markers',
 '["Troponin", "BNP", "hsCRP"]',
 '{"high": ["Myocardial Infarction", "Myocarditis", "Cardiac Surgery", "Rhabdomyolysis"], "low": ["Generally not clinically significant"]}',
 'U/L',
 '{"default": {"low": 0, "high": 25}}',
 '["Myocardial Infarction", "Myocarditis"]'),

('BNP', '["Brain Natriuretic Peptide", "NT-proBNP", "B-type Natriuretic Peptide"]', 'Cardiac Markers',
 '["Troponin", "CK-MB", "hsCRP"]',
 '{"high": ["Heart Failure", "Pulmonary Embolism", "Renal Failure", "Atrial Fibrillation"], "low": ["Normal cardiac function", "Obesity may lower values"]}',
 'pg/mL',
 '{"default": {"low": 0, "high": 100}}',
 '["Heart Failure", "Pulmonary Embolism", "Atrial Fibrillation"]'),

-- ===================== Hormones =====================

('FSH', '["Follicle Stimulating Hormone"]', 'Hormones',
 '["LH", "Estradiol", "Progesterone", "AMH", "Testosterone"]',
 '{"high": ["Menopause", "Primary Ovarian Failure", "Primary Testicular Failure", "Turner Syndrome"], "low": ["Pituitary Disorders", "PCOS", "Hypogonadotropic Hypogonadism"]}',
 'mIU/mL',
 '{"male": {"low": 1.5, "high": 12.4}, "female": {"low": 3.5, "high": 12.5}}',
 '["Menopause", "PCOS", "Infertility", "Pituitary Disorders"]'),

('LH', '["Luteinizing Hormone"]', 'Hormones',
 '["FSH", "Estradiol", "Progesterone", "Testosterone"]',
 '{"high": ["Menopause", "PCOS", "Primary Gonadal Failure"], "low": ["Pituitary Disorders", "Kallmann Syndrome"]}',
 'mIU/mL',
 '{"male": {"low": 1.7, "high": 8.6}, "female": {"low": 2.4, "high": 12.6}}',
 '["PCOS", "Menopause", "Infertility", "Pituitary Disorders"]'),

('Estradiol', '["E2", "Serum Estradiol"]', 'Hormones',
 '["FSH", "LH", "Progesterone", "AMH"]',
 '{"high": ["Estrogen-Producing Tumors", "Liver Disease", "Obesity"], "low": ["Menopause", "Primary Ovarian Failure", "Anorexia", "Turner Syndrome"]}',
 'pg/mL',
 '{"male": {"low": 10, "high": 40}, "female": {"low": 15, "high": 350}}',
 '["Menopause", "PCOS", "Infertility", "Estrogen-Dependent Cancers"]'),

('Progesterone', '["Serum Progesterone"]', 'Hormones',
 '["FSH", "LH", "Estradiol"]',
 '{"high": ["Pregnancy", "Ovarian Cysts", "Adrenal Disorders"], "low": ["Anovulation", "Luteal Phase Defect", "Threatened Miscarriage"]}',
 'ng/mL',
 '{"male": {"low": 0.2, "high": 1.4}, "female": {"low": 0.1, "high": 25.0}}',
 '["Pregnancy", "Infertility", "Anovulation", "Menstrual Irregularities"]'),

('Testosterone', '["Total Testosterone", "Serum Testosterone"]', 'Hormones',
 '["FSH", "LH", "DHEA-S", "Prolactin"]',
 '{"high": ["PCOS (in women)", "Adrenal Tumors", "Steroid Use", "Congenital Adrenal Hyperplasia"], "low": ["Hypogonadism", "Pituitary Disorders", "Aging", "Klinefelter Syndrome"]}',
 'ng/dL',
 '{"male": {"low": 270, "high": 1070}, "female": {"low": 15, "high": 70}}',
 '["Hypogonadism", "PCOS", "Infertility", "Erectile Dysfunction"]'),

('Prolactin', '["Serum Prolactin", "PRL"]', 'Hormones',
 '["TSH", "FSH", "LH", "Estradiol"]',
 '{"high": ["Prolactinoma", "Pituitary Adenoma", "Hypothyroidism", "PCOS", "Medications (antipsychotics)", "Pregnancy"], "low": ["Sheehan Syndrome", "Pituitary Insufficiency"]}',
 'ng/mL',
 '{"male": {"low": 2.0, "high": 18.0}, "female": {"low": 2.0, "high": 29.0}}',
 '["Prolactinoma", "PCOS", "Hypothyroidism", "Infertility"]'),

('DHEA-S', '["DHEA Sulfate", "Dehydroepiandrosterone Sulfate"]', 'Hormones',
 '["Testosterone", "Cortisol", "FSH", "LH"]',
 '{"high": ["PCOS", "Congenital Adrenal Hyperplasia", "Adrenal Tumors"], "low": ["Adrenal Insufficiency", "Aging"]}',
 'ug/dL',
 '{"male": {"low": 80, "high": 560}, "female": {"low": 35, "high": 430}}',
 '["PCOS", "Adrenal Disorders", "Congenital Adrenal Hyperplasia"]'),

('AMH', '["Anti-Mullerian Hormone", "Anti-Müllerian Hormone"]', 'Hormones',
 '["FSH", "LH", "Estradiol"]',
 '{"high": ["PCOS", "Granulosa Cell Tumors"], "low": ["Diminished Ovarian Reserve", "Menopause Approaching", "Primary Ovarian Insufficiency"]}',
 'ng/mL',
 '{"female": {"low": 1.0, "high": 5.0}, "male": {"low": 0.7, "high": 19.0}}',
 '["PCOS", "Infertility", "Premature Ovarian Failure"]'),

('Cortisol', '["Serum Cortisol", "Morning Cortisol"]', 'Hormones',
 '["DHEA-S", "ACTH"]',
 '{"high": ["Cushing Syndrome", "Stress", "Steroid Use", "Pituitary Adenoma"], "low": ["Addison Disease", "Adrenal Insufficiency", "Pituitary Insufficiency"]}',
 'ug/dL',
 '{"default": {"low": 6.0, "high": 18.0}}',
 '["Cushing Syndrome", "Addison Disease", "Adrenal Insufficiency"]'),

-- ===================== Inflammatory Markers =====================

('CRP', '["C-Reactive Protein"]', 'Inflammatory Markers',
 '["ESR", "WBC Count", "Procalcitonin"]',
 '{"high": ["Infection", "Inflammation", "Autoimmune Disease", "Cardiovascular Risk", "Trauma", "Cancer"], "low": ["Normal — no significant inflammation"]}',
 'mg/L',
 '{"default": {"low": 0, "high": 10}}',
 '["Infections", "Rheumatoid Arthritis", "Lupus", "IBD", "Cardiovascular Disease"]'),

('Procalcitonin', '["PCT"]', 'Inflammatory Markers',
 '["CRP", "ESR", "WBC Count"]',
 '{"high": ["Bacterial Sepsis", "Severe Bacterial Infection", "Multi-Organ Failure"], "low": ["Normal — no systemic bacterial infection"]}',
 'ng/mL',
 '{"default": {"low": 0, "high": 0.1}}',
 '["Sepsis", "Bacterial Infections", "Pneumonia"]'),

-- ===================== Other / Infectious / Urine =====================

('HBsAg', '["Hepatitis B Surface Antigen", "Australia Antigen"]', 'Infectious Disease',
 '["Anti-HCV", "ALT", "AST"]',
 '{"high": ["Hepatitis B Infection (Active)"], "low": ["No active Hepatitis B infection"]}',
 '',
 '{}',
 '["Hepatitis B"]'),

('Anti-HCV', '["Hepatitis C Antibody", "HCV Antibody", "Anti-HCV Ab"]', 'Infectious Disease',
 '["HBsAg", "ALT", "AST"]',
 '{"high": ["Hepatitis C Infection (Current or Past)"], "low": ["No Hepatitis C exposure detected"]}',
 '',
 '{}',
 '["Hepatitis C"]'),

('HIV', '["HIV 1&2 Antibody", "HIV Ag/Ab Combo", "HIV Test", "HIV Screening"]', 'Infectious Disease',
 '["WBC Count", "Lymphocytes"]',
 '{"high": ["HIV Infection"], "low": ["No HIV infection detected"]}',
 '',
 '{}',
 '["HIV/AIDS"]'),

('VDRL', '["Venereal Disease Research Laboratory", "RPR", "Syphilis Test"]', 'Infectious Disease',
 '["HIV"]',
 '{"high": ["Syphilis Infection", "False Positive possible in Lupus, Pregnancy"], "low": ["No syphilis detected"]}',
 '',
 '{}',
 '["Syphilis"]'),

('Blood Group', '["ABO Blood Group", "Blood Type", "ABO Rh Typing"]', 'Other',
 '[]',
 '{}',
 '',
 '{}',
 '[]'),

('Urine pH', '["pH (Urine)"]', 'Urine Analysis',
 '["Urine Specific Gravity", "Urine Protein", "Urine Glucose"]',
 '{"high": ["Urinary Tract Infection", "Renal Tubular Acidosis", "Vegetarian Diet"], "low": ["Metabolic Acidosis", "Diabetic Ketoacidosis", "Dehydration", "High Protein Diet"]}',
 '',
 '{"default": {"low": 4.5, "high": 8.0}}',
 '["UTI", "Kidney Stones", "Metabolic Acidosis"]'),

('Urine Specific Gravity', '["Sp. Gravity (Urine)"]', 'Urine Analysis',
 '["Urine pH", "Urine Protein", "Blood Urea Nitrogen", "Serum Creatinine"]',
 '{"high": ["Dehydration", "SIADH", "Heart Failure", "Glycosuria"], "low": ["Diabetes Insipidus", "Excessive Fluid Intake", "Renal Tubular Damage"]}',
 '',
 '{"default": {"low": 1.005, "high": 1.030}}',
 '["Dehydration", "Diabetes Insipidus", "Kidney Disease"]'),

('Urine Protein', '["Protein (Urine)", "Urine Albumin"]', 'Urine Analysis',
 '["Serum Creatinine", "eGFR", "Urine Specific Gravity"]',
 '{"high": ["Nephrotic Syndrome", "Diabetic Nephropathy", "UTI", "Preeclampsia", "Multiple Myeloma"], "low": ["Normal"]}',
 '',
 '{}',
 '["Kidney Disease", "Diabetes", "Preeclampsia", "UTI"]'),

('Urine Glucose', '["Glucose (Urine)", "Sugar (Urine)"]', 'Urine Analysis',
 '["Fasting Glucose", "HbA1c", "Urine Protein"]',
 '{"high": ["Diabetes Mellitus (uncontrolled)", "Renal Glycosuria", "Pregnancy"], "low": ["Normal"]}',
 '',
 '{}',
 '["Diabetes", "Renal Glycosuria"]'),

('PSA', '["Prostate Specific Antigen", "Total PSA", "S. PSA"]', 'Other',
 '[]',
 '{"high": ["Benign Prostatic Hyperplasia", "Prostate Cancer", "Prostatitis", "Urinary Retention"], "low": ["Generally not clinically significant"]}',
 'ng/mL',
 '{"male": {"low": 0, "high": 4.0}}',
 '["Prostate Cancer", "BPH", "Prostatitis"]'),

('Random Glucose', '["RBS", "Random Blood Sugar", "Blood Sugar Random"]', 'Blood Sugar',
 '["Fasting Glucose", "Post-Prandial Glucose", "HbA1c"]',
 '{"high": ["Diabetes Mellitus", "Stress Hyperglycemia"], "low": ["Hypoglycemia", "Insulinoma"]}',
 'mg/dL',
 '{"default": {"low": 70, "high": 140}}',
 '["Diabetes", "Hypoglycemia"]');
