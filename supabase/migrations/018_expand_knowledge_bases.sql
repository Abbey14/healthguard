-- ============================================================
-- 018_expand_knowledge_bases.sql
-- EXPANSION: Causal Chains (10 → 80+), Test Relationships (82 → 150+),
-- Disease Signatures, Drug-Lab Interactions, Reversibility Staging
-- DATA-ONLY migration — no DDL changes
-- ============================================================


-- ============================================================
-- PART 1: CAUSAL CHAINS EXPANSION (70+ new entries)
-- ============================================================

INSERT INTO causal_chains (chain_name, category, trigger_test, trigger_direction, steps, clinical_explanation, recommended_action) VALUES

-- ============ METABOLIC ============

('Elevated Triglycerides → Atherogenic Dyslipidemia', 'metabolic', 'Triglycerides', 'high',
 '[{"test":"Triglycerides","expected_direction":"high","explanation":"Excess triglycerides from insulin resistance or diet"},{"test":"VLDL Cholesterol","expected_direction":"high","explanation":"Liver produces VLDL to transport excess triglycerides"},{"test":"HDL Cholesterol","expected_direction":"low","explanation":"High TG causes HDL catabolism via CETP pathway"},{"test":"hsCRP","expected_direction":"high","explanation":"Atherogenic dyslipidemia triggers vascular inflammation"},{"test":"Uric Acid","expected_direction":"high","explanation":"Metabolic syndrome component often co-elevates with TG"}]'::jsonb,
 'Elevated triglycerides drive a cascade: VLDL rises, HDL drops (atherogenic dyslipidemia), vascular inflammation increases. TG/HDL ratio >3.5 is a strong surrogate for insulin resistance. Very common in Indian adults on high-carb diets.',
 'Reduce refined carbohydrates (white rice, maida, sugar). Increase fiber and omega-3 fatty acids. Exercise 150min/week. If TG >500, consider fibrates to prevent pancreatitis.'),

('Metabolic Syndrome → Cardiovascular Risk', 'metabolic', 'Fasting Glucose', 'high',
 '[{"test":"Fasting Glucose","expected_direction":"high","explanation":"Impaired glucose tolerance indicates metabolic dysregulation"},{"test":"Triglycerides","expected_direction":"high","explanation":"Insulin resistance drives hepatic TG production"},{"test":"HDL Cholesterol","expected_direction":"low","explanation":"Low HDL part of metabolic syndrome criteria"},{"test":"hsCRP","expected_direction":"high","explanation":"Chronic low-grade inflammation from visceral adiposity"},{"test":"Uric Acid","expected_direction":"high","explanation":"Hyperuricemia tracks with metabolic syndrome"}]'::jsonb,
 'Metabolic syndrome (3 of 5 criteria: high waist, high TG, low HDL, high BP, high glucose) doubles cardiovascular risk. Indians develop metabolic syndrome at lower BMI due to higher visceral fat tendency.',
 'Weight loss 5-7%, exercise 150min/week, reduce refined carbs. Treat each component: statin for lipids, metformin for glucose, ACE/ARB for BP.'),

('Prediabetes → Overt Diabetes', 'progression', 'HbA1c', 'high',
 '[{"test":"HbA1c","expected_direction":"high","explanation":"HbA1c 5.7-6.4% indicates prediabetes, 3-month glucose average rising"},{"test":"Fasting Glucose","expected_direction":"high","explanation":"Fasting glucose 100-125 mg/dL, hepatic glucose output increasing"},{"test":"Fasting Insulin","expected_direction":"high","explanation":"Compensatory hyperinsulinemia as beta cells work harder"},{"test":"Triglycerides","expected_direction":"high","explanation":"Insulin resistance drives hepatic lipogenesis"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"Hepatic steatosis from insulin resistance"}]'::jsonb,
 'Prediabetes progresses to diabetes at ~5-10% per year without intervention. Indians develop diabetes at lower BMI and younger age. Lifestyle intervention reduces risk by 58% (Diabetes Prevention Program).',
 'Intensive lifestyle: weight loss 7%, exercise 150min/week. Low glycemic index diet. Consider metformin if BMI >35 or age <60. Recheck HbA1c every 3 months.'),

('Type 2 Diabetes → Microvascular Complications', 'cascade', 'HbA1c', 'high',
 '[{"test":"HbA1c","expected_direction":"high","explanation":"Chronic hyperglycemia (HbA1c >7%) damages small blood vessels"},{"test":"Urine Microalbumin","expected_direction":"high","explanation":"Glomerular damage causes albumin leakage (nephropathy)"},{"test":"Creatinine","expected_direction":"high","explanation":"Progressive glomerulosclerosis reduces filtration"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Reduced erythropoietin from kidney damage causes anemia"}]'::jsonb,
 'Diabetic microvascular complications (nephropathy, retinopathy, neuropathy) develop with sustained HbA1c >7%. Each 1% reduction in HbA1c reduces microvascular complications by ~37%.',
 'Target HbA1c <7%. Annual urine microalbumin and retinal screening. Start ACE/ARB at first sign of albuminuria. Foot examination every visit.'),

('PCOS Metabolic Cascade', 'metabolic', 'Fasting Insulin', 'high',
 '[{"test":"Fasting Insulin","expected_direction":"high","explanation":"Hyperinsulinemia is central to PCOS pathophysiology"},{"test":"HOMA-IR","expected_direction":"high","explanation":"Insulin resistance drives the syndrome"},{"test":"Testosterone","expected_direction":"high","explanation":"Insulin stimulates ovarian androgen production"},{"test":"Triglycerides","expected_direction":"high","explanation":"Insulin resistance causes metabolic dyslipidemia"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"NAFLD common in PCOS due to insulin resistance"}]'::jsonb,
 'PCOS is fundamentally an insulin resistance disorder. Hyperinsulinemia drives ovarian androgen excess, causing hirsutism, acne, and anovulation. Metabolic consequences include dyslipidemia and fatty liver.',
 'Weight loss 5-10% can restore ovulation. Metformin for insulin resistance. Anti-androgens if needed. Screen for metabolic syndrome.'),

('Hypothyroidism → Lipid and Metabolic Effects', 'cascade', 'TSH', 'high',
 '[{"test":"TSH","expected_direction":"high","explanation":"Elevated TSH indicates thyroid hormone deficiency"},{"test":"Free T4","expected_direction":"low","explanation":"Reduced thyroid hormone production"},{"test":"Total Cholesterol","expected_direction":"high","explanation":"Reduced LDL receptor expression slows cholesterol clearance"},{"test":"LDL Cholesterol","expected_direction":"high","explanation":"Direct consequence of impaired hepatic cholesterol metabolism"},{"test":"Triglycerides","expected_direction":"high","explanation":"Impaired lipoprotein lipase activity"},{"test":"CPK (CK)","expected_direction":"high","explanation":"Hypothyroid myopathy causes CK elevation"}]'::jsonb,
 'Hypothyroidism causes reversible dyslipidemia and can mimic primary hyperlipidemia. Always check TSH before starting statins. CK elevation from hypothyroid myopathy can be misinterpreted as statin side effect.',
 'Start levothyroxine replacement. Recheck lipids after TSH normalizes (6-8 weeks). If lipids normalize, no statin needed.'),

('Hyperthyroidism → Systemic Effects', 'cascade', 'TSH', 'low',
 '[{"test":"TSH","expected_direction":"low","explanation":"Suppressed TSH from excess thyroid hormone"},{"test":"Free T3","expected_direction":"high","explanation":"Elevated T3 drives metabolic acceleration"},{"test":"Free T4","expected_direction":"high","explanation":"Elevated T4 confirms thyrotoxicosis"},{"test":"Calcium","expected_direction":"high","explanation":"Thyroid hormone increases bone resorption"},{"test":"Alkaline Phosphatase","expected_direction":"high","explanation":"Increased bone turnover elevates ALP"}]'::jsonb,
 'Hyperthyroidism accelerates metabolism globally: increased bone turnover (osteoporosis risk), cardiovascular stress (atrial fibrillation risk), and weight loss despite increased appetite.',
 'Anti-thyroid medications (carbimazole/methimazole). Beta-blockers for symptom control. Monitor calcium and bone density. Radioactive iodine or surgery for definitive treatment.'),

('Subclinical Hypothyroidism → Overt Hypothyroidism', 'progression', 'TSH', 'high',
 '[{"test":"TSH","expected_direction":"high","explanation":"TSH 5-10 mIU/L with normal Free T4 = subclinical"},{"test":"Anti-TPO Antibodies","expected_direction":"high","explanation":"Positive anti-TPO increases progression risk to 4.3%/year"},{"test":"Total Cholesterol","expected_direction":"high","explanation":"Even subclinical hypothyroidism can mildly elevate lipids"},{"test":"Free T4","expected_direction":"low","explanation":"Eventually falls as thyroid fails (overt hypothyroidism)"}]'::jsonb,
 'Subclinical hypothyroidism progresses to overt disease at 2-4% per year, accelerated if anti-TPO positive (4.3%/year). Treat if TSH >10, symptomatic, or pregnant.',
 'Monitor TSH every 6-12 months. Treat if TSH >10 or symptoms develop. Anti-TPO testing helps predict progression risk.'),

('Cushing Syndrome → Metabolic Derangement', 'cascade', 'Cortisol', 'high',
 '[{"test":"Cortisol","expected_direction":"high","explanation":"Excess cortisol from any cause (iatrogenic, tumor)"},{"test":"Fasting Glucose","expected_direction":"high","explanation":"Cortisol increases gluconeogenesis and causes insulin resistance"},{"test":"Potassium","expected_direction":"low","explanation":"Mineralocorticoid effect of excess cortisol"},{"test":"WBC Count","expected_direction":"high","explanation":"Cortisol causes neutrophil demargination"},{"test":"Calcium","expected_direction":"low","explanation":"Cortisol impairs calcium absorption and increases excretion"}]'::jsonb,
 'Excess cortisol causes glucose intolerance, hypokalemia, leukocytosis, and osteoporosis. Common iatrogenic cause: chronic steroid use. Most common pathological cause: pituitary adenoma.',
 'Rule out exogenous steroids first. 24hr urine cortisol, midnight salivary cortisol, dexamethasone suppression test. Endocrinology referral.'),

('Addison Disease → Electrolyte Crisis', 'cascade', 'Cortisol', 'low',
 '[{"test":"Cortisol","expected_direction":"low","explanation":"Adrenal insufficiency causes cortisol deficiency"},{"test":"Sodium","expected_direction":"low","explanation":"Aldosterone deficiency impairs sodium retention"},{"test":"Potassium","expected_direction":"high","explanation":"Aldosterone deficiency reduces potassium excretion"},{"test":"Fasting Glucose","expected_direction":"low","explanation":"Cortisol needed for gluconeogenesis"}]'::jsonb,
 'Primary adrenal insufficiency (Addison) causes life-threatening hyponatremia, hyperkalemia, and hypoglycemia. Classic triad: hypotension + hyponatremia + hyperkalemia + hyperpigmentation.',
 'ACTH stimulation test for diagnosis. Lifelong hydrocortisone + fludrocortisone replacement. Medical alert bracelet. Stress dose steroids during illness.'),

('Primary Hyperparathyroidism → Calcium Cascade', 'cascade', 'Calcium', 'high',
 '[{"test":"Calcium","expected_direction":"high","explanation":"PTH-driven bone resorption releases calcium"},{"test":"PTH","expected_direction":"high","explanation":"Inappropriate PTH elevation for the calcium level"},{"test":"Phosphorus","expected_direction":"low","explanation":"PTH increases renal phosphate excretion"},{"test":"Alkaline Phosphatase","expected_direction":"high","explanation":"Increased bone turnover from PTH stimulation"},{"test":"Vitamin D (25-OH)","expected_direction":"low","explanation":"PTH converts 25-OH to 1,25-OH, depleting stores"}]'::jsonb,
 'Primary hyperparathyroidism: high calcium + high PTH (inappropriate). Most common cause of hypercalcemia in outpatients. Usually a single parathyroid adenoma.',
 'Confirm with repeat calcium and PTH. 24hr urine calcium to exclude FHH. Surgery (parathyroidectomy) is curative. Monitor bone density.'),

-- ============ LIVER ============

