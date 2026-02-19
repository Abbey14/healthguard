import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Activity,
  Search,
  Filter,
  ChevronDown,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Calendar
} from 'lucide-react'
import { Card, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

interface Biomarker {
  id: string
  name: string
  value: number
  unit: string
  referenceRange: { min: number; max: number }
  category: string
  lastTest: string
  status: 'low' | 'normal' | 'high' | 'critical'
  trend?: 'up' | 'down' | 'stable'
}

const mockBiomarkers: Biomarker[] = [
  { id: '1', name: 'Hemoglobin', value: 14.2, unit: 'g/dL', referenceRange: { min: 12, max: 16 }, category: 'CBC', lastTest: '2026-02-18', status: 'normal', trend: 'stable' },
  { id: '2', name: 'Hematocrit', value: 42, unit: '%', referenceRange: { min: 36, max: 48 }, category: 'CBC', lastTest: '2026-02-18', status: 'normal', trend: 'stable' },
  { id: '3', name: 'WBC Count', value: 7.5, unit: 'K/uL', referenceRange: { min: 4, max: 11 }, category: 'CBC', lastTest: '2026-02-18', status: 'normal', trend: 'down' },
  { id: '4', name: 'Platelet Count', value: 245, unit: 'K/uL', referenceRange: { min: 150, max: 400 }, category: 'CBC', lastTest: '2026-02-18', status: 'normal', trend: 'stable' },
  { id: '5', name: 'Total Cholesterol', value: 210, unit: 'mg/dL', referenceRange: { min: 0, max: 200 }, category: 'Lipid', lastTest: '2026-02-18', status: 'high', trend: 'down' },
  { id: '6', name: 'LDL Cholesterol', value: 128, unit: 'mg/dL', referenceRange: { min: 0, max: 100 }, category: 'Lipid', lastTest: '2026-02-18', status: 'high', trend: 'down' },
  { id: '7', name: 'HDL Cholesterol', value: 52, unit: 'mg/dL', referenceRange: { min: 40, max: 999 }, category: 'Lipid', lastTest: '2026-02-18', status: 'normal', trend: 'up' },
  { id: '8', name: 'Triglycerides', value: 165, unit: 'mg/dL', referenceRange: { min: 0, max: 150 }, category: 'Lipid', lastTest: '2026-02-18', status: 'high', trend: 'down' },
  { id: '9', name: 'Fasting Glucose', value: 102, unit: 'mg/dL', referenceRange: { min: 70, max: 100 }, category: 'Metabolic', lastTest: '2026-02-18', status: 'high', trend: 'down' },
  { id: '10', name: 'HbA1c', value: 6.2, unit: '%', referenceRange: { min: 0, max: 5.6 }, category: 'Metabolic', lastTest: '2026-01-20', status: 'high', trend: 'down' },
  { id: '11', name: 'ALT', value: 28, unit: 'U/L', referenceRange: { min: 0, max: 40 }, category: 'Liver', lastTest: '2026-02-18', status: 'normal', trend: 'down' },
  { id: '12', name: 'AST', value: 25, unit: 'U/L', referenceRange: { min: 0, max: 40 }, category: 'Liver', lastTest: '2026-02-18', status: 'normal', trend: 'down' },
  { id: '13', name: 'Creatinine', value: 1.0, unit: 'mg/dL', referenceRange: { min: 0.6, max: 1.2 }, category: 'Kidney', lastTest: '2026-02-18', status: 'normal', trend: 'stable' },
  { id: '14', name: 'eGFR', value: 95, unit: 'mL/min', referenceRange: { min: 90, max: 999 }, category: 'Kidney', lastTest: '2026-02-18', status: 'normal', trend: 'stable' },
  { id: '15', name: 'Vitamin D', value: 32, unit: 'ng/mL', referenceRange: { min: 30, max: 100 }, category: 'Vitamin', lastTest: '2026-02-15', status: 'normal', trend: 'up' },
  { id: '16', name: 'Vitamin B12', value: 450, unit: 'pg/mL', referenceRange: { min: 200, max: 900 }, category: 'Vitamin', lastTest: '2026-02-15', status: 'normal', trend: 'up' },
  { id: '17', name: 'TSH', value: 2.5, unit: 'mIU/L', referenceRange: { min: 0.4, max: 4.0 }, category: 'Thyroid', lastTest: '2026-02-18', status: 'normal', trend: 'down' },
  { id: '18', name: 'T4 Free', value: 1.2, unit: 'ng/dL', referenceRange: { min: 0.8, max: 1.8 }, category: 'Thyroid', lastTest: '2026-02-18', status: 'normal', trend: 'stable' },
]

const statusConfig = {
  low: { label: 'Low', color: 'text-amber-500', bg: 'bg-amber-100', variant: 'warning' as const },
  normal: { label: 'Normal', color: 'text-success-500', bg: 'bg-success-100', variant: 'success' as const },
  high: { label: 'High', color: 'text-red-500', bg: 'bg-red-100', variant: 'danger' as const },
  critical: { label: 'Critical', color: 'text-red-600', bg: 'bg-red-200', variant: 'danger' as const },
}

export function MyHealthData() {
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('all')

  const categories = ['all', ...Array.from(new Set(mockBiomarkers.map(b => b.category)))]

  const filteredBiomarkers = mockBiomarkers.filter(b => {
    const matchesSearch = b.name.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesCategory = activeCategory === 'all' || b.category === activeCategory
    return matchesSearch && matchesCategory
  })

  const abnormalCount = mockBiomarkers.filter(b => b.status !== 'normal').length

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">My Health Data</h1>
        <p className="text-sm text-gray-500 mt-1">Complete biomarker overview</p>
      </motion.header>

      {/* Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="grid grid-cols-3 gap-3"
      >
        <Card padding="sm" className="text-center">
          <CheckCircle2 className="w-8 h-8 text-success-500 mx-auto mb-1" />
          <p className="text-2xl font-bold text-gray-900">
            {mockBiomarkers.filter(b => b.status === 'normal').length}
          </p>
          <p className="text-xs text-gray-500">Normal</p>
        </Card>
        <Card padding="sm" className="text-center">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-1" />
          <p className="text-2xl font-bold text-gray-900">{abnormalCount}</p>
          <p className="text-xs text-gray-500">Attention</p>
        </Card>
        <Card padding="sm" className="text-center">
          <Activity className="w-8 h-8 text-blue-500 mx-auto mb-1" />
          <p className="text-2xl font-bold text-gray-900">{mockBiomarkers.length}</p>
          <p className="text-xs text-gray-500">Total</p>
        </Card>
      </motion.div>

      {/* Search */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card padding="sm">
          <div className="flex items-center gap-2">
            <Search className="w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search biomarkers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 text-sm outline-none bg-transparent"
            />
          </div>
        </Card>
      </motion.div>

      {/* Category Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap capitalize transition-all',
              activeCategory === cat
                ? 'bg-primary-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            )}
          >
            {cat}
          </button>
        ))}
      </motion.div>

      {/* Biomarkers List */}
      <div className="space-y-2">
        {filteredBiomarkers.map((biomarker, index) => {
          const status = statusConfig[biomarker.status]

          return (
            <motion.div
              key={biomarker.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 + index * 0.03 }}
            >
              <Card padding="sm">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-gray-900">{biomarker.name}</h4>
                      {biomarker.trend && (
                        <span className={cn(
                          'flex items-center',
                          biomarker.trend === 'up' ? 'text-red-500' :
                          biomarker.trend === 'down' ? 'text-success-500' : 'text-gray-400'
                        )}>
                          {biomarker.trend === 'up' && <TrendingUp className="w-3 h-3" />}
                          {biomarker.trend === 'down' && <TrendingDown className="w-3 h-3" />}
                          {biomarker.trend === 'stable' && <Activity className="w-3 h-3" />}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-gray-400">{biomarker.category}</span>
                      <span className="text-xs text-gray-300">•</span>
                      <span className="text-xs text-gray-400">
                        Ref: {biomarker.referenceRange.min}-{biomarker.referenceRange.max} {biomarker.unit}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="flex items-baseline gap-1 justify-end">
                      <span className="text-xl font-bold text-gray-900">{biomarker.value}</span>
                      <span className="text-xs text-gray-400">{biomarker.unit}</span>
                    </div>
                    <Badge variant={status.variant} size="sm">
                      {status.label}
                    </Badge>
                  </div>
                </div>
                <div className="flex items-center gap-1 mt-2 text-[10px] text-gray-400">
                  <Calendar className="w-3 h-3" />
                  Last tested: {biomarker.lastTest}
                </div>
              </Card>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
