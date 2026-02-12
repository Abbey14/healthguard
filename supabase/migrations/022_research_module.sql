-- ============================================
-- Migration 022: Research Module
-- Tables for PubMed research caching and
-- supplement interaction knowledge base
-- ============================================

-- -------------------------------------------
-- 1. Table: research_queries
-- Caches PubMed search results + AI synthesis
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS research_queries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  query_normalized TEXT NOT NULL,
  search_type TEXT NOT NULL DEFAULT 'general' CHECK (
    search_type IN ('general', 'supplement', 'condition', 'interaction', 'lifestyle', 'lab_test')
  ),
  pubmed_results JSONB DEFAULT '[]'::jsonb,
  ai_synthesis JSONB DEFAULT NULL,
  papers_found INTEGER DEFAULT 0,
  papers_analyzed INTEGER DEFAULT 0,
  model_used TEXT DEFAULT NULL,
  cost_usd NUMERIC(8,6) DEFAULT 0,
  personalized BOOLEAN DEFAULT false,
  patient_context_hash TEXT DEFAULT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  search_vector tsvector GENERATED ALWAYS AS (to_tsvector('english', query)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_research_queries_user
  ON research_queries(user_id);

CREATE INDEX IF NOT EXISTS idx_research_queries_normalized
  ON research_queries(query_normalized);

CREATE INDEX IF NOT EXISTS idx_research_queries_user_recent
  ON research_queries(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_research_queries_expires
  ON research_queries(expires_at);

CREATE INDEX IF NOT EXISTS idx_research_queries_search
  ON research_queries USING GIN(search_vector);

-- RLS
ALTER TABLE research_queries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own research queries"
  ON research_queries FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own research queries"
  ON research_queries FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own research queries"
  ON research_queries FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own research queries"
  ON research_queries FOR DELETE
  USING (auth.uid() = user_id);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_research_queries_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_research_queries_updated_at
  BEFORE UPDATE ON research_queries
  FOR EACH ROW EXECUTE FUNCTION update_research_queries_updated_at();


-- -------------------------------------------
-- 2. Table: supplement_interactions
-- Curated knowledge base of supplement
-- synergies, conflicts, timing, absorption
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS supplement_interactions (
  id SERIAL PRIMARY KEY,
  item_a TEXT NOT NULL,
  item_b TEXT NOT NULL,
  interaction_type TEXT NOT NULL CHECK (
    interaction_type IN ('synergy', 'conflict', 'timing', 'absorption', 'caution')
  ),
  severity TEXT NOT NULL DEFAULT 'info' CHECK (
    severity IN ('critical', 'warning', 'info', 'positive')
  ),
  description TEXT NOT NULL,
  mechanism TEXT DEFAULT NULL,
  recommendation TEXT DEFAULT NULL,
  evidence_level TEXT DEFAULT 'moderate' CHECK (
    evidence_level IN ('strong', 'moderate', 'emerging', 'traditional')
  ),
  source_references TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for looking up interactions involving a specific item
CREATE INDEX IF NOT EXISTS idx_supplement_interactions_a
  ON supplement_interactions(lower(item_a));

CREATE INDEX IF NOT EXISTS idx_supplement_interactions_b
  ON supplement_interactions(lower(item_b));

-- No RLS needed — shared knowledge base, read by all

-- -------------------------------------------
-- 3. Seed data: ~50 supplement interactions
-- -------------------------------------------
INSERT INTO supplement_interactions (item_a, item_b, interaction_type, severity, description, mechanism, recommendation, evidence_level) VALUES

-- === SYNERGIES ===
('Vitamin D', 'Calcium', 'synergy', 'positive', 'Vitamin D enhances calcium absorption in the intestine by up to 30-40%.', 'Vitamin D promotes synthesis of calcium-binding proteins in intestinal cells.', 'Take Vitamin D and Calcium together for maximum bone health benefit.', 'strong'),

('Vitamin D', 'Magnesium', 'synergy', 'positive', 'Magnesium is required for Vitamin D activation. Low magnesium can make Vitamin D supplementation ineffective.', 'Magnesium is a cofactor for enzymes that convert Vitamin D to its active form (1,25-dihydroxyvitamin D).', 'Ensure adequate magnesium intake (400mg/day) when supplementing Vitamin D.', 'strong'),

('Vitamin C', 'Iron', 'synergy', 'positive', 'Vitamin C significantly enhances non-heme iron absorption by converting ferric iron to the more absorbable ferrous form.', 'Ascorbic acid reduces Fe3+ to Fe2+ and forms a soluble chelate, preventing formation of insoluble iron compounds.', 'Take Vitamin C (250-500mg) alongside iron supplements. Squeeze lemon on iron-rich foods.', 'strong'),

('Vitamin B12', 'Folate', 'synergy', 'positive', 'B12 and folate work together in methylation cycle and red blood cell formation. Deficiency in either mimics the other.', 'Both are essential for the methionine synthase reaction. B12 regenerates active folate (THF) from methyl-THF.', 'Supplement both together, especially for vegetarians. Check both when investigating anemia.', 'strong'),

('Omega-3', 'Vitamin D', 'synergy', 'positive', 'Omega-3 fatty acids may enhance Vitamin D absorption as it is fat-soluble. Both work synergistically to reduce inflammation.', 'Fat-soluble vitamins are better absorbed with dietary fats. Both modulate NF-kB inflammatory pathway.', 'Take Vitamin D with omega-3 fish oil capsule for better absorption and combined anti-inflammatory effect.', 'moderate'),

('Curcumin', 'Piperine', 'synergy', 'positive', 'Piperine (black pepper extract) increases curcumin bioavailability by up to 2000%.', 'Piperine inhibits hepatic and intestinal glucuronidation of curcumin, dramatically increasing absorption.', 'Always choose curcumin supplements that include piperine/BioPerine. Or take with black pepper.', 'strong'),

('Vitamin K2', 'Vitamin D', 'synergy', 'positive', 'K2 directs calcium mobilized by Vitamin D into bones instead of arteries. Prevents vascular calcification.', 'Vitamin D increases calcium absorption, K2 activates osteocalcin (bone) and MGP (arterial protection).', 'Take K2 (MK-7, 100mcg) with Vitamin D, especially at doses >2000 IU/day.', 'moderate'),

('Zinc', 'Vitamin B6', 'synergy', 'positive', 'Vitamin B6 enhances zinc absorption and both support immune function and neurotransmitter synthesis.', 'Pyridoxine facilitates zinc transport across intestinal membranes. Both are cofactors for immune enzymes.', 'Can be taken together. Found combined in many B-complex + mineral supplements.', 'moderate'),

('Probiotics', 'Prebiotics', 'synergy', 'positive', 'Prebiotics serve as food for probiotic bacteria, enhancing their colonization and effectiveness.', 'Prebiotic fibers (FOS, inulin) selectively feed beneficial bacteria like Lactobacillus and Bifidobacterium.', 'Use synbiotic supplements (combined pre+probiotic) or eat prebiotic foods with probiotic supplements.', 'strong'),

('CoQ10', 'Statins', 'synergy', 'positive', 'Statins deplete CoQ10. Supplementing CoQ10 may reduce statin-related muscle pain and fatigue.', 'Statins block the mevalonate pathway which produces both cholesterol and CoQ10.', 'Patients on statins should consider CoQ10 supplementation (100-200mg/day).', 'moderate'),

('Magnesium', 'Vitamin B6', 'synergy', 'positive', 'Vitamin B6 enhances magnesium cellular uptake and retention. Combined supplementation is more effective.', 'Pyridoxine increases magnesium transport into cells and reduces renal excretion.', 'Take magnesium with B6 for better intracellular magnesium levels. Especially helpful for muscle cramps.', 'moderate'),

('Ashwagandha', 'Magnesium', 'synergy', 'positive', 'Both support stress reduction and sleep quality through complementary mechanisms.', 'Ashwagandha modulates cortisol; magnesium supports GABA receptors. Combined effect on HPA axis.', 'Take together in the evening for combined stress relief and sleep support.', 'emerging'),

-- === CONFLICTS ===
('Iron', 'Calcium', 'conflict', 'warning', 'Calcium significantly reduces iron absorption when taken together. Can reduce iron absorption by 50-60%.', 'Calcium competes with iron for the DMT-1 transporter in intestinal cells.', 'Separate iron and calcium supplements by at least 2 hours. Take iron in morning, calcium at night.', 'strong'),

('Iron', 'Zinc', 'conflict', 'warning', 'High-dose zinc and iron compete for absorption. Taking together reduces absorption of both minerals.', 'Both use the DMT-1 transporter for intestinal absorption. High doses saturate the transporter.', 'Take iron in the morning on empty stomach. Take zinc with dinner. Separate by 2+ hours.', 'strong'),

('Calcium', 'Thyroid medication', 'conflict', 'critical', 'Calcium severely impairs absorption of levothyroxine (thyroid medication). Can make thyroid treatment ineffective.', 'Calcium forms insoluble complexes with levothyroxine in the GI tract, preventing absorption.', 'Take thyroid medication on empty stomach, 4 hours BEFORE calcium. Morning thyroid, evening calcium.', 'strong'),

('Iron', 'Thyroid medication', 'conflict', 'critical', 'Iron supplements significantly reduce levothyroxine absorption, potentially causing hypothyroidism despite treatment.', 'Iron chelates levothyroxine in the GI tract forming insoluble complexes.', 'Separate iron and thyroid medication by at least 4 hours. Thyroid first thing in morning.', 'strong'),

('Calcium', 'Zinc', 'conflict', 'warning', 'High-dose calcium can reduce zinc absorption by competing for shared absorption pathways.', 'Both divalent cations compete for intestinal absorption transporters.', 'Separate calcium and zinc supplements by 2 hours if taking therapeutic doses.', 'moderate'),

('Zinc', 'Copper', 'conflict', 'warning', 'Long-term high-dose zinc supplementation can cause copper deficiency by inducing metallothionein.', 'Zinc stimulates intestinal metallothionein which has higher affinity for copper, trapping it and preventing absorption.', 'If taking zinc >25mg/day for >2 months, add copper 1-2mg/day. Or choose zinc supplements with copper.', 'strong'),

('Vitamin E', 'Blood thinners', 'conflict', 'critical', 'Vitamin E has blood-thinning properties. Combined with anticoagulants (warfarin, aspirin), increases bleeding risk.', 'Vitamin E inhibits platelet aggregation and may enhance anticoagulant effects of warfarin.', 'Avoid high-dose Vitamin E (>400 IU) with blood thinners. Discuss with doctor before combining.', 'strong'),

('St. Johns Wort', 'Antidepressants', 'conflict', 'critical', 'Combining with SSRIs or SNRIs can cause serotonin syndrome — a potentially life-threatening condition.', 'St. Johns Wort inhibits serotonin reuptake. Combined with SSRIs, causes dangerous serotonin excess.', 'NEVER combine St. Johns Wort with prescription antidepressants. Discuss with doctor before starting.', 'strong'),

('Grapefruit', 'Statins', 'conflict', 'warning', 'Grapefruit inhibits CYP3A4 enzyme, causing statin levels to rise dangerously. Increases side effect risk.', 'Furanocoumarins in grapefruit irreversibly inhibit intestinal CYP3A4, reducing first-pass metabolism of statins.', 'Avoid grapefruit and grapefruit juice when taking atorvastatin or simvastatin. Rosuvastatin is less affected.', 'strong'),

('Magnesium', 'Antibiotics', 'conflict', 'warning', 'Magnesium can bind to fluoroquinolone and tetracycline antibiotics, reducing their effectiveness.', 'Divalent cations form chelation complexes with these antibiotics, preventing GI absorption.', 'Take antibiotics 2 hours before or 6 hours after magnesium supplements.', 'strong'),

('Green Tea Extract', 'Iron', 'conflict', 'warning', 'Polyphenols in green tea strongly inhibit non-heme iron absorption. Can worsen iron deficiency.', 'Tannins and catechins chelate non-heme iron forming insoluble complexes in the GI tract.', 'Take green tea extract at least 1 hour away from iron supplements or iron-rich meals.', 'moderate'),

('Fish Oil', 'Blood thinners', 'conflict', 'warning', 'High-dose omega-3 fish oil has mild antiplatelet effects. May increase bleeding risk with anticoagulants.', 'EPA and DHA reduce thromboxane A2 production and platelet aggregation.', 'Keep fish oil dose below 3g/day with blood thinners. Monitor INR more frequently.', 'moderate'),

-- === TIMING ===
('Iron', 'Meals', 'timing', 'info', 'Iron is best absorbed on an empty stomach. Food can reduce absorption by 40-60%, especially dairy and grains.', 'Phytates, polyphenols, calcium, and casein in food bind iron and reduce bioavailability.', 'Take iron 1 hour before or 2 hours after meals. If stomach upset occurs, take with small Vitamin C-rich snack.', 'strong'),

('Probiotics', 'Antibiotics', 'timing', 'warning', 'Antibiotics kill probiotic bacteria. Taking simultaneously makes probiotics ineffective.', 'Antibiotics are designed to kill bacteria — they cannot distinguish between harmful and probiotic organisms.', 'Take probiotics at least 2 hours away from antibiotics. Continue probiotics for 2 weeks after antibiotic course.', 'strong'),

('Magnesium', 'Sleep', 'timing', 'info', 'Magnesium glycinate or threonate taken before bed supports sleep quality and muscle relaxation.', 'Magnesium activates GABA receptors, promotes melatonin production, and relaxes smooth muscle.', 'Take magnesium glycinate 30-60 minutes before bed for sleep support. Avoid magnesium oxide (laxative effect).', 'moderate'),

('B Vitamins', 'Morning', 'timing', 'info', 'B vitamins are energizing and may interfere with sleep if taken in the evening.', 'B vitamins are cofactors in energy metabolism (Krebs cycle, electron transport chain). Can increase alertness.', 'Take B-complex or individual B vitamins in the morning with breakfast. Avoid taking after 3 PM.', 'moderate'),

('Fat-soluble vitamins', 'Meals with fat', 'timing', 'info', 'Vitamins A, D, E, and K require dietary fat for proper absorption. Taking on empty stomach wastes them.', 'Fat-soluble vitamins are absorbed via micelle formation which requires bile acids stimulated by dietary fat.', 'Always take Vitamins A, D, E, K with a meal containing fat (nuts, ghee, oil). Even a small amount helps.', 'strong'),

('Melatonin', 'Night', 'timing', 'info', 'Melatonin should be taken 30-60 minutes before intended sleep time. Taking too early or too late reduces effectiveness.', 'Exogenous melatonin works by advancing or reinforcing the circadian sleep signal.', 'Take 0.5-3mg melatonin 30-60 minutes before bed. Start with lowest dose. Avoid bright screens after taking.', 'moderate'),

-- === ABSORPTION ===
('Calcium', 'Dosing', 'absorption', 'info', 'The body can only absorb ~500mg of calcium at once. Higher doses are wasted and may cause constipation.', 'Intestinal calcium absorption is saturable. Active (transcellular) transport handles ~500mg; passive transport is less efficient.', 'Split calcium into 2-3 doses of 500mg throughout the day. Take calcium citrate if you have low stomach acid.', 'strong'),

('Iron', 'Form matters', 'absorption', 'info', 'Iron bisglycinate (chelated) is 2-4x better absorbed than ferrous sulfate with fewer GI side effects.', 'Amino acid chelation protects iron from binding to phytates/tannins and reduces free iron in GI tract.', 'Choose iron bisglycinate over ferrous sulfate. If ferrous sulfate causes stomach issues, switch to bisglycinate.', 'moderate'),

('Curcumin', 'Bioavailability', 'absorption', 'info', 'Standard curcumin has very poor bioavailability (<1%). Special formulations improve absorption 20-100x.', 'Curcumin is rapidly metabolized and has poor aqueous solubility. Liposomal/nanoparticle forms bypass this.', 'Use curcumin with piperine, or phytosome (Meriva), or nano-curcumin formulations for actual therapeutic effect.', 'strong'),

('Magnesium', 'Form matters', 'absorption', 'info', 'Magnesium oxide has only 4% bioavailability. Glycinate, citrate, and threonate are far better absorbed.', 'Magnesium oxide is poorly soluble. Organic salts (glycinate, citrate) dissolve better and use amino acid transporters.', 'Use Mg glycinate (for sleep/anxiety), Mg citrate (general), or Mg threonate (brain). Avoid oxide except as laxative.', 'moderate'),

('CoQ10', 'Form matters', 'absorption', 'info', 'Ubiquinol form of CoQ10 is 3-8x better absorbed than ubiquinone, especially in people over 40.', 'After 40, the body converts ubiquinone to ubiquinol less efficiently. Ubiquinol is the active antioxidant form.', 'Choose ubiquinol form over ubiquinone, especially if over 40. Take with fat-containing meal.', 'moderate'),

('Zinc', 'Form matters', 'absorption', 'info', 'Zinc picolinate and zinc bisglycinate are better absorbed than zinc oxide or zinc sulfate.', 'Organic zinc forms use amino acid and organic acid transporters, bypassing competition with other minerals.', 'Choose zinc picolinate, bisglycinate, or citrate. Take with food to reduce nausea.', 'moderate'),

-- === CAUTION ===
('Vitamin A', 'Pregnancy', 'caution', 'critical', 'High-dose Vitamin A (retinol) is teratogenic. Can cause serious birth defects in first trimester.', 'Excess retinoic acid disrupts Hox gene signaling during embryonic development.', 'Pregnant women should NOT exceed 3000 IU/day of preformed Vitamin A (retinol). Beta-carotene is safe.', 'strong'),

('Vitamin D', 'High doses', 'caution', 'warning', 'Vitamin D toxicity from supplementation can cause dangerous hypercalcemia. Usually at chronic >10,000 IU/day.', 'Excess Vitamin D increases intestinal calcium absorption and bone resorption, raising serum calcium.', 'Do not exceed 4000 IU/day without blood monitoring. Check 25-OH-D levels every 3 months at high doses.', 'strong'),

('Iron', 'Overload risk', 'caution', 'warning', 'Iron supplementation without confirmed deficiency can cause iron overload, oxidative damage, and organ toxicity.', 'Excess iron generates hydroxyl radicals via Fenton reaction, causing oxidative damage to liver and heart.', 'Only supplement iron if deficiency confirmed by blood test (ferritin, serum iron, TIBC). Recheck every 3 months.', 'strong'),

('Biotin', 'Lab tests', 'caution', 'warning', 'High-dose biotin (>5mg/day) interferes with many blood tests including thyroid, troponin, and hormone panels.', 'Biotin competes with biotinylated antibodies used in streptavidin-biotin immunoassays, causing false results.', 'Stop biotin supplementation at least 48-72 hours before blood tests. Inform your lab about biotin use.', 'strong'),

('Melatonin', 'Autoimmune conditions', 'caution', 'warning', 'Melatonin stimulates the immune system. May worsen autoimmune conditions like lupus, RA, or MS.', 'Melatonin enhances T-helper cell activity and pro-inflammatory cytokine production.', 'Use melatonin cautiously with autoimmune conditions. Start at lowest dose and monitor symptoms.', 'emerging'),

('Ashwagandha', 'Thyroid conditions', 'caution', 'warning', 'Ashwagandha may increase thyroid hormone levels. Can cause hyperthyroidism in those with thyroid conditions.', 'Ashwagandha stimulates thyroid peroxidase and may increase T4 to T3 conversion.', 'Monitor thyroid levels if using ashwagandha with thyroid conditions. May need medication dose adjustment.', 'moderate'),

('Berberine', 'Metformin', 'caution', 'warning', 'Both berberine and metformin lower blood sugar. Combined use may cause hypoglycemia.', 'Both activate AMPK pathway. Berberine also inhibits mitochondrial complex I similar to metformin.', 'Do not combine berberine and metformin without medical supervision. Monitor blood sugar closely if combining.', 'moderate'),

('Milk Thistle', 'Medications', 'caution', 'info', 'Silymarin in milk thistle inhibits CYP enzymes and may alter metabolism of many medications.', 'Silymarin inhibits CYP3A4, CYP2C9, and P-glycoprotein, affecting drug metabolism and efflux.', 'Inform your doctor about milk thistle use if on any medications. May need dose adjustments.', 'moderate'),

('Vitamin K', 'Warfarin', 'caution', 'critical', 'Vitamin K directly counteracts warfarin anticoagulant effect. Can cause dangerous clotting.', 'Warfarin works by blocking Vitamin K recycling. Supplemental K overcomes this block, negating anticoagulation.', 'NEVER take Vitamin K supplements with warfarin without medical guidance. Keep dietary K intake consistent.', 'strong'),

('Potassium', 'ACE inhibitors', 'caution', 'warning', 'ACE inhibitors increase potassium retention. Adding potassium supplements can cause hyperkalemia.', 'ACE inhibitors reduce aldosterone secretion, decreasing renal potassium excretion.', 'Avoid potassium supplements with ACE inhibitors unless prescribed. Monitor serum potassium regularly.', 'strong'),

('Chromium', 'Diabetes medications', 'caution', 'info', 'Chromium picolinate may enhance insulin sensitivity. Combined with diabetes meds, could lower blood sugar too much.', 'Chromium potentiates insulin action by enhancing insulin receptor signaling.', 'Monitor blood sugar more frequently when starting chromium with diabetes medications. May need dose adjustment.', 'emerging'),

('Fiber supplements', 'Medications', 'timing', 'warning', 'Fiber supplements can bind to medications and reduce their absorption significantly.', 'Soluble fibers form a gel-like matrix that can trap medications and slow GI transit.', 'Take fiber supplements 2 hours away from any medications. This applies to psyllium, guar gum, etc.', 'moderate'),

('NAC', 'Nitroglycerin', 'conflict', 'critical', 'NAC combined with nitroglycerin can cause severe, life-threatening hypotension and headache.', 'NAC enhances the vasodilatory effects of nitroglycerin by increasing nitric oxide production.', 'Do NOT take NAC if using nitroglycerin or any nitrate medication. Seek medical advice.', 'strong'),

('Ginkgo Biloba', 'Blood thinners', 'conflict', 'warning', 'Ginkgo has antiplatelet properties. Combined with anticoagulants, significantly increases bleeding risk.', 'Ginkgolides inhibit platelet-activating factor (PAF) and reduce platelet aggregation.', 'Avoid ginkgo biloba with warfarin, aspirin, or other blood thinners. Stop 2 weeks before surgery.', 'moderate')

ON CONFLICT DO NOTHING;