('NAFLD → NASH → Fibrosis', 'progression', 'SGPT (ALT)', 'high',
 '[{"test":"SGPT (ALT)","expected_direction":"high","explanation":"ALT > AST pattern typical of NAFLD/NASH"},{"test":"GGT","expected_direction":"high","explanation":"GGT rises with hepatic fat and inflammation"},{"test":"SGOT (AST)","expected_direction":"high","explanation":"Rising AST, especially AST:ALT ratio >1, suggests fibrosis"},{"test":"Albumin","expected_direction":"low","explanation":"Declining synthetic function indicates advancing disease"},{"test":"Platelet Count","expected_direction":"low","explanation":"Portal hypertension from cirrhosis sequesters platelets"}]'::jsonb,
 'NAFLD affects ~30% of Indian adults. Progression: steatosis → NASH (inflammation) → fibrosis → cirrhosis. ALT > AST in early disease; AST > ALT suggests advanced fibrosis. Very common with metabolic syndrome.',
 'Weight loss 7-10%, avoid alcohol completely, reduce fructose and refined carbs. Fibroscan for staging. Hepatologist referral if AST:ALT >1 or low platelets.'),

('Gilbert Syndrome Pattern', 'cascade', 'Total Bilirubin', 'high',
 '[{"test":"Total Bilirubin","expected_direction":"high","explanation":"Elevated total bilirubin (typically 1.5-5 mg/dL)"},{"test":"Indirect Bilirubin","expected_direction":"high","explanation":"Predominantly unconjugated (indirect) bilirubin elevated"},{"test":"Direct Bilirubin","expected_direction":"low","explanation":"Direct bilirubin is normal"},{"test":"SGPT (ALT)","expected_direction":"low","explanation":"Liver enzymes are completely normal"},{"test":"SGOT (AST)","expected_direction":"low","explanation":"No hepatocellular damage"}]'::jsonb,
 'Gilbert syndrome affects ~5-10% of population. Benign unconjugated hyperbilirubinemia. Worsens with fasting, stress, illness. Normal liver enzymes distinguishes it from liver disease. No treatment needed.',
 'Reassure patient — benign condition. No treatment required. Bilirubin may fluctuate with fasting/stress. Document in medical record to avoid unnecessary workup in future.'),

('Viral Hepatitis Pattern', 'cascade', 'SGPT (ALT)', 'high',
 '[{"test":"SGPT (ALT)","expected_direction":"high","explanation":"ALT markedly elevated (often >10x ULN) in acute viral hepatitis"},{"test":"SGOT (AST)","expected_direction":"high","explanation":"AST also elevated but usually less than ALT"},{"test":"Total Bilirubin","expected_direction":"high","explanation":"Conjugated and unconjugated bilirubin both rise"},{"test":"Alkaline Phosphatase","expected_direction":"high","explanation":"Mild to moderate elevation"},{"test":"Albumin","expected_direction":"low","explanation":"May drop in severe hepatitis indicating poor synthetic function"}]'::jsonb,
 'Acute viral hepatitis shows dramatically elevated transaminases (often >10x ULN with ALT > AST). Hepatitis A and E are feco-oral (common in India); B and C are blood-borne. Hepatitis E is especially dangerous in pregnancy.',
 'Hepatitis serology panel (A IgM, B sAg/core IgM, C antibody, E IgM). Supportive care for most. Monitor PT/INR for liver failure signs. Refer if PT prolonged or encephalopathy.'),

('Drug-Induced Liver Injury (DILI) Pattern', 'cascade', 'SGPT (ALT)', 'high',
 '[{"test":"SGPT (ALT)","expected_direction":"high","explanation":"ALT rises 1-8 weeks after starting hepatotoxic drug"},{"test":"SGOT (AST)","expected_direction":"high","explanation":"AST elevation follows ALT"},{"test":"Alkaline Phosphatase","expected_direction":"high","explanation":"Mixed hepatocellular-cholestatic pattern common"},{"test":"Total Bilirubin","expected_direction":"high","explanation":"Bilirubin elevation indicates more severe injury"}]'::jsonb,
 'DILI is a common cause of liver enzyme elevation. Common culprits in India: anti-TB drugs (INH, Rifampicin), statins, NSAIDs, ayurvedic preparations, antibiotics. Onset usually 1-8 weeks after starting drug.',
 'Stop suspected drug immediately. Document in medical record as allergy. Monitor until normalization. Never rechallenge with same drug. Hy Law: ALT >3x + Bilirubin >2x = 10% mortality risk.'),

('Hemochromatosis Pattern', 'cascade', 'Ferritin', 'high',
 '[{"test":"Ferritin","expected_direction":"high","explanation":"Very high ferritin (>500) from iron overload"},{"test":"Transferrin Saturation","expected_direction":"high","explanation":"TSAT >45% strongly suggests true iron overload"},{"test":"Serum Iron","expected_direction":"high","explanation":"Elevated serum iron from excess absorption"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"Iron deposition damages hepatocytes"},{"test":"Fasting Glucose","expected_direction":"high","explanation":"Iron deposition in pancreas causes diabetes (bronze diabetes)"}]'::jsonb,
 'Hemochromatosis causes iron overload in liver, pancreas, heart, and joints. HFE gene mutations (C282Y, H63D) are most common cause. TSAT >45% + ferritin >300 (men) or >200 (women) needs investigation.',
 'HFE gene testing. Liver MRI for iron quantification. Therapeutic phlebotomy (target ferritin 50-100). Screen first-degree relatives. Monitor liver, glucose, cardiac function.'),

('Alcoholic Liver Disease Pattern', 'cascade', 'GGT', 'high',
 '[{"test":"GGT","expected_direction":"high","explanation":"GGT is the most sensitive marker of alcohol use, often disproportionately elevated"},{"test":"SGOT (AST)","expected_direction":"high","explanation":"AST:ALT ratio >2 is classic for alcoholic hepatitis"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"ALT elevated but less than AST"},{"test":"MCV","expected_direction":"high","explanation":"Macrocytosis from alcohol toxicity and folate deficiency"},{"test":"Platelet Count","expected_direction":"low","explanation":"Alcohol directly suppresses platelet production"}]'::jsonb,
 'Alcoholic liver disease hallmarks: AST:ALT ratio >2 (rarely >3), disproportionately elevated GGT, macrocytosis (high MCV), and thrombocytopenia. GGT is the most sensitive early marker.',
 'Complete alcohol cessation. Nutritional support (thiamine, folate, multivitamins). Hepatologist referral. Fibroscan for fibrosis staging. Support groups and counseling.'),

-- ============ KIDNEY ============

('CKD → Anemia and Bone Disease', 'cascade', 'Creatinine', 'high',
 '[{"test":"Creatinine","expected_direction":"high","explanation":"Declining renal filtration (eGFR <60)"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Reduced erythropoietin production causes renal anemia"},{"test":"Calcium","expected_direction":"low","explanation":"Reduced 1,25-vitamin D activation impairs calcium absorption"},{"test":"Phosphorus","expected_direction":"high","explanation":"Reduced phosphate excretion"},{"test":"PTH","expected_direction":"high","explanation":"Secondary hyperparathyroidism from low calcium + high phosphorus"}]'::jsonb,
 'CKD causes anemia (erythropoietin deficiency) and mineral bone disease (CKD-MBD). Secondary hyperparathyroidism develops from low calcium + high phosphorus + low active vitamin D. Early recognition prevents severe bone disease.',
 'Nephrology referral at eGFR <30. EPO injections for renal anemia. Phosphate binders. Active vitamin D (calcitriol). Target PTH based on CKD stage.'),

('Nephrotic Syndrome Pattern', 'cascade', 'Urine Protein', 'high',
 '[{"test":"Urine Protein","expected_direction":"high","explanation":"Massive proteinuria (>3.5g/day) defines nephrotic syndrome"},{"test":"Albumin","expected_direction":"low","explanation":"Urinary protein loss causes hypoalbuminemia"},{"test":"Total Cholesterol","expected_direction":"high","explanation":"Liver compensates for albumin loss by increasing lipoprotein synthesis"},{"test":"Triglycerides","expected_direction":"high","explanation":"Hyperlipidemia from compensatory hepatic synthesis"},{"test":"Creatinine","expected_direction":"high","explanation":"Glomerular damage may progress to renal impairment"}]'::jsonb,
 'Nephrotic syndrome triad: massive proteinuria + hypoalbuminemia + hyperlipidemia + edema. Common causes in India: minimal change disease (children), membranous nephropathy, diabetic nephropathy.',
 'Nephrology referral urgently. 24hr urine protein quantification. Renal biopsy often needed. ACE/ARB to reduce proteinuria. Diuretics for edema. Statin for hyperlipidemia.'),

('Uric Acid Nephropathy', 'cascade', 'Uric Acid', 'high',
 '[{"test":"Uric Acid","expected_direction":"high","explanation":"Chronic hyperuricemia (>9 mg/dL) can damage kidneys"},{"test":"Creatinine","expected_direction":"high","explanation":"Crystal deposition and tubulointerstitial inflammation"},{"test":"BUN","expected_direction":"high","explanation":"Progressive renal impairment"},{"test":"Urine pH","expected_direction":"low","explanation":"Acidic urine promotes uric acid crystal formation"}]'::jsonb,
 'Chronic hyperuricemia can cause urate crystal deposition in renal tubules and interstitium, leading to CKD. Acidic urine promotes crystal formation. Rising prevalence in urban India due to dietary changes.',
 'Target uric acid <6 mg/dL. Allopurinol (start low, go slow). Adequate hydration (2-3L/day). Alkalinize urine. Avoid purine-rich foods and alcohol. Monitor renal function.'),

('Dehydration Pattern', 'cascade', 'BUN', 'high',
 '[{"test":"BUN","expected_direction":"high","explanation":"BUN rises disproportionately in pre-renal azotemia"},{"test":"Creatinine","expected_direction":"high","explanation":"Creatinine may be mildly elevated but BUN:Cr ratio >20"},{"test":"Hematocrit","expected_direction":"high","explanation":"Hemoconcentration from volume depletion"},{"test":"Sodium","expected_direction":"high","explanation":"Hypernatremia from water loss"},{"test":"Urine Specific Gravity","expected_direction":"high","explanation":"Concentrated urine (>1.025) from volume conservation"}]'::jsonb,
 'Pre-renal azotemia from dehydration: BUN:creatinine ratio >20:1 is classic. Common in elderly, patients on diuretics, and during Indian summer. Distinguished from intrinsic renal disease by ratio and concentrated urine.',
 'Rehydrate with oral or IV fluids. Reassess renal function after rehydration. Review medications (hold diuretics temporarily). Check for precipitating cause.'),

-- ============ CARDIAC ============

('Atherogenic Dyslipidemia → CVD Risk', 'metabolic', 'Triglycerides', 'high',
 '[{"test":"Triglycerides","expected_direction":"high","explanation":"Elevated TG is the driver of the atherogenic pattern"},{"test":"HDL Cholesterol","expected_direction":"low","explanation":"TG-mediated HDL catabolism"},{"test":"LDL Cholesterol","expected_direction":"high","explanation":"Small dense LDL particles (more atherogenic)"},{"test":"hsCRP","expected_direction":"high","explanation":"Vascular inflammation from atherogenic particles"},{"test":"Homocysteine","expected_direction":"high","explanation":"Additional cardiovascular risk factor"}]'::jsonb,
 'Atherogenic dyslipidemia (high TG + low HDL + small dense LDL) is more atherogenic than isolated LDL elevation. Very common in Indian population. Non-HDL cholesterol is a better risk marker than LDL alone.',
 'Calculate non-HDL cholesterol (TC minus HDL). Target non-HDL <130. Lifestyle: reduce refined carbs, increase omega-3. High-intensity statin. Add fibrate if TG >500.'),

('Iron Deficiency → Cardiac Stress', 'cascade', 'Hemoglobin', 'low',
 '[{"test":"Hemoglobin","expected_direction":"low","explanation":"Chronic anemia causes compensatory cardiac changes"},{"test":"Ferritin","expected_direction":"low","explanation":"Iron deficiency confirmed"},{"test":"MCV","expected_direction":"low","explanation":"Microcytic anemia pattern"}]'::jsonb,
 'Chronic severe anemia (Hb <7) causes compensatory tachycardia, high-output heart failure, and can precipitate angina in patients with coronary artery disease. Very common in Indian women.',
 'Iron replacement (oral or IV). Investigate source of iron loss. Transfusion if Hb <7 with cardiac symptoms. Echocardiography if chronic severe anemia.'),

-- ============ HEMATOLOGY ============

