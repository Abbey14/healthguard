import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Scale, 
  TrendingDown, 
  TrendingUp, 
  Minus,
  Activity,
  Target,
  Calendar,
  Camera,
  ChevronRight
} from 'lucide-react'
import { Card, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

interface BodyMetric {
  date: string
  weight: number
  bodyFat?: number
  muscleMass?: number
  visceralFat?: number
  bmi?: number
}

interface BodyGoal {
  type: 'weight' | 'bodyFat' | 'muscleMass'
  current: number
  target: number
  start: number
  deadline: string
}

const mockMetrics: BodyMetric[] = [
  { date: '2026-02-01', weight: 78.5, bodyFat: 22.5, muscleMass: 52.3, visceralFat: 9, bmi: 25.1 },
  { date: '2026-02-05', weight: 78.2, bodyFat: 22.2, muscleMass: 52.5, visceralFat: 9, bmi: 25.0 },
  { date: '2026-02-10', weight: 77.8, bodyFat: 21.8, muscleMass: 52.8, visceralFat: 8, bmi: 24.8 },
  { date: '2026-02-15', weight: 77.5, bodyFat: 21.5, muscleMass: 53.0, visceralFat: 8, bmi: 24.7 },
  { date: '2026-02-20', weight: 77.2, bodyFat: 21.2, muscleMass: 53.2, visceralFat: 7, bmi: 24.6 },
]

const mockGoals: BodyGoal[] = [
  { type: 'weight', current: 77.2, target: 72, start: 82, deadline: '2026-06-01' },
  { type: 'bodyFat', current: 21.2, target: 15, start: 25, deadline: '2026-06-01' },
  { type: 'muscleMass', current: 53.2, target: 58, start: 50, deadline: '2026-12-01' },
]

const getTrend = (current: number, previous: number) => {
  const diff = current - previous
  if (Math.abs(diff) < 0.2) return { icon: Minus, color: 'text-gray-400', label: 'No change' }
  if (diff > 0) return { icon: TrendingUp, color: 'text-red-500', label: `+${diff.toFixed(1)}` }
  return { icon: TrendingDown, color: 'text-success-500', label: diff.toFixed(1) }
}

export function BodyComposition() {
  const [activeMetric, setActiveMetric] = useState<'weight' | 'bodyFat' | 'muscleMass'>('weight')
  const latestMetric = mockMetrics[0]
  const previousMetric = mockMetrics[1]

  const activeGoal = mockGoals.find(g => g.type === activeMetric)!
  const progress = ((activeGoal.start - activeGoal.current) / (activeGoal.start - activeGoal.target)) * 100

  const weightTrend = getTrend(latestMetric.weight!, mockMetrics[1].weight!)
  const bodyFatTrend = getTrend(latestMetric.bodyFat!, previousMetric.bodyFat!)
  const muscleTrend = getTrend(latestMetric.muscleMass!, previousMetric.muscleMass!)

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start justify-between"
      >
        <div>
          <h1 className="font-display text-2xl font-bold text-gray-900">Body Composition</h1>
          <p className="text-sm text-gray-500 mt-1">Track your physical metrics</p>
        </div>
        <button className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-100 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
          <Camera className="w-4 h-4" />
          <span className="hidden sm:inline">Scan</span>
        </button>
      </motion.header>

      {/* Latest Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-gray-500">Latest Reading</p>
              <p className="text-xs text-gray-400 mt-0.5">{latestMetric.date}</p>
            </div>
            <Badge variant="success" size="sm">
              <Activity className="w-3 h-3 mr-1" />
              On Track
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <div className="flex items-center justify-center gap-1">
                <Scale className="w-4 h-4 text-blue-500" />
                <weightTrend.icon className={cn('w-4 h-4', weightTrend.color)} />
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-1">{latestMetric.weight}</p>
              <p className="text-xs text-gray-500">kg</p>
              <p className="text-[10px] text-gray-400 mt-1">{weightTrend.label} kg</p>
            </div>
            <div className="text-center">
              <div className="flex items-center justify-center gap-1">
                <Activity className="w-4 h-4 text-orange-500" />
                <bodyFatTrend.icon className={cn('w-4 h-4', bodyFatTrend.color)} />
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-1">{latestMetric.bodyFat}</p>
              <p className="text-xs text-gray-500">% fat</p>
              <p className="text-[10px] text-gray-400 mt-1">{bodyFatTrend.label}%</p>
            </div>
            <div className="text-center">
              <div className="flex items-center justify-center gap-1">
                <Target className="w-4 h-4 text-purple-500" />
                <muscleTrend.icon className={cn('w-4 h-4', muscleTrend.color)} />
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-1">{latestMetric.muscleMass}</p>
              <p className="text-xs text-gray-500">kg muscle</p>
              <p className="text-[10px] text-gray-400 mt-1">{muscleTrend.label} kg</p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Goal Progress */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Goal Progress</h3>
            <div className="flex gap-2">
              {(['weight', 'bodyFat', 'muscleMass'] as const).map((metric) => (
                <button
                  key={metric}
                  onClick={() => setActiveMetric(metric)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all',
                    activeMetric === metric
                      ? 'bg-primary-500 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  )}
                >
                  {metric === 'bodyFat' ? 'Body Fat' : metric === 'muscleMass' ? 'Muscle' : 'Weight'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-6">
            <ProgressRing
              value={Math.max(0, Math.min(100, progress))}
              max={100}
              size="lg"
              gradient="primary"
            />
            <div className="flex-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">Current</span>
                <span className="font-semibold text-gray-900">
                  {activeGoal.current} {activeMetric === 'weight' || activeMetric === 'muscleMass' ? 'kg' : '%'}
                </span>
              </div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">Target</span>
                <span className="font-semibold text-primary-600">
                  {activeGoal.target} {activeMetric === 'weight' || activeMetric === 'muscleMass' ? 'kg' : '%'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Started</span>
                <span className="text-sm text-gray-400">
                  {activeGoal.start} {activeMetric === 'weight' || activeMetric === 'muscleMass' ? 'kg' : '%'}
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-3">
                Deadline: {activeGoal.deadline}
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Additional Metrics */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="grid grid-cols-2 gap-3"
      >
        <Card padding="sm">
          <p className="text-xs text-gray-500 mb-1">BMI</p>
          <p className="text-xl font-bold text-gray-900">{latestMetric.bmi}</p>
          <Badge variant="warning" size="sm" className="mt-2">Overweight</Badge>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-gray-500 mb-1">Visceral Fat</p>
          <p className="text-xl font-bold text-gray-900">{latestMetric.visceralFat}</p>
          <Badge variant="success" size="sm" className="mt-2">Healthy</Badge>
        </Card>
      </motion.div>

      {/* History */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Recent History</h3>
            <button className="text-sm text-primary-600 font-medium flex items-center gap-1">
              View All <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3">
            {mockMetrics.slice().reverse().map((metric, index) => (
              <div
                key={metric.date}
                className={cn(
                  'flex items-center justify-between py-2',
                  index !== mockMetrics.length - 1 && 'border-b border-gray-100'
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center">
                    <Calendar className="w-5 h-5 text-gray-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">{metric.date}</p>
                    <p className="text-xs text-gray-400">
                      {metric.weight}kg · {metric.bodyFat}% fat
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-300" />
              </div>
            ))}
          </div>
        </Card>
      </motion.div>

      {/* Add Measurement CTA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card className="bg-gradient-to-r from-blue-50 to-teal-50 border-2 border-dashed border-blue-200">
          <button className="w-full text-center py-2">
            <Scale className="w-8 h-8 text-primary-500 mx-auto mb-2" />
            <p className="font-semibold text-gray-900">Add New Measurement</p>
            <p className="text-xs text-gray-500 mt-1">Manual entry or connect smart scale</p>
          </button>
        </Card>
      </motion.div>
    </div>
  )
}
