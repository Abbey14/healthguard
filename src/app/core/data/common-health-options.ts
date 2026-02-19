// ============================================================
// Common Health Options — Prefilled dropdowns for profile forms
// Provides searchable lists for surgeries, conditions, allergies
// ============================================================

// ============================
// COMMON SURGERIES
// Organized by body system, includes Indian-common procedures
// ============================
export const COMMON_SURGERIES: string[] = [
  // General / Abdominal
  'Appendectomy',
  'Cholecystectomy (Gallbladder Removal)',
  'Hernia Repair',
  'Laparoscopic Surgery',
  'Bariatric Surgery / Gastric Bypass',
  'Gastric Sleeve',
  'Haemorrhoidectomy (Piles Surgery)',
  'Fistula Surgery',
  'Fissure Surgery',
  'Pilonidal Cyst Removal',

  // Orthopaedic
  'Knee Replacement',
  'Hip Replacement',
  'ACL Reconstruction',
  'Spinal Fusion',
  'Disc Surgery / Discectomy',
  'Fracture Fixation / ORIF',
  'Arthroscopy',
  'Carpal Tunnel Release',
  'Rotator Cuff Repair',
  'Bunion Surgery',

  // Cardiac
  'Coronary Bypass (CABG)',
  'Angioplasty / Stenting',
  'Heart Valve Replacement',
  'Pacemaker Implantation',
  'ICD Implantation',

  // Eye / ENT
  'Cataract Surgery',
  'LASIK / Refractive Surgery',
  'Tonsillectomy',
  'Adenoidectomy',
  'Septoplasty / Deviated Septum',
  'Sinus Surgery / FESS',
  'Ear Tube Surgery (Myringotomy)',
  'Mastoidectomy',
  'Cochlear Implant',

  // Gynaecology / Obstetrics
  'Caesarean Section (C-Section)',
  'Hysterectomy',
  'Ovarian Cyst Removal',
  'Tubectomy / Tubal Ligation',
  'D&C (Dilation and Curettage)',
  'Myomectomy (Fibroid Removal)',
  'Laparoscopic Sterilization',
  'IVF / Assisted Reproduction',

  // Urology
  'Kidney Stone Removal / Lithotripsy',
  'Prostate Surgery / TURP',
  'Circumcision',
  'Vasectomy',
  'Nephrectomy',
  'Cystoscopy',

  // Dental
  'Wisdom Tooth Extraction',
  'Dental Implant',
  'Root Canal Treatment',
  'Jaw Surgery (Orthognathic)',

  // Skin / Plastic
  'Mole / Lesion Removal',
  'Skin Graft',
  'Burn Surgery',
  'Lipoma Removal',
  'Rhinoplasty',
  'Breast Augmentation / Reduction',

  // Cancer
  'Mastectomy',
  'Lumpectomy',
  'Thyroidectomy',
  'Lymph Node Biopsy / Dissection',
  'Colectomy',
  'Prostatectomy',
  'Lung Lobectomy',

  // Neuro
  'Brain Surgery / Craniotomy',
  'VP Shunt Placement',
  'Epilepsy Surgery',

  // Transplant
  'Kidney Transplant',
  'Liver Transplant',
  'Bone Marrow Transplant',
  'Cornea Transplant',

  // Other
  'Varicose Vein Surgery',
  'Thyroid Surgery',
  'Lymph Node Removal',
  'Tracheostomy',
  'Biopsy (specify type)',
  'Port / PICC Line Placement',
];