('Iron Deficiency Anemia Pattern (Microcytic)', 'cascade', 'Hemoglobin', 'low',
 '[{"test":"Hemoglobin","expected_direction":"low","explanation":"Anemia from insufficient iron for hemoglobin synthesis"},{"test":"MCV","expected_direction":"low","explanation":"Microcytic (small) red cells — hallmark of iron deficiency"},{"test":"MCH","expected_direction":"low","explanation":"Hypochromic (pale) cells — low hemoglobin content per cell"},{"test":"RDW","expected_direction":"high","explanation":"High variation in cell size (anisocytosis) — differentiates from thalassemia"},{"test":"Ferritin","expected_direction":"low","explanation":"Low iron stores confirm iron deficiency as cause"},{"test":"TIBC","expected_direction":"high","explanation":"Body upregulates iron transport capacity compensating for deficiency"}]'::jsonb,
 'Iron deficiency anemia: microcytic hypochromic anemia with high RDW. RDW helps distinguish from thalassemia (normal RDW). Most common anemia worldwide, affecting 50%+ of Indian women.',
 'Oral iron with vitamin C for absorption. Investigate cause: menorrhagia, GI blood loss, dietary deficiency, celiac disease. Avoid tea/coffee with meals (inhibit iron absorption).'),

('B12 Deficiency → Megaloblastic Anemia', 'cascade', 'Vitamin B12', 'low',
 '[{"test":"Vitamin B12","expected_direction":"low","explanation":"B12 stores depleted (dietary or absorption issue)"},{"test":"Homocysteine","expected_direction":"high","explanation":"B12-dependent methylation pathway impaired — cardiovascular risk factor"},{"test":"MCV","expected_direction":"high","explanation":"Megaloblastic (large) red cells from impaired DNA synthesis"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Megaloblastic anemia develops"},{"test":"Platelet Count","expected_direction":"low","explanation":"Ineffective megakaryopoiesis can reduce platelets"}]'::jsonb,
 'B12 deficiency: megaloblastic anemia + neurological symptoms (neuropathy, cognitive decline). Very common in Indian vegetarians (40-70% prevalence). Elevated homocysteine is an independent cardiovascular risk factor.',
 'Methylcobalamin 1000mcg daily oral or weekly IM. Include dairy and eggs in diet. Monitor homocysteine. Screen vegetarian family members. Neurological damage may be irreversible if delayed.'),

('Thalassemia Trait Pattern', 'cascade', 'MCV', 'low',
 '[{"test":"MCV","expected_direction":"low","explanation":"Microcytic cells (MCV <75 fL) with disproportionately low MCV for the Hb level"},{"test":"RBC Count","expected_direction":"high","explanation":"Elevated RBC count despite anemia — key differentiator from iron deficiency"},{"test":"MCH","expected_direction":"low","explanation":"Hypochromic cells"},{"test":"RDW","expected_direction":"low","explanation":"Normal RDW — uniform small cells (vs high RDW in iron deficiency)"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Mild anemia (Hb 9-11) typically"}]'::jsonb,
 'Thalassemia trait: microcytic anemia with normal/low RDW and elevated RBC count. Mentzer index (MCV/RBC) <13 suggests thalassemia; >13 suggests iron deficiency. Common in Indian population (3-17% carrier rate).',
 'Hemoglobin electrophoresis (HPLC) for confirmation. Genetic counseling before marriage/pregnancy (both parents carrier = 25% major risk). Avoid unnecessary iron supplements. Folic acid supplementation.'),

('EDTA Pseudothrombocytopenia', 'cascade', 'Platelet Count', 'low',
 '[{"test":"Platelet Count","expected_direction":"low","explanation":"EDTA anticoagulant causes platelet clumping → falsely low count"},{"test":"MPV","expected_direction":"high","explanation":"Clumped platelets counted as large single platelets"},{"test":"WBC Count","expected_direction":"low","explanation":"Normal WBC and Hb exclude true bone marrow pathology"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Normal hemoglobin excludes pancytopenia"}]'::jsonb,
 'EDTA pseudothrombocytopenia: EDTA anticoagulant causes in-vitro platelet clumping, resulting in falsely low platelet count. Affects 0.1% of population. Peripheral smear shows platelet clumps. Confirm with citrate tube.',
 'Repeat CBC in citrate tube (blue top). Check peripheral blood smear for clumps. Do NOT treat with platelet transfusion. Document in record to avoid future misdiagnosis.'),

('Reactive Thrombocytosis', 'cascade', 'Platelet Count', 'high',
 '[{"test":"Platelet Count","expected_direction":"high","explanation":"Elevated platelets (>450K) as reactive response"},{"test":"CRP","expected_direction":"high","explanation":"Underlying inflammation drives platelet production"},{"test":"ESR","expected_direction":"high","explanation":"Inflammatory markers elevated"},{"test":"Ferritin","expected_direction":"low","explanation":"Iron deficiency is a common cause of reactive thrombocytosis"},{"test":"Serum Iron","expected_direction":"low","explanation":"Iron deficiency stimulates thrombopoiesis"}]'::jsonb,
 'Reactive thrombocytosis (>90% of elevated platelet counts): caused by inflammation, infection, iron deficiency, or post-surgical state. Unlike essential thrombocythemia, reactive thrombocytosis rarely causes thrombosis.',
 'Treat underlying cause (infection, inflammation, iron deficiency). Repeat CBC after treating cause. JAK2 mutation testing only if persistently elevated without obvious cause.'),

('ITP (Immune Thrombocytopenia) Pattern', 'cascade', 'Platelet Count', 'low',
 '[{"test":"Platelet Count","expected_direction":"low","explanation":"Isolated thrombocytopenia (often <50K) from autoimmune destruction"},{"test":"WBC Count","expected_direction":"low","explanation":"Normal WBC — isolated platelet involvement"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Normal Hb unless significant bleeding"},{"test":"MPV","expected_direction":"high","explanation":"Large immature platelets from increased production"}]'::jsonb,
 'ITP: isolated thrombocytopenia with normal WBC and Hb. Large platelets (high MPV) suggest increased turnover. Diagnosis of exclusion — rule out dengue, drugs, HIV, hepatitis C, SLE first.',
 'Peripheral blood smear. Rule out secondary causes (dengue IgM, HIV, HCV, ANA). Hematology referral if <30K or bleeding. First-line: steroids. Consider IVIG if urgent platelet rise needed.'),

('Pancytopenia Pattern', 'cascade', 'Hemoglobin', 'low',
 '[{"test":"Hemoglobin","expected_direction":"low","explanation":"All cell lines reduced — bone marrow failure or infiltration"},{"test":"WBC Count","expected_direction":"low","explanation":"Leukopenia from marrow failure"},{"test":"Platelet Count","expected_direction":"low","explanation":"Thrombocytopenia from marrow failure"},{"test":"Reticulocyte Count","expected_direction":"low","explanation":"Low reticulocyte count confirms production failure (vs destruction)"}]'::jsonb,
 'Pancytopenia: reduction in all three cell lines suggests bone marrow pathology. Common causes in India: megaloblastic anemia (B12/folate), aplastic anemia, myelodysplastic syndrome, miliary TB, hypersplenism.',
 'Urgent peripheral blood smear. B12 and folate levels. Bone marrow biopsy if not nutritional. Reticulocyte count differentiates production failure from destruction.'),

-- ============ ENDOCRINE & NUTRITIONAL ============

('Vitamin D Deficiency → Bone and Metabolic Effects', 'cascade', 'Vitamin D (25-OH)', 'low',
 '[{"test":"Vitamin D (25-OH)","expected_direction":"low","explanation":"25-OH-D <20 ng/mL indicates deficiency"},{"test":"Calcium","expected_direction":"low","explanation":"Reduced intestinal calcium absorption"},{"test":"PTH","expected_direction":"high","explanation":"Secondary hyperparathyroidism compensating for low calcium"},{"test":"Alkaline Phosphatase","expected_direction":"high","explanation":"Increased bone turnover from PTH stimulation"},{"test":"Phosphorus","expected_direction":"low","explanation":"PTH increases renal phosphate excretion"}]'::jsonb,
 'Vitamin D deficiency is epidemic in India (70-90% prevalence) despite tropical climate. Causes secondary hyperparathyroidism, bone loss, muscle weakness, and fatigue. Also associated with insulin resistance and autoimmunity.',
 'Cholecalciferol 60,000 IU weekly for 8-12 weeks, then monthly maintenance. Sun exposure 15-20 min daily. Check calcium and PTH. Recheck 25-OH-D after 3 months.'),

('Folate Deficiency → Megaloblastic Anemia', 'cascade', 'Folic Acid', 'low',
 '[{"test":"Folic Acid","expected_direction":"low","explanation":"Folate stores depleted"},{"test":"MCV","expected_direction":"high","explanation":"Megaloblastic changes identical to B12 deficiency"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Anemia from impaired DNA synthesis"},{"test":"Homocysteine","expected_direction":"high","explanation":"Folate-dependent remethylation impaired"}]'::jsonb,
 'Folate deficiency causes megaloblastic anemia identical to B12 deficiency on CBC. Unlike B12, folate deficiency does NOT cause neurological damage. Common causes: poor diet, alcoholism, pregnancy, methotrexate.',
 'Folic acid 5mg daily. Always check B12 before treating folate deficiency — folate can mask B12 deficiency while neurological damage continues. Dietary counseling.'),

('Iron Overload → Organ Damage', 'cascade', 'Ferritin', 'high',
 '[{"test":"Ferritin","expected_direction":"high","explanation":"Ferritin >500 ng/mL suggests iron overload (but rule out inflammation)"},{"test":"Transferrin Saturation","expected_direction":"high","explanation":"TSAT >45% confirms true iron excess"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"Hepatic iron deposition causes liver injury"},{"test":"Fasting Glucose","expected_direction":"high","explanation":"Pancreatic iron deposition causes diabetes"},{"test":"Calcium","expected_direction":"low","explanation":"Parathyroid iron deposition impairs calcium regulation"}]'::jsonb,
 'Iron overload: distinguish from inflammatory ferritin elevation (check TSAT and CRP). True iron overload (TSAT >45%) damages liver, pancreas, heart, joints. Hereditary hemochromatosis or transfusion-related.',
 'HFE gene testing. Liver MRI (T2* for iron quantification). Therapeutic phlebotomy targeting ferritin 50-100. Cardiac MRI if ferritin very high. Screen first-degree relatives.'),

('Vegetarian B12 Deficiency (Indian-specific)', 'progression', 'Vitamin B12', 'low',
 '[{"test":"Vitamin B12","expected_direction":"low","explanation":"Pure vegetarian diet lacks B12 (only in animal products)"},{"test":"Homocysteine","expected_direction":"high","explanation":"Early functional deficiency marker — cardiovascular risk"},{"test":"MCV","expected_direction":"high","explanation":"Late finding — megaloblastic changes"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Anemia develops in advanced deficiency"}]'::jsonb,
 'Indian vegetarians have 40-70% prevalence of B12 deficiency. Onset is gradual over years. Elevated homocysteine (cardiovascular risk) appears before anemia. Neurological symptoms (numbness, tingling) may be first sign.',
 'Methylcobalamin 1000mcg daily oral supplementation for all vegetarians. Include dairy and eggs if possible. Screen family members. Monitor homocysteine as early marker.'),

('High Carb Indian Diet → Metabolic Cascade', 'metabolic', 'Triglycerides', 'high',
 '[{"test":"Triglycerides","expected_direction":"high","explanation":"Excess refined carbs converted to triglycerides via de novo lipogenesis"},{"test":"VLDL Cholesterol","expected_direction":"high","explanation":"Liver exports TG as VLDL"},{"test":"HDL Cholesterol","expected_direction":"low","explanation":"CETP-mediated HDL catabolism from high TG"},{"test":"Fasting Insulin","expected_direction":"high","explanation":"Chronic carb overload drives compensatory hyperinsulinemia"},{"test":"Uric Acid","expected_direction":"high","explanation":"Fructose metabolism increases uric acid production"}]'::jsonb,
 'Traditional Indian diets heavy in white rice, roti (maida), sweets, and sugary beverages drive isolated hypertriglyceridemia and insulin resistance. Often the first metabolic abnormality detected in young Indians.',
 'Reduce refined carbohydrates: replace white rice with brown rice/millets, maida with whole wheat, reduce sugar. Increase protein and healthy fats. Regular meals (avoid long fasting periods).'),

('Tea/Coffee → Iron Absorption Inhibition (Indian-specific)', 'cascade', 'Ferritin', 'low',
 '[{"test":"Ferritin","expected_direction":"low","explanation":"Iron stores depleted from chronic malabsorption"},{"test":"Serum Iron","expected_direction":"low","explanation":"Low circulating iron despite adequate dietary intake"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Iron deficiency anemia develops"},{"test":"TIBC","expected_direction":"high","explanation":"Body upregulates iron transport capacity"}]'::jsonb,
 'Tannins in tea and polyphenols in coffee inhibit non-heme iron absorption by up to 60-80%. Very common cause of persistent iron deficiency in India where chai is consumed with or immediately after meals.',
 'Avoid tea/coffee within 1 hour of meals. Take iron supplements with vitamin C (lime juice). Cook in iron utensils. Vegetarians especially at risk — combine iron-rich foods with vitamin C-rich foods.'),

