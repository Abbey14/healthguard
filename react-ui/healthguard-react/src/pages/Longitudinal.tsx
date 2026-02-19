import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  TrendingUp,
  TrendingDown,
  Activity,
  Calendar,
  Filter,
  ChevronDown,
  LineChart
} from 'lucide-react'
import { Card, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

interface BiomarkerTrend {
  name: string
  unit: string
  current: number
  previous: number
  target?: { min: number; max: number }
  trend: 'up' | 'down' | 'stable'
  category: 'lipid' | 'metabolic' | 'liver' | 'kidney' | 'vitamin' | 'hormone'
  lastTest: string
}

const mockTrends: BiomarkerTrend[] = [
  { name: 'Total Cholesterol', unit: 'mg/dL', current: 210, previous: 235, target: { min: 0, max: 200 }, trend: 'down', category: 'lipid', lastTest: '2026-02-18' },
  { name: 'LDL Cholesterol', unit: 'mg/dL', current: 128, previous: 145, target: { min: 0, max: 100 }, trend: 'down', category: 'lipid', lastTest: '2026-02-18' },
  { name: 'HDL Cholesterol', unit: 'mg/dL', current: 52, previous: 48, target: { min: 40, max: 999 }, trend: 'up', category: 'lipid', lastTest: '2026-02-18' },
  { name: 'Triglycerides', unit: 'mg/dL', current: 165, previous: 180, target: { min: 0, max: 150 }, trend: 'down', category: 'lipid', lastTest: '2026-02-18' },
  { name: 'HbA1c', unit: '%', current: 6.2, previous: 6.5, target: { min: 0, max: 5.6 }, trend: 'down', category: 'metabolic', lastTest: '2026-01-20' },
  { name: 'Fasting Glucose', unit: 'mg/dL', current: 102, previous: 108, target: { min: 70, max: 100 }, trend: 'down', category: 'metabolic', lastTest: '2026-02-18' },
  { name: 'ALT', unit: 'U/L', current: 28, previous: 32, target: { min: 0, max: 40 }, trend: 'down', category: 'liver', lastTest: '2026-02-18' },
  { name: 'AST', unit: 'U/L', current: 25, previous: 28, target: { min: 0, max: 40 }, trend: 'down', category: 'liver', lastTest: '2026-02-18' },
  { name: 'Creatinine', unit: 'mg/dL', current: 1.0, previous: 1.0, target: { min: 0.6, max: 1.2 }, trend: 'stable', category: 'kidney', lastTest: '2026-02-18' },
  { name: 'Vitamin D', unit: 'ng/mL', current: 32, previous: 18, target: { min: 30, max: 100 }, trend: 'up', category: 'vitamin', lastTest: '2026-02-15' },
  { name: 'Vitamin B12', unit: 'pg/mL', current: 450, previous: 420, target: { min: 200, max: 900 }, trend: 'up', category: 'vitamin', lastTest: '2026-02-15' },
  { name: 'TSH', unit: 'mIU/L', current: 2.5, previous: 2.8, target: { min: 0.4, max: 4.0 }, trend: 'down', category: 'hormone', lastTest: '2026-02-18' },
]

const categoryConfig = {
  lipid: { label: 'Lipid Profile', color: 'bg-red-100 text-red-600' },
  metabolic: { label: 'Metabolic', color: 'bg-blue-100 text-blue-600' },
  liver: { label: 'Liver Function', color: 'bg-amber-100 text-amber-600' },
  kidney: { label: 'Kidney Function', color: 'bg-purple-100 text-purple-600' },
  vitamin: { label: 'Vitamins', color: 'bg-green-100 text-green-600' },
  hormone: { label: 'Hormones', color: 'bg-pink-100 text-pink-600' },
}

const getStatus = (current: number, target?: { min: number; max: number }) => {
  if (!target) return { status: 'normal', color: 'text-success-500' }
  if (current >= target.min && current <= target.max) {
    return { status: 'Normal', color: 'text-success-500' }
  }
  if (current < target.min) {
    return { status: 'Low', color: 'text-amber-500' }
  }
  return { status: 'High', color: 'text-red-500' }
}

export function Longitudinal() {
  const [activeCategory, setActiveCategory] = useState<string>('all')

  const filteredTrends = mockTrends.filter(t => 
    activeCategory === 'all' || t.category === activeCategory
  )

  const improvedCount = mockTrends.filter(t => t.trend === 'down' || (t.trend === 'up' && t.name.includes('HDL') || t.name.includes('Vitamin'))).length
  const declinedCount = mockTrends.filter(t => t.trend === 'up' && !t.name.includes('HDL') && !t.name.includes('Vitamin')).length

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Biomarker Trends</h1>
        <p className="text-sm text-gray-500 mt-1">Track changes over time</p>
      </motion.header>

      {/* Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="grid grid-cols-3 gap-3"
      >
        <Card padding="sm" className="text-center">
          <div className="w-10 h-10 rounded-xl bg-success-100 flex items-center justify-center mx-auto mb-2">
            <TrendingDown className="w-5 h-5 text-success-600" />
          </div>
          <p className="text-2xl font-bold text-gray-900">{improvedCount}</p>
          <p className="text-xs text-gray-500">Improved</p>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center mx-auto mb-2">
            <TrendingUp className="w-5 h-5 text-red-600" />
          </div>
          <p className="text-2xl font-bold text-gray-900">{declinedCount}</p>
          <p className="text-xs text-gray-500">Needs Focus</p>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center mx-auto mb-2">
            <Activity className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-gray-900">{mockTrends.length}</p>
          <p className="text-xs text-gray-500">Total Tracked</p>
        </Card>
      </motion.div>

      {/* Category Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex gap-2 overflow-x-auto pb-1"
      >
        <button
          onClick={() => setActiveCategory('all')}
          className={cn(
            'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all',
            activeCategory === 'all'
              ? 'bg-primary-500 text-white'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          )}
        >
          All
        </button>
        {Object.entries(categoryConfig).map(([key, config]) => (
          <button
            key={key}
            onClick={() => setActiveCategory(key)}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all',
              activeCategory === key
                ? 'bg-primary-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            )}
          >
            {config.label}
          </button>
        ))}
      </motion.div>

      {/* Trends List */}
      <div className="space-y-3">
        {filteredTrends.map((trend, index) => {
          const category = categoryConfig[trend.category]
          const status = getStatus(trend.current, trend.target)
          const change = trend.current - trend.previous
          const changePercent = ((change / trend.previous) * 100).toFixed(1)

          return (
            <motion.div
              key={trend.name}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 + index * 0.05 }}
            >
              <Card padding="sm">
                <div className="flex items-start gap-3">
                  {/* Category Icon */}
                  <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', category.color)}>
                    <LineChart className="w-6 h-6" />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-semibold text-gray-900">{trend.name}</h4>
                        <p className="text-xs text-gray-500 mt-0.5">{category.label}</p>
                      </div>
                      <Badge variant={status.color.includes('success') ? 'success' : status.color.includes('amber') ? 'warning' : 'danger'} size="sm">
                        {status.status}
                      </Badge>
                    </div>

                    {/* Values */}
                    <div className="flex items-center justify-between mt-3">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-gray-900">{trend.current}</span>
                        <span className="text-sm text-gray-400">{trend.unit}</span>
                      </div>
                      <div className={cn(
                        'flex items-center gap-1 px-2 py-1 rounded-lg',
                        trend.trend === 'down' ? 'bg-success-50 text-success-600' :
                        trend.trend === 'up' ? 'bg-red-50 text-red-600' :
                        'bg-gray-50 text-gray-600'
                      )}>
                        {trend.trend === 'down' && <TrendingDown className="w-4 h-4" />}
                        {trend.trend === 'up' && <TrendingUp className="w-4 h-4" />}
                        {trend.trend === 'stable' && <Activity className="w-4 h-4" />}
                        <span className="text-xs font-semibold">
                          {change > 0 ? '+' : ''}{changePercent}%
                        </span>
                      </div>
                    </div>

                    {/* Target Range */}
                    {trend.target && (
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                          <span>Target: {trend.target.min} - {trend.target.max} {trend.unit}</span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {trend.lastTest}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden relative">
                          <div 
                            className="absolute h-full bg-success-200"
                            style={{
                              left: `${(trend.target.min / trend.target.max) * 100}%`,
                              width: `${((trend.target.max - trend.target.min) / trend.target.max) * 100}%`
                            }}
                          />
                          <div 
                            className={cn(
                              'absolute top-1/2 w-3 h-3 rounded-full -translate-y-1/2 transform',
                              status.color.includes('success') ? 'bg-success-500' : 
                              status.color.includes('amber') ? 'bg-amber-500' : 'bg-red-500'
                            )}
                            style={{ left: `${(trend.current / trend.target.max) * 100}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Previous Value */}
                    <p className="text-xs text-gray-400 mt-2">
                      Previous: {trend.previous} {trend.unit}
                    </p>
                  </div>
                </div>
              </Card>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
