import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Search,
  Pill,
  AlertTriangle,
  CheckCircle2,
  Info,
  ExternalLink
} from 'lucide-react'
import { Card, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

interface Medicine {
  id: string
  name: string
  genericName: string
  category: string
  uses: string[]
  sideEffects: string[]
  interactions: string[]
  dosage: string
  precautions: string[]
}

const mockMedicines: Medicine[] = [
  {
    id: '1',
    name: 'Atorvastatin',
    genericName: 'Atorvastatin Calcium',
    category: 'Statins',
    uses: ['High cholesterol', 'Cardiovascular disease prevention'],
    sideEffects: ['Muscle pain', 'Liver problems', 'Digestive issues'],
    interactions: ['Grapefruit juice', 'Antibiotics', 'Antifungals'],
    dosage: '10-80 mg once daily',
    precautions: ['Avoid in pregnancy', 'Check liver function regularly'],
  },
  {
    id: '2',
    name: 'Metformin',
    genericName: 'Metformin Hydrochloride',
    category: 'Antidiabetic',
    uses: ['Type 2 diabetes', 'Prediabetes', 'PCOS'],
    sideEffects: ['Nausea', 'Diarrhea', 'Stomach upset'],
    interactions: ['Alcohol', 'Contrast dyes', 'Certain antibiotics'],
    dosage: '500-2000 mg daily',
    precautions: ['Monitor kidney function', 'Stop before contrast imaging'],
  },
  {
    id: '3',
    name: 'Vitamin D3',
    genericName: 'Cholecalciferol',
    category: 'Vitamins',
    uses: ['Vitamin D deficiency', 'Bone health', 'Immune support'],
    sideEffects: ['Nausea', 'Constipation', 'Weakness (rare)'],
    interactions: ['Steroids', 'Weight loss drugs', 'Seizure medications'],
    dosage: '1000-60000 IU weekly (as prescribed)',
    precautions: ['Monitor calcium levels', 'Avoid in hypercalcemia'],
  },
  {
    id: '4',
    name: 'Omega-3',
    genericName: 'EPA/DHA',
    category: 'Supplements',
    uses: ['High triglycerides', 'Heart health', 'Brain function'],
    sideEffects: ['Fishy aftertaste', 'Digestive upset', 'Bleeding risk (high doses)'],
    interactions: ['Blood thinners', 'Antiplatelet drugs'],
    dosage: '1-4 g daily',
    precautions: ['Take with meals', 'Choose quality brands'],
  },
  {
    id: '5',
    name: 'Amlodipine',
    genericName: 'Amlodipine Besylate',
    category: 'Calcium Channel Blockers',
    uses: ['High blood pressure', 'Angina'],
    sideEffects: ['Swelling', 'Dizziness', 'Flushing'],
    interactions: ['Grapefruit juice', 'Simvastatin', 'Clarithromycin'],
    dosage: '2.5-10 mg once daily',
    precautions: ['Avoid abrupt discontinuation', 'Rise slowly from sitting'],
  },
]

export function MedicineDatabase() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedMedicine, setSelectedMedicine] = useState<Medicine | null>(null)

  const filteredMedicines = mockMedicines.filter(m =>
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.genericName.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Medicine Database</h1>
        <p className="text-sm text-gray-500 mt-1">Comprehensive medicine information</p>
      </motion.header>

      {/* Search */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card padding="sm">
          <div className="flex items-center gap-2">
            <Search className="w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search medicines..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 text-sm outline-none bg-transparent"
            />
          </div>
        </Card>
      </motion.div>

      {/* Medicine List or Detail */}
      {selectedMedicine ? (
        <MedicineDetail 
          medicine={selectedMedicine} 
          onBack={() => setSelectedMedicine(null)} 
        />
      ) : (
        <div className="space-y-3">
          {filteredMedicines.map((medicine, index) => (
            <motion.div
              key={medicine.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + index * 0.05 }}
              onClick={() => setSelectedMedicine(medicine)}
              className="cursor-pointer"
            >
              <Card padding="sm">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl gradient-primary flex items-center justify-center">
                    <Pill className="w-6 h-6 text-white" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-900">{medicine.name}</h4>
                    <p className="text-xs text-gray-500">{medicine.genericName}</p>
                    <Badge variant="default" size="sm" className="mt-1">
                      {medicine.category}
                    </Badge>
                  </div>
                  <ExternalLink className="w-5 h-5 text-gray-400" />
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}

function MedicineDetail({ medicine, onBack }: { medicine: Medicine; onBack: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="space-y-4"
    >
      <button onClick={onBack} className="text-primary-600 text-sm font-medium">
        ← Back to list
      </button>

      <Card variant="gradient">
        <div className="flex items-center gap-3">
          <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center">
            <Pill className="w-8 h-8 text-white" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-gray-900">{medicine.name}</h2>
            <p className="text-sm text-gray-500">{medicine.genericName}</p>
            <Badge variant="primary" size="sm" className="mt-1">
              {medicine.category}
            </Badge>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 mb-2">
          <CheckCircle2 className="w-5 h-5 text-success-500" />
          <h3 className="font-semibold text-gray-900">Uses</h3>
        </div>
        <ul className="space-y-1">
          {medicine.uses.map((use, i) => (
            <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-success-400 mt-1.5 flex-shrink-0" />
              {use}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <div className="flex items-center gap-2 mb-2">
          <Info className="w-5 h-5 text-blue-500" />
          <h3 className="font-semibold text-gray-900">Dosage</h3>
        </div>
        <p className="text-sm text-gray-600">{medicine.dosage}</p>
      </Card>

      <Card className="border-amber-200">
        <div className="flex items-center gap-2 mb-2">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          <h3 className="font-semibold text-gray-900">Side Effects</h3>
        </div>
        <ul className="space-y-1">
          {medicine.sideEffects.map((effect, i) => (
            <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
              {effect}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="border-red-200">
        <div className="flex items-center gap-2 mb-2">
          <AlertTriangle className="w-5 h-5 text-red-500" />
          <h3 className="font-semibold text-gray-900">Interactions</h3>
        </div>
        <ul className="space-y-1">
          {medicine.interactions.map((interaction, i) => (
            <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400 mt-1.5 flex-shrink-0" />
              {interaction}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <div className="flex items-center gap-2 mb-2">
          <Info className="w-5 h-5 text-blue-500" />
          <h3 className="font-semibold text-gray-900">Precautions</h3>
        </div>
        <ul className="space-y-1">
          {medicine.precautions.map((precaution, i) => (
            <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5 flex-shrink-0" />
              {precaution}
            </li>
          ))}
        </ul>
      </Card>
    </motion.div>
  )
}