-- ============ INFLAMMATION & IMMUNITY ============

('Chronic Inflammation → Anemia of Chronic Disease', 'cascade', 'CRP', 'high',
 '[{"test":"CRP","expected_direction":"high","explanation":"Chronic inflammation present"},{"test":"ESR","expected_direction":"high","explanation":"Non-specific inflammation marker elevated"},{"test":"Ferritin","expected_direction":"high","explanation":"Ferritin rises as acute-phase reactant (NOT true iron overload)"},{"test":"Serum Iron","expected_direction":"low","explanation":"Hepcidin blocks iron release from stores (functional iron deficiency)"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Anemia of chronic disease from iron sequestration and reduced erythropoiesis"}]'::jsonb,
 'Anemia of chronic disease: inflammation → hepcidin rise → iron trapped in stores → functional iron deficiency. Ferritin HIGH (unlike true iron deficiency). CRP and ESR identify the inflammatory driver.',
 'Treat underlying cause of inflammation. Do NOT give iron supplements (iron is trapped, not deficient). Distinguish from true iron deficiency: in ACD, ferritin is high; in iron deficiency, ferritin is low.'),

('Autoimmune Thyroiditis (Hashimoto) Pattern', 'cascade', 'Anti-TPO Antibodies', 'high',
 '[{"test":"Anti-TPO Antibodies","expected_direction":"high","explanation":"Autoimmune attack on thyroid gland"},{"test":"TSH","expected_direction":"high","explanation":"Thyroid damage reduces hormone production"},{"test":"Free T4","expected_direction":"low","explanation":"Insufficient thyroid hormone output"},{"test":"ESR","expected_direction":"high","explanation":"Chronic autoimmune inflammation"},{"test":"Vitamin D (25-OH)","expected_direction":"low","explanation":"Vitamin D deficiency associated with autoimmune thyroid disease"}]'::jsonb,
 'Hashimoto thyroiditis is the most common cause of hypothyroidism worldwide. Anti-TPO positive patients progress to hypothyroidism at ~4.3%/year. Low vitamin D may worsen autoimmunity.',
 'Levothyroxine if TSH >10 or symptomatic. Monitor TSH every 6-12 months if subclinical. Selenium 200mcg may reduce anti-TPO. Check vitamin D. Screen for other autoimmune conditions (celiac, type 1 DM).'),

('Allergic/Eosinophilic Response', 'cascade', 'Eosinophils', 'high',
 '[{"test":"Eosinophils","expected_direction":"high","explanation":"Eosinophilia (>5% or >500/uL) from allergic or parasitic response"},{"test":"Total IgE","expected_direction":"high","explanation":"IgE-mediated allergic reaction"},{"test":"WBC Count","expected_direction":"high","explanation":"Total WBC may be mildly elevated"},{"test":"ESR","expected_direction":"high","explanation":"Mild inflammatory response"}]'::jsonb,
 'Eosinophilia causes in India: 1) Allergic (asthma, rhinitis, eczema — most common), 2) Parasitic (hookworm, filaria — common in rural India), 3) Drug allergy, 4) Eosinophilic GI disease, 5) Tropical pulmonary eosinophilia.',
 'IgE levels and specific allergen testing. Stool for ova and parasites. Chest X-ray if respiratory symptoms. Peripheral smear. Consider tropical pulmonary eosinophilia if IgE very high with respiratory symptoms.'),

('Chronic Infection → Elevated ESR Pattern', 'cascade', 'ESR', 'high',
 '[{"test":"ESR","expected_direction":"high","explanation":"ESR >50 mm/hr suggests significant chronic process"},{"test":"CRP","expected_direction":"high","explanation":"CRP confirms active inflammation"},{"test":"Lymphocytes","expected_direction":"high","explanation":"Lymphocytosis may suggest TB or viral etiology"},{"test":"Albumin","expected_direction":"low","explanation":"Chronic inflammation reduces albumin synthesis"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Anemia of chronic disease"}]'::jsonb,
 'Very high ESR (>50) differential in India: tuberculosis, autoimmune disease, multiple myeloma, lymphoma, chronic infection, renal disease. TB should always be considered in Indian context with very high ESR.',
 'If ESR >50: TB screening (Mantoux/IGRA, chest X-ray), serum protein electrophoresis, ANA, RF. If ESR >100: strongly consider multiple myeloma, TB, or malignancy.'),

-- ============ MORE METABOLIC CASCADES ============

('Uric Acid → Gout and Metabolic Syndrome', 'metabolic', 'Uric Acid', 'high',
 '[{"test":"Uric Acid","expected_direction":"high","explanation":"Hyperuricemia from overproduction or underexcretion"},{"test":"Triglycerides","expected_direction":"high","explanation":"Metabolic syndrome association"},{"test":"Fasting Glucose","expected_direction":"high","explanation":"Insulin resistance component"},{"test":"Creatinine","expected_direction":"high","explanation":"Uric acid can damage kidneys; kidney disease reduces excretion"},{"test":"hsCRP","expected_direction":"high","explanation":"Uric acid crystals trigger inflammatory response"}]'::jsonb,
 'Hyperuricemia is both a consequence and driver of metabolic syndrome. Rising prevalence in urban India. Uric acid >7 mg/dL increases gout risk; >9 mg/dL increases cardiovascular and renal risk.',
 'Lifestyle: reduce purine-rich foods (organ meats, shellfish, red meat), avoid alcohol (especially beer), limit fructose. Hydration 2-3L/day. Allopurinol if symptomatic gout or uric acid >9. Target <6 mg/dL.'),

('Polycythemia → Thrombotic Risk', 'cascade', 'Hemoglobin', 'high',
 '[{"test":"Hemoglobin","expected_direction":"high","explanation":"Hb >16.5 (M) or >16 (F) indicates polycythemia"},{"test":"Hematocrit","expected_direction":"high","explanation":"HCT >49% (M) or >48% (F) confirms"},{"test":"RBC Count","expected_direction":"high","explanation":"Elevated red cell mass"},{"test":"WBC Count","expected_direction":"high","explanation":"Elevated in polycythemia vera but not secondary"},{"test":"Platelet Count","expected_direction":"high","explanation":"Elevated platelets increase thrombotic risk"}]'::jsonb,
 'Polycythemia: primary (polycythemia vera — JAK2 mutation) vs secondary (COPD, smoking, sleep apnea, high altitude). High hematocrit increases blood viscosity and thrombotic risk.',
 'Check JAK2 V617F mutation. If positive: hematology referral for phlebotomy. If negative: check oxygen saturation, sleep study, EPO level. Low-dose aspirin in polycythemia vera.'),

('Hemolytic Anemia Pattern', 'cascade', 'Hemoglobin', 'low',
 '[{"test":"Hemoglobin","expected_direction":"low","explanation":"Anemia from red cell destruction"},{"test":"Reticulocyte Count","expected_direction":"high","explanation":"Bone marrow compensates by increasing reticulocyte production"},{"test":"LDH","expected_direction":"high","explanation":"Released from lysed red cells"},{"test":"Total Bilirubin","expected_direction":"high","explanation":"Indirect bilirubin rises from heme breakdown"},{"test":"Haptoglobin","expected_direction":"low","explanation":"Consumed by binding free hemoglobin"}]'::jsonb,
 'Hemolytic anemia hallmarks: anemia + high reticulocyte count + high LDH + high indirect bilirubin + low haptoglobin. Causes: autoimmune, G6PD deficiency, sickle cell, malaria, TTP.',
 'Peripheral blood smear (spherocytes, schistocytes, sickle cells). Direct Coombs test. G6PD assay. Check malaria if febrile. Hematology referral.'),

('Disseminated Intravascular Coagulation (DIC)', 'cascade', 'Platelet Count', 'low',
 '[{"test":"Platelet Count","expected_direction":"low","explanation":"Platelets consumed in microthrombi formation"},{"test":"D-Dimer","expected_direction":"high","explanation":"Fibrin degradation products from excessive clotting"},{"test":"Fibrinogen","expected_direction":"low","explanation":"Fibrinogen consumed in clot formation"},{"test":"PT","expected_direction":"high","explanation":"Coagulation factors consumed"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Microangiopathic hemolytic anemia from RBC fragmentation"}]'::jsonb,
 'DIC: simultaneous clotting and bleeding from systemic coagulation activation. Causes: sepsis, obstetric emergencies, malignancy, severe trauma. Peripheral smear shows schistocytes (fragmented RBCs).',
 'Treat underlying cause (antibiotics for sepsis, delivery for obstetric). Platelet and FFP transfusion if bleeding. Heparin controversial. Critical care monitoring.'),

-- ============ COMPENSATION PATTERNS ============

('Respiratory Alkalosis Compensation', 'compensation', 'Bicarbonate', 'low',
 '[{"test":"Bicarbonate","expected_direction":"low","explanation":"Metabolic compensation for respiratory alkalosis — kidneys excrete bicarbonate"},{"test":"Potassium","expected_direction":"low","explanation":"Alkalosis drives potassium into cells"},{"test":"Calcium","expected_direction":"low","explanation":"Alkalosis increases protein-bound calcium, reducing ionized fraction"}]'::jsonb,
 'When primary respiratory alkalosis (hyperventilation) occurs, kidneys compensate by excreting bicarbonate. Hypokalemia and functional hypocalcemia (tetany) can result.',
 'Identify cause of hyperventilation (anxiety, pain, hypoxia, PE). Treat underlying cause. Monitor electrolytes. Correct severe hypokalemia.'),

('Metabolic Acidosis Compensation', 'compensation', 'Bicarbonate', 'low',
 '[{"test":"Bicarbonate","expected_direction":"low","explanation":"Low bicarbonate indicates metabolic acidosis"},{"test":"Potassium","expected_direction":"high","explanation":"Acidosis shifts potassium out of cells"},{"test":"Chloride","expected_direction":"high","explanation":"Non-anion gap acidosis shows elevated chloride"},{"test":"Creatinine","expected_direction":"high","explanation":"Renal failure is a common cause of metabolic acidosis"}]'::jsonb,
 'Metabolic acidosis: calculate anion gap (Na - Cl - HCO3). High AG: DKA, lactic acidosis, uremia, toxins. Normal AG: diarrhea, RTA, saline infusion.',
 'Treat underlying cause. Sodium bicarbonate if pH <7.1. Diabetic ketoacidosis: insulin + fluids + potassium replacement. Lactic acidosis: treat sepsis/shock.'),

-- ============ COAGULATION ============

('Liver Disease → Coagulopathy', 'cascade', 'PT', 'high',
 '[{"test":"PT","expected_direction":"high","explanation":"Liver unable to synthesize coagulation factors"},{"test":"INR","expected_direction":"high","explanation":"INR rises as synthetic function declines"},{"test":"Albumin","expected_direction":"low","explanation":"Albumin synthesis also impaired"},{"test":"Platelet Count","expected_direction":"low","explanation":"Portal hypertension causes splenic sequestration"},{"test":"Total Bilirubin","expected_direction":"high","explanation":"Hepatic excretory function impaired"}]'::jsonb,
 'Liver disease coagulopathy: prolonged PT/INR is the most sensitive marker of liver synthetic function. PT does not correct with vitamin K in liver failure (vs vitamin K deficiency where it corrects). Platelet count drops from hypersplenism.',
 'Hepatologist referral. FFP for active bleeding. Vitamin K trial (10mg IV) to differentiate from vitamin K deficiency. Avoid NSAIDs and aspirin. Monitor for variceal bleeding.'),

('Vitamin K Deficiency → Bleeding Risk', 'cascade', 'PT', 'high',
 '[{"test":"PT","expected_direction":"high","explanation":"Factors II, VII, IX, X are vitamin K dependent"},{"test":"INR","expected_direction":"high","explanation":"INR elevates as vitamin K-dependent factors decline"},{"test":"Fibrinogen","expected_direction":"low","explanation":"Normal fibrinogen (unlike DIC)"},{"test":"Platelet Count","expected_direction":"low","explanation":"Normal platelets (unlike DIC)"}]'::jsonb,
 'Vitamin K deficiency causes isolated prolongation of PT/INR with normal platelets and fibrinogen. Causes: malabsorption, antibiotics (disrupt gut flora), cholestatic liver disease, warfarin therapy.',
 'Vitamin K 10mg IV or oral. PT should correct within 24-48 hours. If no correction, consider liver disease. Review antibiotics and diet.'),

-- ============ ELECTROLYTE CASCADES ============

