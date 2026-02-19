-- ============================================================
-- Expand test_catalog: Add commonly occurring tests that are
-- missing from the catalog and causing backfill skips.
-- These are tests found in user reports but not in the catalog.
-- ============================================================

-- GFR Category (qualitative CKD staging derived from eGFR)
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('GFR Category', '["GFR Stage", "CKD Stage", "eGFR Category", "eGFR Stage", "Kidney Stage"]', 'Kidney Function',
 '["eGFR", "Serum Creatinine", "Blood Urea Nitrogen"]',
 '{"high": ["Normal kidney function (G1)"], "low": ["Chronic Kidney Disease staging: G1 (>=90), G2 (60-89), G3a (45-59), G3b (30-44), G4 (15-29), G5 (<15)"]}',
 '',
 '{}',
 '["Chronic Kidney Disease", "Diabetic Nephropathy", "Hypertension"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- Urine Specific Gravity
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Urine Specific Gravity', '["Specific Gravity (Urine)", "SG (Urine)", "Urine SG"]', 'Urine Analysis',
 '["Urine Colour", "Urine pH"]',
 '{"high": ["Dehydration", "Glycosuria", "Proteinuria", "SIADH"], "low": ["Diabetes Insipidus", "Overhydration", "Renal Failure"]}',
 '',
 '{"default": {"low": 1.005, "high": 1.030}}',
 '["Dehydration", "Diabetes Insipidus", "Kidney Disease"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- Urine pH
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Urine pH', '["pH (Urine)"]', 'Urine Analysis',
 '["Urine Specific Gravity", "Urine Colour"]',
 '{"high": ["UTI (urea-splitting bacteria)", "Renal Tubular Acidosis", "Vegetarian Diet"], "low": ["Diabetes", "Starvation", "Diarrhea", "High Protein Diet"]}',
 '',
 '{"default": {"low": 4.5, "high": 8.0}}',
 '["UTI", "Kidney Stones", "Diabetes"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- Urine Protein
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Urine Protein', '["Protein (Urine)", "Urine Albumin", "Proteinuria"]', 'Urine Analysis',
 '["Urine Microalbumin", "ACR", "Serum Albumin"]',
 '{"high": ["Nephrotic Syndrome", "Diabetic Nephropathy", "Glomerulonephritis", "Preeclampsia", "UTI"], "low": ["Normal"]}',
 '',
 '{}',
 '["Nephrotic Syndrome", "Diabetic Nephropathy", "CKD"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- Urine Glucose
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Urine Glucose', '["Glucose (Urine)", "Sugar (Urine)", "Urine Sugar"]', 'Urine Analysis',
 '["Fasting Glucose", "HbA1c", "Urine Ketones"]',
 '{"high": ["Diabetes Mellitus", "Renal Glycosuria", "Cushing Syndrome", "Pregnancy"], "low": ["Normal"]}',
 '',
 '{}',
 '["Diabetes", "Renal Glycosuria"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- AST/ALT Ratio (De Ritis Ratio)
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('AST/ALT Ratio', '["De Ritis Ratio", "SGOT/SGPT Ratio", "AST ALT Ratio"]', 'Liver Function',
 '["AST", "ALT", "GGT"]',
 '{"high": ["Alcoholic Liver Disease (>2)", "Cirrhosis", "Cardiac Damage"], "low": ["NAFLD (<1)", "Viral Hepatitis"]}',
 '',
 '{"default": {"low": 0.7, "high": 1.5}}',
 '["Alcoholic Liver Disease", "NAFLD", "Cirrhosis"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- CK-MB (Cardiac)
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('CK-MB', '["Creatine Kinase MB", "CK MB", "CKMB"]', 'Cardiac Markers',
 '["CPK", "Troponin", "LDH"]',
 '{"high": ["Myocardial Infarction", "Myocarditis", "Cardiac Surgery"], "low": ["Normal"]}',
 'U/L',
 '{"default": {"low": 0, "high": 25}}',
 '["Myocardial Infarction", "Myocarditis"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- Troponin I
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Troponin I', '["Troponin", "cTnI", "Cardiac Troponin I", "High Sensitivity Troponin"]', 'Cardiac Markers',
 '["CK-MB", "CPK", "LDH"]',
 '{"high": ["Myocardial Infarction", "Myocarditis", "PE", "Renal Failure", "Sepsis"], "low": ["Normal"]}',
 'ng/mL',
 '{"default": {"low": 0, "high": 0.04}}',
 '["Myocardial Infarction", "Myocarditis", "PE"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- D-Dimer
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('D-Dimer', '["D Dimer", "DDimer", "Fibrin Degradation Products"]', 'Cardiac Markers',
 '["Troponin I", "PT", "aPTT"]',
 '{"high": ["DVT", "Pulmonary Embolism", "DIC", "Post-Surgery", "Pregnancy", "COVID-19"], "low": ["Normal — rules out thrombosis"]}',
 'ng/mL',
 '{"default": {"low": 0, "high": 500}}',
 '["DVT", "Pulmonary Embolism", "DIC"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- Urine Others (catch-all for "Others" seen in urine reports)
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Urine Others', '["Others (Urine)", "Other Findings (Urine)"]', 'Urine Analysis',
 '["Pus Cells (Urine)", "Bacteria (Urine)"]',
 '{"high": ["Various — depends on specific finding"], "low": ["Normal"]}',
 '',
 '{}',
 '["Various"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- Random Blood Sugar
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Random Blood Sugar', '["Random Glucose", "RBS", "Random Blood Glucose", "Blood Sugar Random"]', 'Blood Sugar',
 '["Fasting Glucose", "HbA1c", "Post-Prandial Glucose"]',
 '{"high": ["Diabetes Mellitus", "Stress Hyperglycemia"], "low": ["Hypoglycemia", "Insulinoma"]}',
 'mg/dL',
 '{"default": {"low": 70, "high": 140}}',
 '["Diabetes", "Hypoglycemia"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- PDW (Platelet Distribution Width)
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('PDW', '["Platelet Distribution Width"]', 'Complete Blood Count',
 '["Platelet Count", "MPV"]',
 '{"high": ["Platelet Activation", "Myeloproliferative Disorders"], "low": ["Generally not significant"]}',
 'fL',
 '{"default": {"low": 9.0, "high": 17.0}}',
 '["Myeloproliferative Disorders"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- PCT (Plateletcrit)
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Plateletcrit', '["PCT", "Platelet Crit"]', 'Complete Blood Count',
 '["Platelet Count", "MPV", "PDW"]',
 '{"high": ["Myeloproliferative Disorders", "Iron Deficiency"], "low": ["Thrombocytopenia"]}',
 '%',
 '{"default": {"low": 0.15, "high": 0.40}}',
 '["Myeloproliferative Disorders", "Iron Deficiency"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- P-LCR (Platelet Large Cell Ratio)
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('P-LCR', '["Platelet Large Cell Ratio", "PLCR"]', 'Complete Blood Count',
 '["Platelet Count", "MPV", "PDW"]',
 '{"high": ["Increased platelet turnover", "ITP"], "low": ["Generally not significant"]}',
 '%',
 '{"default": {"low": 15, "high": 35}}',
 '["ITP", "Myeloproliferative Disorders"]')
ON CONFLICT (standardized_name) DO NOTHING;

-- Average Blood Glucose (separate from eAG)
INSERT INTO test_catalog (standardized_name, aliases, category, related_tests, interpretation_context, unit, reference_range, conditions_affected_by) VALUES
('Average Blood Glucose', '["ABG", "Mean Blood Glucose", "Average Glucose"]', 'Blood Sugar',
 '["HbA1c", "Fasting Glucose"]',
 '{"high": ["Poor Glycemic Control"], "low": ["Generally not significant"]}',
 'mg/dL',
 '{"default": {"low": 70, "high": 126}}',
 '["Diabetes"]')
ON CONFLICT (standardized_name) DO NOTHING;
