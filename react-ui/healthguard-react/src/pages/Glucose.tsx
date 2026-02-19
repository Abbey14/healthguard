import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Activity,
  TrendingUp,
  TrendingDown,
  Calendar,
  Droplet,
  Plus,
  Download,
  Filter
} from 'lucide-react'
import { Card, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

interface GlucoseReading {
  id: string
  value: number
  type: 'fasting' | 'pre-meal' | 'post-meal' | 'bedtime' | 'random'
  timestamp: string
  notes?: string
}

const mockReadings: GlucoseReading[] = [
  { id: '1', value: 95, type: 'fasting', timestamp: '2026-02-19T07:00:00' },
  { id: '2', value: 110, type: 'pre-meal', timestamp: '2026-02-19T12:00:00' },
  { id: '3', value: 145, type: 'post-meal', timestamp: '2026-02-19T14:00:00' },
  { id: '4', value: 98, type: 'pre-meal', timestamp: '2026-02-19T19:00:00' },
  { id: '5', value: 120, type: 'post-meal', timestamp: '2026-02-19T21:00:00' },
  { id: '6', value: 102, type: 'bedtime', timestamp: '2026-02-19T22:00:00' },
  { id: '7', value: 92, type: 'fasting', timestamp: '2026-02-18T07:00:00' },
  { id: '8', value: 118, type: 'post-meal', timestamp: '2026-02-18T14:00:00' },
]

const glucoseRanges = {
  low: { min: 0, max: 70, label: 'Low', color: 'text-red-500', bg: 'bg-red-100' },
  normal: { min: 70, max: 140, label: 'Normal', color: 'text-success-500', bg: 'bg-success-100' },
  elevated: { min: 140, max: 180, label: 'Elevated', color: 'text-amber-500', bg: 'bg-amber-100' },
  high: { min: 180, max: 999, label: 'High', color: 'text-red-500', bg: 'bg-red-100' },
}

const typeConfig = {
  fasting: { label: 'Fasting', icon: '🌅' },
  'pre-meal': { label: 'Pre-Meal', icon: '🍽️' },
  'post-meal': { label: 'Post-Meal', icon: '🥗' },
  bedtime: { label: 'Bedtime', icon: '🌙' },
  random: { label: 'Random', icon: '⚡' },
}

const getGlucoseStatus = (value: number) => {
  if (value < 70) return glucoseRanges.low
  if (value <= 140) return glucoseRanges.normal
  if (value <= 180) return glucoseRanges.elevated
  return glucoseRanges.high
}

export function Glucose() {
  const [activeFilter, setActiveFilter] = useState<'all' | 'fasting' | 'post-meal'>('all')

  const filteredReadings = mockReadings.filter(r => 
    activeFilter === 'all' || r.type === activeFilter
  )

  const latestReading = mockReadings[0]
  const latestStatus = getGlucoseStatus(latestReading.value)
  
  const avgFasting = Math.round(
    mockReadings.filter(r => r.type === 'fasting').reduce((sum, r) => sum + r.value, 0) / 
    mockReadings.filter(r => r.type === 'fasting').length
  )
  
  const avgPostMeal = Math.round(
    mockReadings.filter(r => r.type === 'post-meal').reduce((sum, r) => sum + r.value, 0) / 
    mockReadings.filter(r => r.type === 'post-meal').length
  )

  const timeInRange = Math.round(
    (mockReadings.filter(r => r.value >= 70 && r.value <= 140).length / mockReadings.length) * 100
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start justify-between"
      >
        <div>
          <h1 className="font-display text-2xl font-bold text-gray-900">Glucose Tracker</h1>
          <p className="text-sm text-gray-500 mt-1">Monitor your blood sugar levels</p>
        </div>
        <button className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-100 text-sm font-medium text-gray-700">
          <Download className="w-4 h-4" />
          <span className="hidden sm:inline">Export</span>
        </button>
      </motion.header>

      {/* Latest Reading */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-gray-500">Latest Reading</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {new Date(latestReading.timestamp).toLocaleString()}
              </p>
            </div>
            <Badge variant={latestStatus.color.includes('success') ? 'success' : latestStatus.color.includes('amber') ? 'warning' : 'danger'}>
              {latestStatus.label}
            </Badge>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl gradient-primary flex items-center justify-center">
              <Droplet className="w-10 h-10 text-white" />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-5xl font-bold text-gray-900">{latestReading.value}</span>
                <span className="text-lg text-gray-400">mg/dL</span>
              </div>
              <p className="text-sm text-gray-500 mt-1">
                {typeConfig[latestReading.type].icon} {typeConfig[latestReading.type].label}
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Stats Grid */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-3 gap-3"
      >
        <Card padding="sm" className="text-center">
          <p className="text-xs text-gray-500 mb-1">Avg Fasting</p>
          <p className="text-2xl font-bold text-gray-900">{avgFasting}</p>
          <p className="text-[10px] text-gray-400">mg/dL</p>
        </Card>
        <Card padding="sm" className="text-center">
          <p className="text-xs text-gray-500 mb-1">Avg Post-Meal</p>
          <p className="text-2xl font-bold text-gray-900">{avgPostMeal}</p>
          <p className="text-[10px] text-gray-400">mg/dL</p>
        </Card>
        <Card padding="sm" className="text-center">
          <p className="text-xs text-gray-500 mb-1">Time in Range</p>
          <p className="text-2xl font-bold text-success-600">{timeInRange}%</p>
          <p className="text-[10px] text-gray-400">70-140</p>
        </Card>
      </motion.div>

      {/* Time in Range */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card>
          <h3 className="font-semibold text-gray-900 mb-3">Time in Range (Last 7 Days)</h3>
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-gray-600">Very High (&gt;180)</span>
                <span className="text-sm font-semibold text-red-500">5%</span>
              </div>
              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-red-400 rounded-full" style={{ width: '5%' }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-gray-600">High (140-180)</span>
                <span className="text-sm font-semibold text-amber-500">10%</span>
              </div>
              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400 rounded-full" style={{ width: '10%' }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-gray-600">In Range (70-140)</span>
                <span className="text-sm font-semibold text-success-500">75%</span>
              </div>
              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-success-400 rounded-full" style={{ width: '75%' }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-gray-600">Low (&lt;70)</span>
                <span className="text-sm font-semibold text-red-500">10%</span>
              </div>
              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-red-300 rounded-full" style={{ width: '10%' }} />
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="flex items-center gap-2"
      >
        <Filter className="w-4 h-4 text-gray-400" />
        {(['all', 'fasting', 'post-meal'] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all',
              activeFilter === filter
                ? 'bg-primary-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            )}
          >
            {filter === 'all' ? 'All Readings' : filter === 'fasting' ? 'Fasting' : 'Post-Meal'}
          </button>
        ))}
      </motion.div>

      {/* Readings List */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="space-y-3"
      >
        {filteredReadings.map((reading, index) => {
          const status = getGlucoseStatus(reading.value)
          const type = typeConfig[reading.type]

          return (
            <motion.div
              key={reading.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <Card padding="sm">
                <div className="flex items-center gap-3">
                  <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center text-2xl', status.bg)}>
                    {type.icon}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="font-semibold text-gray-900">{type.label}</h4>
                      <div className="flex items-baseline gap-1">
                        <span className="text-xl font-bold text-gray-900">{reading.value}</span>
                        <span className="text-xs text-gray-400">mg/dL</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <p className="text-xs text-gray-500">
                        {new Date(reading.timestamp).toLocaleString()}
                      </p>
                      <Badge variant={status.color.includes('success') ? 'success' : status.color.includes('amber') ? 'warning' : 'danger'} size="sm">
                        {status.label}
                      </Badge>
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>
          )
        })}
      </motion.div>

      {/* Add Reading FAB */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.6, type: 'spring' }}
        className="fixed bottom-24 right-4 w-14 h-14 rounded-2xl gradient-primary flex items-center justify-center text-white shadow-lg shadow-primary-300 lg:bottom-8"
      >
        <Plus className="w-6 h-6" />
      </motion.button>
    </div>
  )
}