// ============================
// COMMON CONDITIONS
// Extended from MASTER_CONDITIONS with Indian-prevalent conditions
// ============================
export const COMMON_CONDITIONS: string[] = [
  // Metabolic
  'Type 1 Diabetes',
  'Type 2 Diabetes',
  'Pre-Diabetes / Insulin Resistance',
  'Gestational Diabetes',
  'Metabolic Syndrome',
  'Obesity',

  // Cardiovascular
  'Hypertension (High BP)',
  'Hypotension (Low BP)',
  'Heart Disease / CAD',
  'Heart Failure',
  'Arrhythmia / AFib',
  'Peripheral Artery Disease',
  'Deep Vein Thrombosis',
  'Pulmonary Embolism',
  'Varicose Veins',
  'Rheumatic Heart Disease',

  // Thyroid
  'Hypothyroidism',
  'Hyperthyroidism',
  'Hashimoto\'s Thyroiditis',
  'Graves\' Disease',
  'Thyroid Nodules',
  'Goiter',

  // Respiratory
  'Asthma',
  'COPD',
  'Tuberculosis (TB)',
  'Sleep Apnea',
  'Bronchiectasis',
  'Pulmonary Fibrosis',
  'Allergic Rhinitis / Hay Fever',
  'Sinusitis (Chronic)',

  // Gastrointestinal
  'GERD / Acid Reflux',
  'Peptic Ulcer',
  'IBS (Irritable Bowel Syndrome)',
  'IBD (Crohn\'s / Ulcerative Colitis)',
  'Fatty Liver (NAFLD)',
  'Liver Cirrhosis',
  'Hepatitis B',
  'Hepatitis C',
  'Gallstones',
  'Pancreatitis',
  'Celiac Disease',
  'Chronic Constipation',
  'Haemorrhoids (Piles)',
  'Fistula',

  // Kidney
  'Chronic Kidney Disease (CKD)',
  'Kidney Stones',
  'Nephrotic Syndrome',
  'Polycystic Kidney Disease',
  'Urinary Tract Infections (Recurrent)',

  // Musculoskeletal
  'Osteoarthritis',
  'Rheumatoid Arthritis',
  'Osteoporosis',
  'Gout / High Uric Acid',
  'Ankylosing Spondylitis',
  'Spondylosis (Cervical / Lumbar)',
  'Sciatica',
  'Fibromyalgia',
  'Frozen Shoulder',
  'Carpal Tunnel Syndrome',
  'Slipped Disc',

  // Neurological
  'Migraine',
  'Epilepsy',
  'Parkinson\'s Disease',
  'Multiple Sclerosis',
  'Alzheimer\'s / Dementia',
  'Peripheral Neuropathy',
  'Bell\'s Palsy',
  'Trigeminal Neuralgia',

  // Mental Health
  'Depression',
  'Anxiety Disorder',
  'Panic Disorder',
  'OCD',
  'PTSD',
  'Bipolar Disorder',
  'ADHD',
  'Insomnia / Sleep Disorders',
  'Eating Disorders',

  // Blood
  'Anemia (Iron Deficiency)',
  'Anemia (B12 / Folate Deficiency)',
  'Thalassemia',
  'Sickle Cell Disease',
  'Polycythemia',
  'Thrombocytopenia',

  // Nutritional Deficiencies
  'Vitamin D Deficiency',
  'Vitamin B12 Deficiency',
  'Iron Deficiency',
  'Calcium Deficiency',
  'Folate Deficiency',

  // Hormonal / Reproductive
  'PCOD / PCOS',
  'Endometriosis',
  'Uterine Fibroids',
  'Infertility',
  'Menopause-related Issues',
  'Erectile Dysfunction',
  'Testosterone Deficiency',
  'Cushing\'s Syndrome',
  'Addison\'s Disease',

  // Cholesterol
  'High Cholesterol (Dyslipidemia)',
  'High Triglycerides',
  'Low HDL',
  'Familial Hypercholesterolemia',

  // Autoimmune
  'Lupus (SLE)',
  'Psoriasis',
  'Vitiligo',
  'Alopecia Areata',
  'Sjögren\'s Syndrome',
  'Sarcoidosis',

  // Skin
  'Eczema / Atopic Dermatitis',
  'Acne (Chronic / Severe)',
  'Fungal Infections (Recurrent)',
  'Urticaria (Chronic Hives)',

  // Cancer
  'Breast Cancer',
  'Lung Cancer',
  'Colorectal Cancer',
  'Prostate Cancer',
  'Thyroid Cancer',
  'Leukemia',
  'Lymphoma',
  'Other Cancer',

  // Infections (Chronic / History)
  'HIV / AIDS',
  'Malaria (Recurrent)',
  'Dengue (History)',
  'Typhoid (History)',
  'Chikungunya (History)',
  'COVID-19 Long Hauler',

  // Eye
  'Glaucoma',
  'Diabetic Retinopathy',
  'Macular Degeneration',
  'Dry Eye Syndrome',

  // Dental
  'Periodontal Disease',
  'TMJ Disorder',
];

// ============================
// COMMON ALLERGENS
// Organized by category
// ============================
export const COMMON_ALLERGENS = {
  drug: [
    'Penicillin',
    'Amoxicillin',
    'Cephalosporins',
    'Sulfa Drugs (Sulfonamides)',
    'Aspirin',
    'Ibuprofen / NSAIDs',
    'Ciprofloxacin',
    'Metronidazole',
    'Tetracycline',
    'Erythromycin',
    'Codeine / Morphine / Opioids',
    'Local Anesthetics (Lidocaine)',
    'General Anesthesia',
    'Contrast Dye (Iodine)',
    'Insulin',
    'Metformin',
    'ACE Inhibitors',
    'Beta Blockers',
    'Statins',
    'Latex',
    'Adhesive Tape',
    'Chlorhexidine',
  ],
  food: [
    'Peanuts',
    'Tree Nuts (Almonds, Cashews, Walnuts)',
    'Milk / Dairy',
    'Eggs',
    'Wheat / Gluten',
    'Soy',
    'Fish',
    'Shellfish (Shrimp, Crab, Lobster)',
    'Sesame',
    'Mustard',
    'Corn',
    'Coconut',
    'Banana',
    'Kiwi',
    'Mango',
    'Strawberry',
    'Chickpeas (Chana)',
    'Brinjal (Eggplant)',
    'Citrus Fruits',
    'Chocolate',
    'Food Preservatives (Sulfites)',
    'MSG (Monosodium Glutamate)',
    'Artificial Food Colors',
  ],
  environmental: [
    'Dust Mites',
    'Pollen (Grass)',
    'Pollen (Tree)',
    'Pollen (Ragweed)',
    'Mold / Mildew',
    'Pet Dander (Cat)',
    'Pet Dander (Dog)',
    'Cockroach',
    'Bee / Wasp Stings',
    'Mosquito Bites',
    'Smoke',
    'Perfume / Fragrances',
    'Nickel',
    'Rubber / Latex',
    'Wool',
    'Cold Air',
    'Sunlight (Photosensitivity)',
    'Chlorine',
    'Formaldehyde',
    'Paint / VOCs',
  ],
};

// Flat list of all allergens for search
export const ALL_ALLERGENS: string[] = [
  ...COMMON_ALLERGENS.drug,
  ...COMMON_ALLERGENS.food,
  ...COMMON_ALLERGENS.environmental,
];

/**
 * Get allergen type suggestion based on allergen name
 */
export function suggestAllergenType(allergen: string): 'drug' | 'food' | 'environmental' | '' {
  const lower = allergen.toLowerCase();
  if (COMMON_ALLERGENS.drug.some(d => d.toLowerCase() === lower)) return 'drug';
  if (COMMON_ALLERGENS.food.some(f => f.toLowerCase() === lower)) return 'food';
  if (COMMON_ALLERGENS.environmental.some(e => e.toLowerCase() === lower)) return 'environmental';
  return '';
}