('Hyponatremia → Neurological Effects', 'cascade', 'Sodium', 'low',
 '[{"test":"Sodium","expected_direction":"low","explanation":"Serum sodium <135 mEq/L"},{"test":"Potassium","expected_direction":"high","explanation":"May be elevated depending on cause (adrenal insufficiency)"},{"test":"Creatinine","expected_direction":"high","explanation":"Severe hyponatremia can impair renal function"},{"test":"Uric Acid","expected_direction":"low","explanation":"Low uric acid suggests SIADH (dilutional)"}]'::jsonb,
 'Hyponatremia: most common electrolyte abnormality. Causes: SIADH (drugs: SSRIs, carbamazepine), diuretics, heart failure, cirrhosis, adrenal insufficiency. Severe (<120): seizures, coma, brain edema.',
 'Determine volume status. Check serum osmolality, urine osmolality, urine sodium. SIADH: fluid restriction. Hypovolemic: normal saline. Avoid rapid correction (>8 mEq/L/day) — risk of osmotic demyelination.'),

('Hyperkalemia → Cardiac Risk', 'cascade', 'Potassium', 'high',
 '[{"test":"Potassium","expected_direction":"high","explanation":"K >5.5 mEq/L is hyperkalemia"},{"test":"Creatinine","expected_direction":"high","explanation":"Renal failure is the most common cause"},{"test":"Bicarbonate","expected_direction":"low","explanation":"Acidosis shifts potassium out of cells"}]'::jsonb,
 'Hyperkalemia is life-threatening when K >6.5 mEq/L — can cause fatal arrhythmias. First rule out pseudohyperkalemia (hemolyzed sample). Common causes: renal failure, ACE/ARB, K-sparing diuretics, acidosis.',
 'ECG immediately if K >6.0. Calcium gluconate for cardiac protection. Insulin + glucose to shift K intracellularly. Kayexalate to reduce total body K. Review medications. Dialysis if refractory.'),

('Hypokalemia → Arrhythmia Risk', 'cascade', 'Potassium', 'low',
 '[{"test":"Potassium","expected_direction":"low","explanation":"K <3.5 mEq/L is hypokalemia"},{"test":"Magnesium","expected_direction":"low","explanation":"Hypomagnesemia commonly coexists and makes hypokalemia refractory"},{"test":"Sodium","expected_direction":"low","explanation":"May be low if diuretic-induced"}]'::jsonb,
 'Hypokalemia: K <3.0 causes muscle weakness, ileus, arrhythmias. Common causes: diuretics, vomiting, diarrhea, steroids. Always check magnesium — hypokalemia cannot be corrected until magnesium is repleted.',
 'Oral or IV potassium replacement. Check and replace magnesium first. ECG monitoring if K <3.0. Identify and treat cause. Review medications (diuretics, steroids).'),

('Hypercalcemia → Multi-organ Effects', 'cascade', 'Calcium', 'high',
 '[{"test":"Calcium","expected_direction":"high","explanation":"Serum calcium >10.5 mg/dL"},{"test":"PTH","expected_direction":"high","explanation":"High PTH = primary hyperparathyroidism; Low PTH = malignancy or granulomatous disease"},{"test":"Phosphorus","expected_direction":"low","explanation":"PTH increases renal phosphate excretion"},{"test":"Creatinine","expected_direction":"high","explanation":"Hypercalcemia can cause renal vasoconstriction and damage"},{"test":"Alkaline Phosphatase","expected_direction":"high","explanation":"Increased bone turnover if PTH-driven"}]'::jsonb,
 'Hypercalcemia: stones (renal), bones (pain), groans (GI: nausea, constipation), moans (psychiatric: confusion, depression). Most common outpatient cause: hyperparathyroidism. Most common inpatient cause: malignancy.',
 'Check PTH first: high PTH = parathyroid adenoma (surgery curative); low PTH = malignancy workup, vitamin D granulomatous disease. Hydration + furosemide. Bisphosphonates if malignancy-related.'),

-- ============ ADDITIONAL PROGRESSION CHAINS ============

('Hypertension → Target Organ Damage', 'progression', 'Creatinine', 'high',
 '[{"test":"Creatinine","expected_direction":"high","explanation":"Hypertensive nephrosclerosis — glomerular damage from high BP"},{"test":"Urine Microalbumin","expected_direction":"high","explanation":"Early marker of hypertensive kidney damage"},{"test":"BNP","expected_direction":"high","explanation":"Left ventricular hypertrophy from chronic pressure overload"}]'::jsonb,
 'Chronic uncontrolled hypertension damages kidneys (nephrosclerosis), heart (LVH, CHF), brain (stroke), and eyes (retinopathy). Target organ damage assessment is essential at diagnosis and annually.',
 'Target BP <130/80. ACE/ARB preferred (renoprotective). Annual microalbumin, creatinine, ECG. Retinal examination. Lifestyle: salt <5g/day, DASH diet, exercise, weight management.'),

('Obesity → Multi-system Effects (Indian BMI Criteria)', 'metabolic', 'Fasting Glucose', 'high',
 '[{"test":"Fasting Glucose","expected_direction":"high","explanation":"Adiposity drives insulin resistance and glucose intolerance"},{"test":"Triglycerides","expected_direction":"high","explanation":"Visceral fat drives hepatic TG production"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"NAFLD from hepatic fat accumulation"},{"test":"Uric Acid","expected_direction":"high","explanation":"Obesity increases purine metabolism and reduces uric acid excretion"},{"test":"hsCRP","expected_direction":"high","explanation":"Adipose tissue produces inflammatory cytokines"}]'::jsonb,
 'In Indians, metabolic complications start at lower BMI (overweight ≥23, obese ≥25 vs Western 25/30). Visceral adiposity is the key driver. Waist circumference >90cm (men) or >80cm (women) is a stronger predictor than BMI.',
 'Target weight loss 7-10%. Calorie restriction + exercise 150-300min/week. Focus on waist circumference reduction. Address each metabolic component individually.'),

('Smoking → Polycythemia and CVD Risk', 'cascade', 'Hemoglobin', 'high',
 '[{"test":"Hemoglobin","expected_direction":"high","explanation":"Chronic hypoxia from CO exposure stimulates erythropoietin"},{"test":"Hematocrit","expected_direction":"high","explanation":"Secondary polycythemia from chronic hypoxia"},{"test":"WBC Count","expected_direction":"high","explanation":"Smoking causes chronic leukocytosis"},{"test":"hsCRP","expected_direction":"high","explanation":"Smoking triggers systemic inflammation"},{"test":"Fibrinogen","expected_direction":"high","explanation":"Smoking increases clotting tendency"}]'::jsonb,
 'Smoking causes secondary polycythemia (chronic CO exposure), chronic inflammation, and prothrombotic state. Elevated Hb/HCT in a smoker is NOT polycythemia vera — it is secondary and reverses with cessation.',
 'Smoking cessation is the single most important intervention. Polycythemia resolves within weeks of quitting. Screen for COPD if long-term smoker. NRT, varenicline, or bupropion for cessation support.'),

-- ============ DRUG-RELATED CASCADES ============

('Statin → Muscle and Liver Effects', 'cascade', 'SGPT (ALT)', 'high',
 '[{"test":"SGPT (ALT)","expected_direction":"high","explanation":"Statins can cause hepatocyte stress (ALT elevation)"},{"test":"SGOT (AST)","expected_direction":"high","explanation":"AST often accompanies ALT elevation"},{"test":"CPK (CK)","expected_direction":"high","explanation":"Statin myopathy: CK elevation with muscle pain/weakness"}]'::jsonb,
 'Statin side effects: mild ALT elevation (<3x ULN) is common and usually acceptable. Myopathy (muscle pain + CK elevation) is more concerning. Rhabdomyolysis (CK >10x ULN) is rare but dangerous.',
 'ALT <3x ULN: continue statin, monitor. CK mildly elevated without symptoms: monitor. CK >5x ULN or muscle symptoms: stop statin, consider alternative. Never combine statin with gemfibrozil.'),

('Diuretic → Electrolyte Derangement', 'cascade', 'Potassium', 'low',
 '[{"test":"Potassium","expected_direction":"low","explanation":"Thiazide/loop diuretics cause renal potassium wasting"},{"test":"Sodium","expected_direction":"low","explanation":"Diuretics can cause hyponatremia, especially in elderly"},{"test":"Magnesium","expected_direction":"low","explanation":"Loop diuretics also waste magnesium"},{"test":"Uric Acid","expected_direction":"high","explanation":"Thiazides reduce uric acid excretion"},{"test":"Fasting Glucose","expected_direction":"high","explanation":"Hypokalemia impairs insulin secretion"}]'::jsonb,
 'Diuretic-induced electrolyte changes are extremely common and often overlooked. Hypokalemia → hypomagnesemia → refractory hypokalemia is a classic missed diagnosis. Elderly on thiazides are especially prone to hyponatremia.',
 'Check electrolytes within 1-2 weeks of starting diuretics. K+ supplement or K-sparing diuretic if K <3.5. Check magnesium if hypokalemia refractory. Monitor sodium in elderly.'),

('PPI → Nutritional Deficiency Cascade', 'cascade', 'Vitamin B12', 'low',
 '[{"test":"Vitamin B12","expected_direction":"low","explanation":"PPIs reduce gastric acid needed for B12 release from food"},{"test":"Magnesium","expected_direction":"low","explanation":"Long-term PPIs impair magnesium absorption"},{"test":"Calcium","expected_direction":"low","explanation":"Reduced acid impairs calcium absorption, increasing fracture risk"},{"test":"Serum Iron","expected_direction":"low","explanation":"Gastric acid aids non-heme iron absorption"}]'::jsonb,
 'Long-term PPI use (>1 year) causes multiple nutritional deficiencies: B12, magnesium, calcium, iron. Associated with increased fracture risk and C. difficile infection. Overprescribed in India.',
 'Review PPI indication — many patients can step down to H2 blocker or as-needed PPI. Annual B12 and magnesium monitoring. Calcium supplementation. Attempt PPI taper every 6-12 months.'),

('ACE Inhibitor/ARB → Renal and Electrolyte Effects', 'cascade', 'Potassium', 'high',
 '[{"test":"Potassium","expected_direction":"high","explanation":"RAAS inhibition reduces aldosterone, causing potassium retention"},{"test":"Creatinine","expected_direction":"high","explanation":"Expected initial creatinine rise up to 30% from baseline"},{"test":"BUN","expected_direction":"high","explanation":"Reflects reduced GFR from efferent arteriole dilation"}]'::jsonb,
 'ACE/ARB cause expected potassium retention and initial creatinine rise (<30% is acceptable). These drugs are renoprotective in the long run despite initial creatinine bump. Critical in diabetic nephropathy.',
 'Check potassium and creatinine within 1-2 weeks of starting. Creatinine rise <30% is expected and acceptable. If >30% rise, consider renal artery stenosis. Avoid concurrent K+ supplements or K-sparing diuretics.'),

-- ============ ADDITIONAL INDIAN-SPECIFIC ============

('Dengue → Hematological Crisis', 'cascade', 'Platelet Count', 'low',
 '[{"test":"Platelet Count","expected_direction":"low","explanation":"Dengue virus causes bone marrow suppression and platelet destruction"},{"test":"WBC Count","expected_direction":"low","explanation":"Leukopenia is typical in dengue"},{"test":"Hematocrit","expected_direction":"high","explanation":"Plasma leakage causes hemoconcentration — danger sign"},{"test":"SGOT (AST)","expected_direction":"high","explanation":"AST > ALT pattern in dengue (liver and muscle involvement)"},{"test":"SGPT (ALT)","expected_direction":"high","explanation":"Hepatitis component of dengue"}]'::jsonb,
 'Dengue in India: platelet nadir typically day 5-7 of fever. Hematocrit rise >20% indicates plasma leakage (dengue hemorrhagic fever). AST > ALT is characteristic (muscle involvement). Avoid NSAIDs and aspirin.',
 'NS1 antigen (day 1-5), IgM (day 5+). Monitor platelets and hematocrit daily. Hydration (ORS). Avoid aspirin, NSAIDs, IM injections. Platelet transfusion only if <10K or active bleeding. Watch for warning signs: abdominal pain, persistent vomiting.'),

('Malaria → Multi-organ Effects', 'cascade', 'Platelet Count', 'low',
 '[{"test":"Platelet Count","expected_direction":"low","explanation":"Malaria causes splenic sequestration and consumption of platelets"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Parasitized RBCs are destroyed (hemolytic anemia)"},{"test":"Total Bilirubin","expected_direction":"high","explanation":"Indirect bilirubin rises from hemolysis"},{"test":"LDH","expected_direction":"high","explanation":"Released from lysed red cells"},{"test":"Creatinine","expected_direction":"high","explanation":"Severe malaria (P. falciparum) can cause acute kidney injury"}]'::jsonb,
 'Malaria in India: P. vivax is most common but P. falciparum is more dangerous. Thrombocytopenia + anemia + jaundice in a febrile patient = consider malaria. Severe malaria: cerebral, renal, hepatic involvement.',
 'Rapid malaria antigen test + peripheral smear. Chloroquine for P. vivax. Artesunate-based therapy for P. falciparum. Monitor for severe malaria: renal function, glucose, hemoglobin. ICU if cerebral malaria.'),

