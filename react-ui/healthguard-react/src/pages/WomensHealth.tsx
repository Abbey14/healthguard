import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Calendar,
  Heart,
  Droplet,
  Activity,
  Plus,
  TrendingUp,
  Sun,
  Moon
} from 'lucide-react'
import { Card, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

export function WomensHealth() {
  const [selectedDate, setSelectedDate] = useState(20)

  const cycleData = {
    currentDay: 14,
    cycleLength: 28,
    periodLength: 5,
    nextPeriod: 'Feb 24',
    fertileWindow: 'Feb 12-17',
    ovulation: 'Feb 15',
  }

  const symptoms = [
    { day: 12, type: 'cramps', severity: 'mild' },
    { day: 13, type: 'bloating', severity: 'moderate' },
    { day: 14, type: 'headache', severity: 'mild' },
  ]

  const getPhase = (day: number) => {
    if (day <= 5) return { name: 'Menstruation', color: 'bg-red-500' }
    if (day <= 13) return { name: 'Follicular', color: 'bg-pink-400' }
    if (day <= 17) return { name: 'Ovulation', color: 'bg-purple-500' }
    return { name: 'Luteal', color: 'bg-amber-500' }
  }

  const currentPhase = getPhase(cycleData.currentDay)

  // Generate calendar days
  const calendarDays = Array.from({ length: 28 }, (_, i) => {
    const day = i + 1
    const isPeriod = day <= cycleData.periodLength
    const isFertile = day >= 12 && day <= 17
    const isOvulation = day === 15
    const isToday = day === cycleData.currentDay

    return { day, isPeriod, isFertile, isOvulation, isToday }
  })

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start justify-between"
      >
        <div>
          <h1 className="font-display text-2xl font-bold text-gray-900">Women's Health</h1>
          <p className="text-sm text-gray-500 mt-1">Track your cycle and wellness</p>
        </div>
        <button className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center text-white shadow-lg shadow-primary-200">
          <Plus className="w-5 h-5" />
        </button>
      </motion.header>

      {/* Current Phase Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center gap-4">
            <div className={cn('w-16 h-16 rounded-2xl flex items-center justify-center text-white', currentPhase.color)}>
              <Heart className="w-8 h-8" />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-gray-900 text-lg">{currentPhase.name} Phase</h3>
              <p className="text-sm text-gray-500 mt-0.5">Day {cycleData.currentDay} of {cycleData.cycleLength}</p>
              <div className="w-full h-2 bg-gray-200 rounded-full mt-2 overflow-hidden">
                <div 
                  className={cn('h-full rounded-full', currentPhase.color)}
                  style={{ width: `${(cycleData.currentDay / cycleData.cycleLength) * 100}%` }}
                />
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Calendar View */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card>
          <h3 className="font-semibold text-gray-900 mb-3">February 2026</h3>
          <div className="grid grid-cols-7 gap-2">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => (
              <div key={i} className="text-center text-[10px] text-gray-400 font-medium py-1">
                {day}
              </div>
            ))}
            {calendarDays.map(({ day, isPeriod, isFertile, isOvulation, isToday }) => (
              <button
                key={day}
                className={cn(
                  'w-8 h-8 rounded-lg text-xs font-medium transition-all relative',
                  isToday && 'ring-2 ring-primary-500 ring-offset-2',
                  isPeriod && 'bg-red-100 text-red-600',
                  isFertile && !isOvulation && 'bg-purple-100 text-purple-600',
                  isOvulation && 'bg-purple-500 text-white',
                  !isPeriod && !isFertile && !isOvulation && 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                )}
              >
                {day}
                {isOvulation && (
                  <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white" />
                )}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-center gap-4 mt-3 pt-3 border-t border-gray-100">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-red-100" />
              <span className="text-[10px] text-gray-500">Period</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-purple-100" />
              <span className="text-[10px] text-gray-500">Fertile</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-purple-500" />
              <span className="text-[10px] text-gray-500">Ovulation</span>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Key Dates */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="grid grid-cols-2 gap-3"
      >
        <Card padding="sm">
          <div className="flex items-center gap-2 mb-2">
            <Droplet className="w-4 h-4 text-red-500" />
            <span className="text-xs text-gray-500">Next Period</span>
          </div>
          <p className="text-xl font-bold text-gray-900">{cycleData.nextPeriod}</p>
          <p className="text-[10px] text-gray-400 mt-1">In 4 days</p>
        </Card>
        <Card padding="sm">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-purple-500" />
            <span className="text-xs text-gray-500">Fertile Window</span>
          </div>
          <p className="text-xl font-bold text-gray-900">{cycleData.fertileWindow}</p>
          <p className="text-[10px] text-gray-400 mt-1">Current</p>
        </Card>
      </motion.div>

      {/* Symptoms Log */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-900">Symptoms</h3>
            <button className="text-xs text-primary-600 font-medium">+ Add</button>
          </div>
          <div className="space-y-2">
            {symptoms.map((symptom, index) => (
              <div key={index} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                <div className="flex items-center gap-2">
                  <div className={cn(
                    'w-2 h-2 rounded-full',
                    symptom.severity === 'mild' ? 'bg-green-400' :
                    symptom.severity === 'moderate' ? 'bg-amber-400' : 'bg-red-400'
                  )} />
                  <span className="text-sm text-gray-600 capitalize">{symptom.type}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400">Day {symptom.day}</span>
                  <Badge variant="default" size="sm">{symptom.severity}</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </motion.div>

      {/* Insights */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card className="bg-gradient-to-r from-pink-50 to-purple-50 border-pink-100">
          <div className="flex items-start gap-3">
            <TrendingUp className="w-5 h-5 text-purple-500 mt-0.5" />
            <div>
              <h4 className="font-semibold text-gray-900 text-sm">Cycle Insight</h4>
              <p className="text-xs text-gray-600 mt-1">
                Your cycle is regular! Average length: {cycleData.cycleLength} days. 
                You're currently in your fertile window.
              </p>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  )
}
