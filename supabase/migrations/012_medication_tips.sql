-- Migration 012: Medication Tips Knowledge Base
-- Stores intelligent notes for common medications and supplements

CREATE TABLE IF NOT EXISTS medication_tips (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  medication_generic_name TEXT NOT NULL,
  brand_names TEXT[] DEFAULT '{}',
  tip_text TEXT NOT NULL,
  timing_recommendation TEXT,
  absorption_notes TEXT,
  warnings TEXT,
  food_interaction TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- No RLS needed — this is public reference data
ALTER TABLE medication_tips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read medication tips" ON medication_tips FOR SELECT USING (true);

-- Create index for fast lookup
CREATE INDEX idx_medication_tips_generic ON medication_tips (LOWER(medication_generic_name));

-- ============================
-- SEED DATA: Supplements
-- ============================

INSERT INTO medication_tips (medication_generic_name, brand_names, tip_text, timing_recommendation, absorption_notes, warnings, food_interaction) VALUES

('omega 3', ARRAY['Fish Oil', 'Omega-3', 'EPA/DHA', 'Cod Liver Oil', 'MaxEPA'],
 'Take with a fatty meal for best absorption. Morning or dinner works well.',
 'With largest meal',
 'Fat-soluble — needs dietary fat for proper absorption. Enteric-coated capsules reduce fishy burps.',
 'May increase bleeding risk if on blood thinners. Refrigerate to prevent oxidation.',
 'Take WITH food, preferably a meal containing fat'),

('vitamin d3', ARRAY['Cholecalciferol', 'D3', 'Vitamin D', 'Calcirol', 'Arachitol'],
 'Fat-soluble — take with your largest meal. Pair with Vitamin K2 for better calcium direction.',
 'With largest meal',
 'Requires dietary fat for absorption. K2 helps direct calcium to bones instead of arteries.',
 'Very high doses (>10,000 IU daily) need monitoring. Check levels every 3-6 months.',
 'Take WITH a fat-containing meal. Avoid taking with fiber supplements.'),

('vitamin b12', ARRAY['Methylcobalamin', 'Cyanocobalamin', 'Mecobalamin', 'Methylcobal', 'Neurobion'],
 'Best absorbed on an empty stomach or with light food. If taking methylcobalamin, morning is ideal.',
 'Morning, empty stomach or light food',
 'Methylcobalamin is the active form — better absorbed than cyanocobalamin. Sublingual forms bypass gut absorption issues.',
 'Metformin can deplete B12 — test levels regularly if on metformin.',
 'Can be taken without food. Coffee and tea may reduce absorption slightly.'),

('iron', ARRAY['Ferrous Sulfate', 'Ferrous Fumarate', 'Ferrous Gluconate', 'Autrin', 'Fefol', 'Livogen'],
 'Take on empty stomach with Vitamin C (orange juice) for 2x absorption. Avoid tea, coffee, milk, and calcium for 2 hours before and after.',
 '1 hour before meals or 2 hours after',
 'Vitamin C dramatically increases iron absorption. Heme iron (from meat) absorbs better than non-heme.',
 'Can cause constipation, dark stools, and stomach upset. Start with lower dose if sensitive.',
 'AVOID: Tea, coffee, milk, calcium, antacids within 2 hours. TAKE WITH: Orange juice or Vitamin C.'),

('calcium', ARRAY['Calcium Carbonate', 'Calcium Citrate', 'Shelcal', 'CCM', 'Calcimax'],
 'Do NOT take with iron — separate by at least 2 hours. Take with food. Split doses if taking >500mg.',
 'With meals, split doses',
 'Body can only absorb ~500mg at a time — split larger doses. Calcium citrate absorbs better than carbonate on empty stomach.',
 'Excess calcium may increase kidney stone risk. Keep total intake (food + supplement) under 2000mg/day.',
 'Calcium carbonate needs stomach acid — take WITH food. Calcium citrate can be taken without food.'),

('magnesium', ARRAY['Magnesium Glycinate', 'Magnesium Citrate', 'Magnesium Oxide', 'Mag-G'],
 'Take at bedtime — helps sleep quality. Glycinate form is gentlest on stomach.',
 'Bedtime',
 'Glycinate is best for sleep and anxiety. Citrate for constipation. Oxide has poorest absorption but highest elemental magnesium.',
 'High doses can cause loose stools (especially citrate and oxide forms).',
 'Can be taken with or without food. Avoid taking with high-fiber meals.'),

('zinc', ARRAY['Zinc Sulfate', 'Zinc Picolinate', 'Zinc Gluconate', 'Zincovit'],
 'Take with food to avoid nausea. Don''t combine with iron or calcium at same time.',
 'With food',
 'Picolinate form absorbs better than sulfate. Long-term zinc supplementation can deplete copper — consider a zinc/copper combo.',
 'Can cause nausea on empty stomach. Long-term use (>40mg/day) may cause copper deficiency.',
 'Take WITH food. Separate from iron and calcium by 2 hours.'),

('vitamin c', ARRAY['Ascorbic Acid', 'Celin', 'Limcee', 'Ester-C'],
 'Enhances iron absorption. Can be taken anytime but morning is common.',
 'Anytime, often morning',
 'Water-soluble — excess is excreted. Divided doses throughout the day give better absorption than one large dose.',
 'High doses (>2000mg) may cause kidney stones in susceptible individuals and digestive upset.',
 'Can be taken with or without food. Pair WITH iron supplements for better iron absorption.'),

('probiotics', ARRAY['Lactobacillus', 'Saccharomyces', 'VSL#3', 'Vizylac', 'Sporlac', 'Econorm', 'Vibact'],
 'Take on empty stomach or 30 minutes before meals. Some strains work better at different times.',
 '30 minutes before meals',
 'Heat-sensitive — store in cool place. Some strains survive stomach acid better than others.',
 'If on antibiotics, take probiotics 2-3 hours AFTER the antibiotic dose to avoid killing the good bacteria.',
 'Best on empty stomach when stomach acid is lowest. Avoid taking with hot beverages.'),

('folic acid', ARRAY['Folate', 'Folvite', 'Methylfolate', '5-MTHF'],
 'Can be taken anytime. Essential before and during pregnancy.',
 'Anytime, consistent timing',
 'Methylfolate (5-MTHF) is the active form — better for people with MTHFR gene variants.',
 'Essential to start 3 months BEFORE conception and continue through first trimester.',
 'Can be taken with or without food.'),

('biotin', ARRAY['Vitamin B7', 'Vitamin H', 'Biotin Forte'],
 'Take with food. High doses can interfere with some lab tests (thyroid, troponin) — stop 3 days before blood work.',
 'With food',
 'Water-soluble, so excess is excreted. 5000-10000 mcg commonly used for hair/nails.',
 'IMPORTANT: Can falsely affect thyroid function tests and cardiac troponin tests. Inform your lab/doctor if taking biotin.',
 'Take WITH food for best absorption.'),

('coq10', ARRAY['Coenzyme Q10', 'Ubiquinone', 'Ubiquinol', 'CoQ10'],
 'Fat-soluble — take with meals. Ubiquinol form absorbs better than ubiquinone.',
 'With meals containing fat',
 'Ubiquinol is the reduced (active) form — especially important for people over 40 whose conversion decreases.',
 'Statins deplete CoQ10 — supplementation is especially important if you''re on statins.',
 'MUST take with a fat-containing meal for absorption.'),

('ashwagandha', ARRAY['Withania Somnifera', 'KSM-66', 'Sensoril'],
 'Take with food. Evening dose may help sleep.',
 'Morning or evening with food',
 'KSM-66 and Sensoril are standardized extracts with better clinical evidence. Full-spectrum root extract is most studied.',
 'May lower blood sugar and blood pressure. Avoid if you have autoimmune thyroid conditions (may increase thyroid hormones).',
 'Take WITH food to minimize stomach discomfort.'),

('curcumin', ARRAY['Turmeric', 'Curcumin', 'Haldi', 'BCM-95', 'Meriva'],
 'Take with black pepper (piperine) and fat for dramatically better absorption.',
 'With meals',
 'Piperine (from black pepper) increases curcumin absorption by 2000%. Liposomal and phytosome forms (like Meriva) also absorb better.',
 'May interact with blood thinners. High doses can cause stomach upset.',
 'MUST combine with black pepper and fat for any meaningful absorption.');

-- ============================
-- SEED DATA: Common Indian Medications
-- ============================

INSERT INTO medication_tips (medication_generic_name, brand_names, tip_text, timing_recommendation, absorption_notes, warnings, food_interaction) VALUES

('levothyroxine', ARRAY['Thyronorm', 'Eltroxin', 'Thyrox', 'Lethyrox'],
 'MUST take on empty stomach, 30-60 minutes before breakfast. No tea, coffee, milk, calcium, or iron within 4 hours.',
 'First thing in morning, 30-60 min before food',
 'Extremely sensitive to food and other supplements. Even soy milk can reduce absorption.',
 'Do NOT skip doses. Regular thyroid testing (TSH) needed every 6-8 weeks when adjusting dose. Takes 4-6 weeks to see full effect of dose changes.',
 'STRICTLY empty stomach. Wait 30-60 min before eating. Separate from calcium, iron, and antacids by 4 hours.'),

('metformin', ARRAY['Glycomet', 'Glucophage', 'Obimet', 'Glyciphage'],
 'Take with meals to reduce stomach upset. Extended release version is gentler.',
 'With or immediately after meals',
 'Extended release (XR/SR) formulation has fewer GI side effects. Do NOT crush or break XR tablets.',
 'Can deplete Vitamin B12 — test B12 levels yearly. Stop 48 hours before contrast dye procedures. Avoid excess alcohol.',
 'ALWAYS take with food. Taking on empty stomach increases nausea and diarrhea risk.'),

('aspirin', ARRAY['Ecosprin', 'Aspirin', 'Disprin', 'Ecosprin AV', 'Ecosprin Gold'],
 'Take after food to protect stomach lining.',
 'After food, usually morning',
 'Low-dose (75-150mg) for heart protection should be taken consistently at the same time daily.',
 'Increases bleeding risk. Inform dentist/surgeon before procedures. Not recommended during pregnancy (third trimester).',
 'Take AFTER food to reduce stomach irritation. Enteric-coated versions are gentler.'),

('pantoprazole', ARRAY['Pan', 'Pantocid', 'Nexpro', 'Pan-D'],
 'Take 30 minutes before first meal of the day.',
 '30 minutes before breakfast',
 'Works best when taken before eating — the drug needs to be active when stomach acid is being produced during meals.',
 'Long-term use (>1 year) may reduce magnesium, B12, and calcium absorption. Not meant for indefinite use.',
 'Take 30 min BEFORE food. Swallow whole — do not crush or chew.'),

('omeprazole', ARRAY['Omez', 'Omecip', 'Ocid'],
 'Take 30 minutes before first meal of the day. Similar to pantoprazole.',
 '30 minutes before breakfast',
 'Most effective when taken before the first meal. Capsules should be swallowed whole.',
 'Long-term use may affect bone density and magnesium levels. Discuss with doctor if using for more than 8 weeks.',
 'Take 30 min BEFORE food on empty stomach.'),

('atorvastatin', ARRAY['Atorva', 'Lipitor', 'Storvas', 'Atocor', 'Tonact'],
 'Can be taken anytime but many doctors prefer bedtime since cholesterol synthesis peaks at night.',
 'Bedtime preferred, but anytime is fine',
 'Unlike older statins, atorvastatin has a long half-life so timing is less critical. Consistency matters more than time of day.',
 'Report any unexplained muscle pain/weakness immediately. Avoid grapefruit juice (increases drug levels). Regular liver function tests recommended.',
 'Can be taken with or without food.'),

('rosuvastatin', ARRAY['Rosuvas', 'Crestor', 'Rozavel', 'Rosulip'],
 'Can be taken anytime. Most potent statin — lower doses are often effective.',
 'Anytime, be consistent',
 'Long half-life means timing is flexible. Most effective at reducing LDL among statins.',
 'Same muscle pain warnings as other statins. Avoid grapefruit in large quantities.',
 'Can be taken with or without food.'),

('amlodipine', ARRAY['Amlopress', 'Amlokind', 'Stamlo', 'Amlong'],
 'Can be taken anytime, but be consistent. Morning dose is most common.',
 'Morning, consistent timing',
 'Long-acting — works for 24 hours. Takes 1-2 weeks to see full blood pressure effect.',
 'May cause ankle swelling. Rise slowly from sitting/lying to avoid dizziness. Do NOT stop suddenly.',
 'Can be taken with or without food.'),

('telmisartan', ARRAY['Telma', 'Telmikind', 'Telsartan', 'Cresar'],
 'Morning dose preferred. Can cause dizziness initially.',
 'Morning',
 'Peak effect in 4-6 hours. Provides 24-hour blood pressure coverage.',
 'Check potassium levels regularly. Avoid potassium supplements and salt substitutes unless directed. Do NOT use during pregnancy.',
 'Can be taken with or without food.'),

('glimepiride', ARRAY['Amaryl', 'Glimstar', 'Glimy', 'Glimpid'],
 'Take with breakfast. Skipping meals while on this can cause dangerous low blood sugar.',
 'With breakfast',
 'Stimulates insulin release — blood sugar WILL drop. Carry glucose tablets or sugar cubes.',
 'NEVER skip meals while on glimepiride. Symptoms of low blood sugar: sweating, trembling, confusion, hunger.',
 'MUST take with food. Skipping meals can cause hypoglycemia.'),

('paracetamol', ARRAY['Crocin', 'Dolo', 'Dolo 650', 'Calpol', 'Tylenol', 'Metacin'],
 'Can be taken with or without food. Do not exceed 4g per day. Avoid alcohol.',
 'As needed, with or without food',
 'Works within 30-60 minutes. Effect lasts 4-6 hours.',
 'Maximum 4g (4000mg) per day. Liver damage risk with excess use or alcohol. Many combination drugs contain hidden paracetamol — check all medications.',
 'Can be taken with or without food.'),

('ibuprofen', ARRAY['Combiflam', 'Brufen', 'Ibugesic', 'Advil'],
 'Always take after food. Not recommended for long-term use — hard on kidneys and stomach.',
 'After food',
 'Anti-inflammatory effect takes a few days of regular dosing. Topical gel has fewer systemic side effects.',
 'Can cause stomach ulcers, kidney problems, and increased blood pressure with long-term use. Avoid if you have kidney disease.',
 'ALWAYS take after food. Never on an empty stomach.'),

('montelukast', ARRAY['Montair', 'Singulair', 'Montek LC'],
 'Take in the evening for asthma/allergies. Works best when taken consistently.',
 'Evening/bedtime',
 'Takes 1-2 weeks for full anti-inflammatory effect in asthma. Not for acute attacks.',
 'Report any mood changes, depression, or unusual behavior — rare but important side effect.',
 'Can be taken with or without food.'),

('cetirizine', ARRAY['Cetzine', 'Zyrtec', 'Okacet', 'Alerid'],
 'Can cause drowsiness — bedtime dosing helps. Non-drowsy for most people but individual response varies.',
 'Bedtime or morning (depending on drowsiness)',
 'Works within 1 hour. Effect lasts 24 hours. Second-generation antihistamine with less drowsiness than older ones.',
 'Alcohol increases drowsiness. May affect driving ability in some people.',
 'Can be taken with or without food.');