('Tuberculosis → Chronic Disease Pattern', 'cascade', 'ESR', 'high',
 '[{"test":"ESR","expected_direction":"high","explanation":"Very high ESR (>50-100) is characteristic of TB"},{"test":"Lymphocytes","expected_direction":"high","explanation":"Lymphocyte predominance (relative) suggests TB"},{"test":"Albumin","expected_direction":"low","explanation":"Chronic disease causes hypoalbuminemia"},{"test":"Hemoglobin","expected_direction":"low","explanation":"Anemia of chronic disease"},{"test":"Calcium","expected_direction":"high","explanation":"Granulomas produce 1,25-vitamin D causing hypercalcemia"}]'::jsonb,
 'TB remains highly prevalent in India (27% of global burden). Very high ESR with lymphocytosis, weight loss, and night sweats is classic. Extrapulmonary TB (lymph nodes, spine, intestine) is also common.',
 'Chest X-ray, sputum AFB and culture, GeneXpert MTB/RIF. Mantoux/IGRA for latent TB. 6-month ATT regimen (2 months intensive + 4 months continuation). Monitor liver function on ATT. DOTS program adherence.'),

-- ============ FINAL ENTRIES ============

('Sleep Apnea → Metabolic Syndrome', 'cascade', 'Hemoglobin', 'high',
 '[{"test":"Hemoglobin","expected_direction":"high","explanation":"Chronic intermittent hypoxia stimulates erythropoietin"},{"test":"Hematocrit","expected_direction":"high","explanation":"Secondary polycythemia from nocturnal hypoxia"},{"test":"Fasting Glucose","expected_direction":"high","explanation":"Sleep fragmentation causes insulin resistance"},{"test":"hsCRP","expected_direction":"high","explanation":"OSA causes chronic inflammation"}]'::jsonb,
 'Obstructive sleep apnea (OSA) causes secondary polycythemia, insulin resistance, hypertension, and increased cardiovascular risk. Common in obese males. Often undiagnosed.',
 'Polysomnography for diagnosis. CPAP therapy. Weight loss is most effective treatment. Screen for metabolic syndrome components. Morning headache, daytime somnolence, snoring are clinical clues.'),

('Celiac Disease → Malabsorption Cascade', 'cascade', 'Hemoglobin', 'low',
 '[{"test":"Hemoglobin","expected_direction":"low","explanation":"Iron and folate malabsorption cause anemia"},{"test":"Ferritin","expected_direction":"low","explanation":"Iron malabsorption from duodenal villous atrophy"},{"test":"Calcium","expected_direction":"low","explanation":"Calcium malabsorption"},{"test":"Vitamin D (25-OH)","expected_direction":"low","explanation":"Fat-soluble vitamin malabsorption"},{"test":"Alkaline Phosphatase","expected_direction":"high","explanation":"Metabolic bone disease from calcium/vitamin D malabsorption"}]'::jsonb,
 'Celiac disease is underdiagnosed in India (estimated 1% prevalence in North India). Should be considered in unexplained iron deficiency anemia, osteoporosis, or multiple nutritional deficiencies refractory to treatment.',
 'Anti-tissue transglutaminase IgA (tTG-IgA). Total IgA to rule out IgA deficiency. Upper GI endoscopy with duodenal biopsy. Strict gluten-free diet is the treatment. Monitor nutritional recovery.');


-- ============================================================
-- PART 2: TEST RELATIONSHIPS EXPANSION (70+ new entries)
-- ============================================================

INSERT INTO test_relationships (test_a, test_b, relationship_type, condition_context, clinical_significance, example_pattern, bidirectional) VALUES

-- Lipid Panel Extended
('Total Cholesterol', 'HDL Cholesterol', 'prognostic', 'Cardiovascular Risk', 'TC:HDL ratio is a strong cardiovascular risk predictor; ratio >5 is high risk', 'TC 240 + HDL 40 = ratio 6.0 indicating high cardiovascular risk', true),
('Triglycerides', 'HDL Cholesterol', 'prognostic', 'Insulin Resistance Surrogate', 'TG:HDL ratio >3.5 is a surrogate marker for insulin resistance and small dense LDL', 'TG 200 + HDL 40 = TG:HDL ratio 5.0 indicating significant insulin resistance', true),
('LDL Cholesterol', 'hsCRP', 'prognostic', 'Residual Cardiovascular Risk', 'High LDL + high hsCRP indicates both lipid and inflammatory cardiovascular risk', 'LDL 160 + hsCRP 4.5 = dual-risk factor profile needing aggressive treatment', true),
('Triglycerides', 'LDL Cholesterol', 'differential', 'Lipid Pattern Classification', 'Isolated high TG (normal LDL) suggests carb-driven dyslipidemia; both high suggests mixed', 'TG 300 + LDL 180 = mixed hyperlipidemia needing combination therapy', true),
('Apolipoprotein B', 'LDL Cholesterol', 'confirms', 'Atherogenic Particle Count', 'ApoB better reflects atherogenic particle number; ApoB/LDL discordance important in metabolic syndrome', 'ApoB 130 + LDL 110 = discordance suggesting more small dense LDL particles than LDL alone suggests', true),
('Homocysteine', 'Vitamin B12', 'confirms', 'Cardiovascular Risk and B12 Status', 'High homocysteine with low B12 confirms functional B12 deficiency with cardiovascular risk', 'Homocysteine 18 + B12 200 = functional B12 deficiency even at borderline B12 levels', true),
('Homocysteine', 'Folic Acid', 'confirms', 'Cardiovascular Risk and Folate Status', 'High homocysteine with low folate confirms folate deficiency as cause', 'Homocysteine 20 + Folic Acid 2.5 = folate deficiency causing hyperhomocysteinemia', true),
('Lipoprotein(a)', 'LDL Cholesterol', 'prognostic', 'Genetic Cardiovascular Risk', 'Lp(a) is an independent genetic risk factor; high Lp(a) + high LDL = very high risk', 'Lp(a) 80 + LDL 160 = very high cardiovascular risk, consider aggressive LDL lowering', true),

-- Liver Panel Extended
('SGPT (ALT)', 'Alkaline Phosphatase', 'differential', 'Liver Injury Pattern', 'ALT predominant = hepatocellular; ALP predominant = cholestatic; both = mixed pattern', 'ALT 200 + ALP 100 (R factor >5) = hepatocellular injury; ALT 80 + ALP 400 (R <2) = cholestatic', true),
('GGT', 'Alkaline Phosphatase', 'confirms', 'Hepatobiliary vs Bone ALP', 'Elevated ALP with elevated GGT confirms hepatic origin; normal GGT with high ALP suggests bone', 'ALP 300 + GGT 150 = hepatobiliary source; ALP 300 + GGT normal = bone source (Paget, metastases)', true),
('Albumin', 'Total Protein', 'confirms', 'Liver Synthetic Function', 'Low albumin with normal total protein suggests elevated globulins (inflammation, myeloma)', 'Albumin 2.5 + Total Protein 8.0 = low albumin with high globulin gap — check SPEP', true),
('Albumin', 'Globulin', 'differential', 'A:G Ratio Assessment', 'A:G ratio <1 suggests chronic liver disease, multiple myeloma, or chronic infection', 'Albumin 2.8 + Globulin 4.5 = reversed A:G ratio, needs SPEP and liver workup', true),
('SGOT (AST)', 'SGPT (ALT)', 'differential', 'Alcoholic vs Non-alcoholic Liver Disease', 'AST:ALT ratio >2 suggests alcoholic hepatitis; ALT > AST suggests NAFLD/viral', 'AST 180 + ALT 80 (ratio 2.25) = alcoholic pattern; ALT 120 + AST 80 (ratio 0.67) = NAFLD', true),
('Total Bilirubin', 'Albumin', 'prognostic', 'Liver Disease Severity', 'High bilirubin + low albumin indicates advanced liver disease (Child-Pugh scoring)', 'Bilirubin 4.5 + Albumin 2.5 = significant liver dysfunction, assess for cirrhosis', true),
('GGT', 'Triglycerides', 'confirms', 'NAFLD Assessment', 'Both elevated together suggests metabolic fatty liver disease', 'GGT 85 + TG 250 = NAFLD likely, correlate with ultrasound and metabolic syndrome criteria', true),

-- Kidney Panel Extended
('Creatinine', 'Urine Microalbumin', 'prognostic', 'Diabetic Nephropathy Screening', 'Microalbuminuria with normal creatinine = early nephropathy; both abnormal = established', 'Creatinine normal + Microalbumin 60 = early diabetic nephropathy — start ACE/ARB', true),
('BUN', 'Creatinine', 'differential', 'Pre-renal vs Renal Azotemia', 'BUN:Creatinine ratio >20 suggests pre-renal (dehydration); <15 suggests intrinsic renal disease', 'BUN 56 + Cr 2.0 = ratio 28 pre-renal; BUN 30 + Cr 3.0 = ratio 10 intrinsic renal disease', true),
('Potassium', 'Creatinine', 'monitoring', 'Renal Potassium Handling', 'Rising potassium with rising creatinine suggests renal failure-related hyperkalemia', 'K 5.8 + Cr 2.5 = CKD with dangerous hyperkalemia — ECG immediately', true),
('Calcium', 'Creatinine', 'monitoring', 'CKD Mineral Bone Disease', 'Low calcium with elevated creatinine suggests CKD-MBD developing', 'Calcium 8.0 + Cr 2.0 = CKD with secondary hyperparathyroidism risk, check PTH', true),
('Uric Acid', 'BUN', 'confirms', 'Renal Retention Pattern', 'Both elevated together suggests impaired renal excretion', 'Uric Acid 9.5 + BUN 35 = renal retention of waste products', true),

-- CBC Extended
('Hemoglobin', 'Reticulocyte Count', 'differential', 'Anemia Production vs Destruction', 'Low Hb + high retics = hemolysis or bleeding; low Hb + low retics = production failure', 'Hb 7 + Retics 8% = hemolytic anemia or acute blood loss; Hb 7 + Retics 0.5% = aplastic/nutritional', true),
('MCV', 'MCH', 'confirms', 'Anemia Morphology', 'Both low = microcytic hypochromic (iron def, thalassemia); both high = macrocytic (B12, folate)', 'MCV 68 + MCH 22 = microcytic hypochromic — check iron studies and Hb HPLC', true),
('MCHC', 'MCV', 'confirms', 'Red Cell Characterization', 'Low MCHC with low MCV confirms hypochromic microcytic anemia', 'MCHC 28 + MCV 70 = hypochromic microcytic — iron deficiency or thalassemia', true),
('Platelet Count', 'WBC Count', 'monitoring', 'Bone Marrow Assessment', 'Both low suggests bone marrow failure; both high suggests myeloproliferative disorder', 'Platelets 600K + WBC 15K = possible myeloproliferative disorder, check JAK2', true),
('Neutrophils', 'Lymphocytes', 'differential', 'NLR Prognostic Marker', 'Neutrophil-to-lymphocyte ratio (NLR) >3 indicates systemic inflammation; >5 suggests severe infection', 'Neut 80% + Lymph 10% = NLR 8 indicating severe inflammatory response', true),
('Eosinophils', 'Total IgE', 'confirms', 'Allergic Response Assessment', 'Both elevated together strongly suggests allergic disorder or parasitic infection', 'Eosinophils 12% + IgE 800 = significant allergic/parasitic response', true),
('Hemoglobin', 'ESR', 'monitoring', 'Anemia with Inflammation', 'Low Hb + high ESR suggests anemia of chronic disease or chronic infection', 'Hb 9 + ESR 70 = anemia of chronic disease — investigate underlying inflammation source', true),
('RDW', 'Hemoglobin', 'prognostic', 'RDW as Prognostic Marker', 'High RDW with anemia is a predictor of cardiovascular mortality independent of other factors', 'RDW 18 + Hb 10 = high RDW anemia — investigate cause and assess cardiovascular risk', true),

-- Iron Studies Extended
('Ferritin', 'CRP', 'differential', 'True Iron Overload vs Inflammation', 'High ferritin + high CRP = inflammatory (acute phase reactant); high ferritin + normal CRP = true iron overload', 'Ferritin 800 + CRP 25 = inflammatory ferritin; Ferritin 800 + CRP normal = investigate hemochromatosis', true),
('Transferrin Saturation', 'Serum Iron', 'confirms', 'Iron Loading Assessment', 'TSAT >45% with high iron strongly suggests iron overload; low TSAT + low iron = iron deficiency', 'TSAT 55% + Iron 200 = iron overload pattern, check HFE gene; TSAT 10% + Iron 20 = severe iron deficiency', true),
('Ferritin', 'Hemoglobin', 'monitoring', 'Iron Repletion Response', 'Rising ferritin with rising Hb confirms response to iron therapy', 'Ferritin 8→45 + Hb 8→11 over 8 weeks = good response to iron supplementation', true),

-- Thyroid Extended
('TSH', 'Anti-TPO Antibodies', 'prognostic', 'Autoimmune Thyroid Progression', 'High TSH + positive anti-TPO = Hashimoto with higher progression risk (4.3%/year)', 'TSH 8 + Anti-TPO 250 = autoimmune subclinical hypothyroidism, higher progression risk', true),
('Free T4', 'Free T3', 'differential', 'Thyroid Hormone Conversion', 'Low T3 with normal T4 may indicate sick euthyroid or conversion problem; T3 toxicosis = high T3 with normal T4', 'FT4 normal + FT3 high + TSH low = T3 thyrotoxicosis; FT4 low + FT3 low + TSH elevated = hypothyroidism', true),
('TSH', 'Total Cholesterol', 'monitoring', 'Thyroid-Lipid Axis', 'High TSH correlates with elevated cholesterol; normalizing TSH often normalizes lipids', 'TSH 12 + TC 280 = hypothyroid dyslipidemia — recheck lipids after TSH normalizes on levothyroxine', true),

-- Diabetes Extended
('HbA1c', 'Fasting Insulin', 'prognostic', 'Beta Cell Function Assessment', 'High HbA1c with falling insulin indicates beta cell failure progression', 'HbA1c 8 + Fasting Insulin 4 = beta cell exhaustion, may need insulin therapy', true),
('Fasting Glucose', 'PP Glucose', 'confirms', 'Diabetes Diagnosis and Control', 'Both elevated confirms diabetes; PP glucose >200 is diagnostic; isolated PP elevation may be earlier marker', 'FBS 130 + PP 280 = poorly controlled diabetes; FBS normal + PP 200 = impaired glucose tolerance', true),
('Fasting Insulin', 'Triglycerides', 'confirms', 'Insulin Resistance Metabolic Pattern', 'High insulin with high TG strongly suggests insulin resistance driving hepatic lipogenesis', 'Fasting Insulin 25 + TG 250 = classic insulin resistance-driven dyslipidemia pattern', true),
('HbA1c', 'Creatinine', 'monitoring', 'Diabetic Kidney Disease', 'Rising creatinine in a diabetic with high HbA1c suggests diabetic nephropathy progression', 'HbA1c 8.5 + Creatinine 1.8 = diabetic nephropathy — intensify glucose and BP control, ACE/ARB', true),
('C-Peptide', 'Fasting Glucose', 'differential', 'Type 1 vs Type 2 Diabetes', 'Low C-peptide = low insulin production (Type 1/LADA); high C-peptide = insulin resistance (Type 2)', 'C-Peptide 0.3 + FBS 250 = low insulin production (Type 1 pattern); C-Peptide 5.0 + FBS 150 = Type 2', true),

-- Inflammation Extended
('CRP', 'Ferritin', 'differential', 'Inflammatory vs Iron Overload Ferritin', 'CRP normal + high ferritin = true iron overload; CRP high + high ferritin = acute phase response', 'CRP 35 + Ferritin 500 = inflammatory ferritin, not iron overload; treat inflammation source', true),
('ESR', 'Albumin', 'confirms', 'Chronic Disease Assessment', 'High ESR + low albumin indicates significant chronic inflammatory or consumptive disease', 'ESR 80 + Albumin 2.5 = significant chronic disease process — TB, malignancy, autoimmune', true),
('hsCRP', 'Fibrinogen', 'confirms', 'Cardiovascular Inflammation', 'Both elevated together indicates heightened cardiovascular inflammatory risk', 'hsCRP 5.0 + Fibrinogen 500 = significant vascular inflammation and prothrombotic state', true),
('CRP', 'Procalcitonin', 'differential', 'Bacterial vs Non-bacterial Infection', 'High procalcitonin strongly suggests bacterial infection; CRP rises in both bacterial and viral', 'CRP 80 + Procalcitonin 5.0 = bacterial infection; CRP 80 + Procalcitonin <0.5 = likely viral', true),

-- Electrolyte Extended
('Calcium', 'PTH', 'differential', 'Calcium Disorder Classification', 'High Ca + high PTH = primary hyperparathyroidism; high Ca + low PTH = malignancy/granulomatous', 'Calcium 11.5 + PTH 120 = primary hyperparathyroidism; Calcium 12 + PTH suppressed = malignancy', true),
('Calcium', 'Albumin', 'confirms', 'Corrected Calcium Assessment', 'Low albumin causes falsely low total calcium; correct: add 0.8 for each 1g/dL albumin below 4.0', 'Calcium 7.8 + Albumin 2.5 = corrected calcium 9.0 (normal) — pseudo-hypocalcemia from low albumin', true),
('Sodium', 'Osmolality', 'differential', 'Hyponatremia Classification', 'Serum osmolality helps classify hyponatremia: low = true hyponatremia; normal/high = pseudohyponatremia', 'Na 128 + Osm 260 = true hyponatremia; Na 128 + Osm 295 = pseudohyponatremia (hyperglycemia, lipemia)', true),
('Magnesium', 'Potassium', 'monitoring', 'Refractory Hypokalemia', 'Low Mg with low K = magnesium must be repleted first for potassium correction to work', 'Mg 1.2 + K 2.8 = hypomagnesemia-induced refractory hypokalemia — replace Mg first', true),
('Magnesium', 'Calcium', 'confirms', 'Hypomagnesemia Effects', 'Low Mg causes PTH resistance leading to hypocalcemia', 'Mg 1.0 + Ca 7.5 = hypomagnesemia-induced hypocalcemia — Mg replacement will correct both', true),
('Phosphorus', 'Calcium', 'monitoring', 'CKD Mineral Metabolism', 'Calcium x Phosphorus product >55 increases risk of metastatic calcification in CKD', 'Ca 10 + Phos 6.0 = CaP product 60 — risk of soft tissue calcification, needs phosphate binder', true),

-- Urine Extended
('Urine Protein', 'Urine Creatinine', 'confirms', 'Proteinuria Quantification', 'Spot urine protein:creatinine ratio approximates 24hr urine protein (avoids collection)', 'Urine PCR 3.5 ≈ 3.5g/day proteinuria (nephrotic range)', true),
('Urine RBC', 'Urine Protein', 'differential', 'Glomerular vs Non-glomerular Hematuria', 'Hematuria + proteinuria suggests glomerular origin; isolated hematuria suggests urological cause', 'Urine RBC 50/hpf + Protein 2+ = glomerulonephritis; Urine RBC 50/hpf + Protein trace = stone/tumor', true),
('Urine Glucose', 'Fasting Glucose', 'confirms', 'Renal Threshold Assessment', 'Glucosuria with blood glucose <180 suggests low renal threshold (pregnancy, Fanconi syndrome)', 'Urine glucose ++ + FBS 120 = low renal threshold or SGLT2 inhibitor effect', true),

-- Bone Metabolism Extended
('Vitamin D (25-OH)', 'PTH', 'confirms', 'Vitamin D-PTH Axis', 'Low vitamin D with elevated PTH = secondary hyperparathyroidism; both need treatment', 'Vitamin D 12 + PTH 95 = significant secondary hyperparathyroidism from vitamin D deficiency', true),
('Alkaline Phosphatase', 'Calcium', 'differential', 'Bone vs Liver ALP', 'High ALP + low calcium = metabolic bone disease; high ALP + normal calcium = liver or bone Paget', 'ALP 350 + Ca 7.8 = osteomalacia; ALP 350 + Ca normal = Paget disease or liver origin', true),

-- Cardiac Markers Extended
('Troponin', 'BNP', 'differential', 'Cardiac Injury vs Heart Failure', 'High troponin = myocardial injury; high BNP = heart failure/volume overload; both = acute CHF with injury', 'Troponin 2.0 + BNP 800 = acute heart failure with myocardial injury — urgent cardiology', true),
('BNP', 'Creatinine', 'monitoring', 'Cardiorenal Syndrome', 'BNP rises in both heart failure and renal failure; interpret BNP in context of renal function', 'BNP 500 + Cr 3.0 = could be renal rather than cardiac BNP elevation; use NT-proBNP cutoffs adjusted for GFR', true),

-- Coagulation Extended
('PT', 'aPTT', 'differential', 'Coagulation Pathway Assessment', 'Prolonged PT alone = extrinsic (Factor VII); prolonged aPTT alone = intrinsic; both = common pathway', 'PT 18 + aPTT normal = vitamin K deficiency or warfarin; PT normal + aPTT 55 = hemophilia or lupus anticoagulant', true),
('D-Dimer', 'Fibrinogen', 'differential', 'DIC vs DVT Assessment', 'High D-dimer + low fibrinogen = DIC; high D-dimer + normal fibrinogen = DVT/PE', 'D-dimer 8.0 + Fibrinogen 80 = DIC; D-dimer 3.0 + Fibrinogen 400 = DVT/PE likely', true),

-- Cross-System Correlations
('Ferritin', 'SGPT (ALT)', 'confirms', 'Iron-Mediated Liver Damage', 'Very high ferritin + elevated ALT suggests iron overload hepatopathy (hemochromatosis or transfusion)', 'Ferritin 1200 + ALT 85 = iron-mediated liver damage, check TSAT and HFE gene', true),
('Uric Acid', 'HDL Cholesterol', 'confirms', 'Metabolic Syndrome Triad', 'High uric acid + low HDL is a strong marker for metabolic syndrome and insulin resistance', 'Uric Acid 8.5 + HDL 35 = metabolic syndrome pattern, check HOMA-IR and waist circumference', true),
('Vitamin D (25-OH)', 'HbA1c', 'monitoring', 'Vitamin D-Diabetes Connection', 'Low vitamin D is associated with increased insulin resistance and diabetes risk in Indian population', 'Vitamin D 15 + HbA1c 6.0 = vitamin D deficiency may be contributing to glucose dysregulation', true),
('MCV', 'GGT', 'confirms', 'Alcohol Use Assessment', 'Both elevated together strongly suggests alcohol use disorder', 'MCV 105 + GGT 180 = high suspicion for chronic alcohol use — counsel and screen for liver disease', true),
('Hemoglobin', 'Vitamin B12', 'monitoring', 'B12-Anemia Relationship', 'Low B12 with anemia suggests B12 deficiency; low B12 without anemia = subclinical deficiency', 'Hb 11 + B12 180 = subclinical B12 deficiency with early anemia — supplement and monitor', true),
('TSH', 'CPK (CK)', 'differential', 'Thyroid vs Statin Myopathy', 'High CK + high TSH = hypothyroid myopathy (not statin side effect); check TSH before blaming statin', 'TSH 15 + CK 400 = hypothyroid myopathy — levothyroxine will normalize CK; do not stop statin', true),
('Platelet Count', 'Total Bilirubin', 'prognostic', 'Chronic Liver Disease Severity', 'Low platelets + high bilirubin indicates advanced cirrhosis with portal hypertension', 'Platelets 85K + Bilirubin 3.5 = cirrhosis with portal hypertension — variceal screening needed', true),
('ESR', 'Eosinophils', 'differential', 'Parasitic vs Autoimmune', 'High ESR + high eosinophils = parasitic infection or eosinophilic conditions; high ESR alone = autoimmune/TB', 'ESR 60 + Eosinophils 15% = consider parasitic infection (helminths) or allergic conditions', true),
('Hemoglobin', 'MCV', 'differential', 'Dual Deficiency Detection', 'Normal MCV with anemia may mask concurrent iron + B12 deficiency (microcytic + macrocytic = normal MCV)', 'Hb 8 + MCV 88 (normal) + high RDW = possible combined iron + B12 deficiency — check both', true);


-- ============================================================
-- PART 3: ADDITIONAL DISEASE SIGNATURES
-- ============================================================

INSERT INTO disease_signatures (disease_name, icd10_code, category, required_tests, supporting_tests, exclusion_criteria, prevalence_india, min_confidence_to_flag, key_differentials, recommended_followup, lifestyle_relevance) VALUES

('Hemochromatosis', 'E83.1', 'hematologic',
 '[{"test":"Ferritin","direction":"high","weight":1.0},{"test":"Transferrin Saturation","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Serum Iron","direction":"high","weight":0.3},{"test":"SGPT (ALT)","direction":"high","weight":0.3},{"test":"Fasting Glucose","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'uncommon', 0.7,
 '{"Inflammatory hyperferritinemia","Alcoholic liver disease","Transfusion-related iron overload"}',
 '{"HFE gene testing","Liver MRI T2* for iron quantification","Fasting transferrin saturation"}',
 '{"Avoid iron supplements and vitamin C supplements","Limit red meat","Avoid alcohol","Regular phlebotomy"}'),

('Gilbert Syndrome', 'E80.4', 'hepatic',
 '[{"test":"Total Bilirubin","direction":"high","weight":1.0},{"test":"Indirect Bilirubin","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Direct Bilirubin","direction":"low","weight":0.3}]'::jsonb,
 '{}', 'common', 0.7,
 '{"Hemolytic anemia","Viral hepatitis","Drug-induced liver injury"}',
 '{"Repeat bilirubin after 12hr fast (rises with fasting)","CBC and reticulocyte count to rule out hemolysis","Liver enzymes to rule out hepatitis"}',
 '{"Benign condition — no treatment needed","Bilirubin rises with fasting, stress, illness","Avoid prolonged fasting"}'),

('PCOS (Polycystic Ovarian Syndrome)', 'E28.2', 'reproductive',
 '[{"test":"Testosterone","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Fasting Insulin","direction":"high","weight":0.4},{"test":"HOMA-IR","direction":"high","weight":0.3},{"test":"LH","direction":"high","weight":0.3},{"test":"DHEA-S","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.6,
 '{"Congenital adrenal hyperplasia","Cushing syndrome","Androgen-secreting tumor","Thyroid disease"}',
 '{"Pelvic ultrasound","LH:FSH ratio","17-OH Progesterone","OGTT","Lipid profile"}',
 '{"Weight loss 5-10% can restore ovulation","Low glycemic index diet","Regular exercise 150min/week","Reduce refined carbs"}'),

('Tropical Pulmonary Eosinophilia', 'J82', 'infectious',
 '[{"test":"Eosinophils","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Total IgE","direction":"high","weight":0.5},{"test":"ESR","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'common', 0.6,
 '{"Asthma","Allergic bronchopulmonary aspergillosis","Drug allergy","Parasitic infection"}',
 '{"Total IgE levels (usually >1000)","Chest X-ray","Stool examination","Filarial antibody test"}',
 '{"DEC (Diethylcarbamazine) treatment","Complete course of anti-filarial therapy","Avoid mosquito exposure"}'),

('Anemia of Chronic Disease', 'D63.8', 'hematologic',
 '[{"test":"Hemoglobin","direction":"low","weight":1.0},{"test":"Ferritin","direction":"high","weight":0.8}]'::jsonb,
 '[{"test":"Serum Iron","direction":"low","weight":0.4},{"test":"CRP","direction":"high","weight":0.4},{"test":"ESR","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'common', 0.6,
 '{"Iron deficiency anemia","Thalassemia","Chronic kidney disease anemia","Myelodysplastic syndrome"}',
 '{"Reticulocyte count","Serum iron and TIBC","CRP and ESR","Peripheral blood smear"}',
 '{"Treat underlying disease","Do NOT give iron supplements unless true concurrent iron deficiency","Erythropoiesis-stimulating agents if renal cause"}'),

('Pseudothrombocytopenia (EDTA artifact)', 'D69.6', 'hematologic',
 '[{"test":"Platelet Count","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"MPV","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'common', 0.5,
 '{"True ITP","Drug-induced thrombocytopenia","Dengue","Bone marrow failure"}',
 '{"Repeat CBC in citrate tube (blue top)","Peripheral blood smear for platelet clumps","Do NOT transfuse platelets for pseudothrombocytopenia"}',
 '{"No treatment needed — this is a lab artifact","Document in medical record to avoid future unnecessary workups"}'),

('Subclinical Hypothyroidism', 'E02', 'endocrine',
 '[{"test":"TSH","direction":"high","weight":1.0}]'::jsonb,
 '[{"test":"Anti-TPO Antibodies","direction":"high","weight":0.4},{"test":"Total Cholesterol","direction":"high","weight":0.2}]'::jsonb,
 '{}', 'very_common', 0.5,
 '{"Overt hypothyroidism","Recovery phase of thyroiditis","Non-thyroidal illness","Drug-induced TSH elevation"}',
 '{"Repeat TSH in 6-8 weeks","Anti-TPO antibodies","Lipid profile","Free T4"}',
 '{"Selenium supplementation may help if anti-TPO positive","Monitor thyroid function every 6-12 months","Treat if TSH >10 or symptomatic"}'),

('Folate Deficiency', 'D52.0', 'nutritional',
 '[{"test":"Folic Acid","direction":"low","weight":1.0}]'::jsonb,
 '[{"test":"MCV","direction":"high","weight":0.4},{"test":"Hemoglobin","direction":"low","weight":0.3},{"test":"Homocysteine","direction":"high","weight":0.3}]'::jsonb,
 '{}', 'common', 0.6,
 '{"B12 deficiency","Myelodysplastic syndrome","Drug-induced (methotrexate, phenytoin)","Alcohol-related"}',
 '{"Always check B12 before treating folate deficiency","Peripheral blood smear","Reticulocyte count"}',
 '{"Folic acid 5mg daily","Green leafy vegetables, lentils, fortified cereals","Critical supplementation during pregnancy"}');


-- ============================================================
-- PART 4: ADDITIONAL DRUG-LAB INTERACTIONS
-- ============================================================

INSERT INTO drug_lab_interactions (drug_salt, affected_test, effect_direction, magnitude, mechanism, clinical_note, common_brands) VALUES

-- Methotrexate
('Methotrexate', 'SGPT (ALT)', 'increase', 'significant', 'Direct hepatotoxicity from folate antagonism', 'Monitor LFTs every 4-8 weeks. Supplement with folic acid 5mg weekly (not on MTX day).', '{"Folitrax","Methotrexate"}'),
('Methotrexate', 'WBC Count', 'decrease', 'significant', 'Bone marrow suppression (folate antagonism)', 'Monitor CBC weekly initially, then monthly. Hold if WBC <3500 or ANC <1500.', '{"Folitrax","Methotrexate"}'),
('Methotrexate', 'Platelet Count', 'decrease', 'moderate', 'Bone marrow suppression', 'Monitor platelets. Hold MTX if platelets <100K.', '{"Folitrax","Methotrexate"}'),

-- Carbamazepine
('Carbamazepine', 'Sodium', 'decrease', 'moderate', 'SIADH-like effect causing water retention', 'Check sodium within 1-2 weeks of starting. Monitor especially in elderly.', '{"Tegretol","Zen Retard","Carbatol"}'),
('Carbamazepine', 'WBC Count', 'decrease', 'moderate', 'Bone marrow suppression (rare but serious)', 'Monitor CBC regularly. Aplastic anemia is rare but potentially fatal.', '{"Tegretol","Zen Retard"}'),

-- Amlodipine
('Amlodipine', 'SGPT (ALT)', 'increase', 'minimal', 'Rare hepatotoxicity', 'Monitor if patient develops jaundice or unexplained fatigue.', '{"Amlogard","Amlong","Amlip"}'),

-- Metoprolol
('Metoprolol', 'Fasting Glucose', 'increase', 'minimal', 'Beta-blockers can mask hypoglycemia symptoms and slightly impair glucose metabolism', 'Monitor glucose in diabetics. May mask hypoglycemia symptoms. Prefer cardioselective beta-blockers.', '{"Betaloc","Met XL","Metolar"}'),
('Metoprolol', 'Triglycerides', 'increase', 'minimal', 'Beta-blockers can slightly increase TG and decrease HDL', 'Monitor lipids. Effect is small and cardiovascular benefit usually outweighs.', '{"Betaloc","Met XL"}'),

-- Lithium
('Lithium', 'TSH', 'increase', 'moderate', 'Lithium inhibits thyroid hormone release causing hypothyroidism in 20-30%', 'Check TSH every 6 months. Hypothyroidism develops in 20-30% of lithium users.', '{"Licab","Lithium Carbonate"}'),
('Lithium', 'Creatinine', 'increase', 'moderate', 'Long-term lithium causes nephrogenic diabetes insipidus and interstitial nephritis', 'Monitor renal function every 6 months. Maintain adequate hydration.', '{"Licab","Lithium Carbonate"}'),

-- Oral Contraceptives
('Ethinyl Estradiol', 'Triglycerides', 'increase', 'moderate', 'Estrogen increases hepatic VLDL production', 'Monitor lipids. Contraindicated if TG >500 (pancreatitis risk). Consider progestin-only alternative.', '{"Mala-D","Ovral","Novelon"}'),
('Ethinyl Estradiol', 'Total Bilirubin', 'increase', 'minimal', 'Estrogen can cause intrahepatic cholestasis', 'Monitor LFTs. Stop if jaundice develops.', '{"Mala-D","Ovral","Novelon"}'),

-- Dapsone
('Dapsone', 'Hemoglobin', 'decrease', 'moderate', 'Dose-dependent hemolytic anemia, especially in G6PD deficiency', 'Check G6PD before starting. Monitor CBC monthly. Reduce dose if methemoglobinemia.', '{"Dapsone","DDS"}'),
('Dapsone', 'Reticulocyte Count', 'increase', 'moderate', 'Compensatory reticulocytosis from chronic hemolysis', 'Expected finding on dapsone. Concern only if severe anemia develops.', '{"Dapsone","DDS"}');


-- ============================================================
-- PART 5: ADDITIONAL REVERSIBILITY STAGING
-- ============================================================

INSERT INTO reversibility_staging (condition, stages, key_monitoring_tests, reversal_evidence) VALUES

('Metabolic Syndrome Progression', '[
  {"stage":1,"name":"At-Risk","criteria":{"Triglycerides":"Borderline (150-199)","HDL Cholesterol":"Borderline low","Fasting Glucose":"90-99 mg/dL"},"reversibility":"fully_reversible","time_to_reverse":"3-6 months with lifestyle changes","interventions":["Lifestyle modification","Weight loss 5%","Exercise 150min/week"]},
  {"stage":2,"name":"Metabolic Syndrome (3+ criteria)","criteria":{"Triglycerides":">150","HDL Cholesterol":"<40 (M) or <50 (F)","Fasting Glucose":">100","Waist":"M>90cm, F>80cm (Indian criteria)"},"reversibility":"mostly_reversible","time_to_reverse":"6-12 months with intensive lifestyle","interventions":["Intensive lifestyle intervention","Consider metformin","Treat each component","Weight loss 7-10%"]},
  {"stage":3,"name":"Metabolic Syndrome with Complications","criteria":{"HbA1c":">6.5%","SGPT (ALT)":"Elevated (NAFLD)","Uric Acid":"Elevated"},"reversibility":"partially_reversible","time_to_reverse":"Ongoing management","interventions":["Medication for each component","Hepatologist referral for NAFLD","Screen for cardiovascular disease","Allopurinol if gout"]}
]'::jsonb,
 '{"Triglycerides","HDL Cholesterol","Fasting Glucose","HbA1c","SGPT (ALT)","Uric Acid","hsCRP"}',
 'Finnish Diabetes Prevention Study and DPP showed 58% reduction in diabetes with lifestyle intervention. Weight loss of 5-7% significantly improves all metabolic syndrome components.'),

('Iron Overload Progression', '[
  {"stage":1,"name":"Biochemical Iron Overload","criteria":{"Ferritin":">300 (M) or >200 (F)","Transferrin Saturation":">45%"},"reversibility":"fully_reversible","time_to_reverse":"Months with regular phlebotomy","interventions":["Therapeutic phlebotomy every 1-2 weeks","Target ferritin 50-100","HFE gene testing"]},
  {"stage":2,"name":"Early Organ Involvement","criteria":{"Ferritin":">1000","SGPT (ALT)":"Elevated","Fasting Glucose":"Elevated"},"reversibility":"mostly_reversible","time_to_reverse":"6-12 months of intensive phlebotomy","interventions":["Aggressive phlebotomy","Liver MRI T2*","Screen for cardiomyopathy","Tight glucose control"]},
  {"stage":3,"name":"Advanced Organ Damage","criteria":{"Ferritin":">2000","Albumin":"Low","HbA1c":"Elevated"},"reversibility":"partially_reversible","time_to_reverse":"Organ damage may be permanent","interventions":["Phlebotomy or chelation therapy","Manage diabetes","Cardiac monitoring","Liver transplant evaluation if cirrhosis"]}
]'::jsonb,
 '{"Ferritin","Transferrin Saturation","SGPT (ALT)","Fasting Glucose","HbA1c"}',
 'Early phlebotomy prevents organ damage in hemochromatosis. Liver fibrosis can regress with iron depletion. Cardiac iron overload is reversible with chelation. Diabetes may persist.');
