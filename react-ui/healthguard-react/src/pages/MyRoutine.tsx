import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Sun,
  Moon,
  Coffee,
  Utensils,
  Dumbbell,
  BookOpen,
  Pill,
  Droplet,
  Heart,
  Plus,
  Clock,
  CheckCircle2
} from 'lucide-react'
import { Card, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

interface RoutineItem {
  id: string
  title: string
  description: string
  time: string
  period: 'morning' | 'afternoon' | 'evening' | 'night'
  category: 'meal' | 'medication' | 'exercise' | 'wellness' | 'hydration'
  duration?: string
  completed: boolean
}

const mockRoutine: RoutineItem[] = [
  // Morning
  { id: '1', title: 'Wake Up', description: 'Start your day fresh', time: '06:00', period: 'morning', category: 'wellness', completed: true },
  { id: '2', title: 'Morning Walk', description: '30-minute outdoor walk', time: '06:30', period: 'morning', category: 'exercise', duration: '30 min', completed: true },
  { id: '3', title: 'Take Medications', description: 'Atorvastatin 10mg', time: '07:00', period: 'morning', category: 'medication', completed: true },
  { id: '4', title: 'Breakfast', description: 'Healthy breakfast with protein', time: '08:00', period: 'morning', category: 'meal', duration: '20 min', completed: true },
  { id: '5', title: 'Hydration Check', description: 'Drink 500ml water', time: '08:30', period: 'morning', category: 'hydration', completed: false },
  
  // Afternoon
  { id: '6', title: 'Lunch', description: 'Balanced meal with vegetables', time: '12:30', period: 'afternoon', category: 'meal', duration: '30 min', completed: false },
  { id: '7', title: 'Post-Lunch Walk', description: '15-minute light walk', time: '13:30', period: 'afternoon', category: 'exercise', duration: '15 min', completed: false },
  { id: '8', title: 'Hydration Check', description: 'Drink 500ml water', time: '15:00', period: 'afternoon', category: 'hydration', completed: false },
  { id: '9', title: 'Meditation', description: '10-minute mindfulness session', time: '16:00', period: 'afternoon', category: 'wellness', duration: '10 min', completed: false },
  
  // Evening
  { id: '10', title: 'Evening Exercise', description: 'Strength training or yoga', time: '18:00', period: 'evening', category: 'exercise', duration: '45 min', completed: false },
  { id: '11', title: 'Dinner', description: 'Light, early dinner', time: '19:30', period: 'evening', category: 'meal', duration: '25 min', completed: false },
  { id: '12', title: 'Hydration Check', description: 'Drink 500ml water', time: '20:00', period: 'evening', category: 'hydration', completed: false },
  { id: '13', title: 'Take Vitamins', description: 'Multivitamin + Omega-3', time: '20:30', period: 'evening', category: 'medication', completed: false },
  
  // Night
  { id: '14', title: 'Reading Time', description: '20 minutes of book reading', time: '21:30', period: 'night', category: 'wellness', duration: '20 min', completed: false },
  { id: '15', title: 'Bedtime Routine', description: 'Prepare for quality sleep', time: '22:00', period: 'night', category: 'wellness', completed: false },
]

const periodConfig = {
  morning: { icon: Sun, label: 'Morning', color: 'bg-amber-100 text-amber-600', time: '5:00 - 12:00' },
  afternoon: { icon: Sun, label: 'Afternoon', color: 'bg-orange-100 text-orange-600', time: '12:00 - 17:00' },
  evening: { icon: Moon, label: 'Evening', color: 'bg-purple-100 text-purple-600', time: '17:00 - 21:00' },
  night: { icon: Moon, label: 'Night', color: 'bg-indigo-100 text-indigo-600', time: '21:00 - 5:00' },
}

const categoryConfig = {
  meal: { icon: Utensils, color: 'bg-green-100 text-green-600' },
  medication: { icon: Pill, color: 'bg-orange-100 text-orange-600' },
  exercise: { icon: Dumbbell, color: 'bg-blue-100 text-blue-600' },
  wellness: { icon: Heart, color: 'bg-pink-100 text-pink-600' },
  hydration: { icon: Droplet, color: 'bg-cyan-100 text-cyan-600' },
}

export function MyRoutine() {
  const [routine, setRoutine] = useState(mockRoutine)
  const [activePeriod, setActivePeriod] = useState<'morning' | 'afternoon' | 'evening' | 'night' | 'all'>('all')

  const filteredRoutine = routine.filter(item => 
    activePeriod === 'all' || item.period === activePeriod
  )

  const completedCount = routine.filter(item => item.completed).length
  const progress = (completedCount / routine.length) * 100

  const toggleItem = (id: string) => {
    setRoutine(prev => 
      prev.map(item => 
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    )
  }

  const currentHour = new Date().getHours()
  const currentPeriod = currentHour >= 5 && currentHour < 12 ? 'morning' 
    : currentHour >= 12 && currentHour < 17 ? 'afternoon'
    : currentHour >= 17 && currentHour < 21 ? 'evening'
    : 'night'

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start justify-between"
      >
        <div>
          <h1 className="font-display text-2xl font-bold text-gray-900">My Routine</h1>
          <p className="text-sm text-gray-500 mt-1">Your personalized daily schedule</p>
        </div>
        <button className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center text-white shadow-lg shadow-primary-200">
          <Plus className="w-5 h-5" />
        </button>
      </motion.header>

      {/* Progress Overview */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center gap-6">
            <ProgressRing
              value={progress}
              max={100}
              size="lg"
              gradient="primary"
            />
            <div className="flex-1">
              <h3 className="font-semibold text-gray-900">Today's Progress</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                {completedCount} of {routine.length} activities completed
              </p>
              <div className="flex items-center gap-2 mt-3">
                <Badge variant="info" size="sm">
                  {periodConfig[currentPeriod].icon && <Sun className="w-3 h-3 mr-1 inline" />}
                  {periodConfig[currentPeriod].label}
                </Badge>
                <Badge variant={progress >= 80 ? 'success' : 'warning'} size="sm">
                  {Math.round(progress)}%
                </Badge>
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Period Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-4 gap-2"
      >
        {(['morning', 'afternoon', 'evening', 'night'] as const).map((period) => {
          const config = periodConfig[period]
          const Icon = config.icon
          const count = routine.filter(r => r.period === period).length
          const completed = routine.filter(r => r.period === period && r.completed).length

          return (
            <button
              key={period}
              onClick={() => setActivePeriod(activePeriod === period ? 'all' : period)}
              className={cn(
                'p-3 rounded-xl text-center transition-all',
                activePeriod === period
                  ? 'gradient-primary text-white'
                  : 'bg-white border border-gray-100 text-gray-600'
              )}
            >
              <Icon className="w-5 h-5 mx-auto mb-1" />
              <p className="text-[10px] font-medium">{config.label}</p>
              <p className={cn(
                'text-[10px] mt-0.5',
                activePeriod === period ? 'text-white/80' : 'text-gray-400'
              )}>
                {completed}/{count}
              </p>
            </button>
          )
        })}
      </motion.div>

      {/* Routine Items by Period */}
      <div className="space-y-4">
        {(['morning', 'afternoon', 'evening', 'night'] as const).map((period) => {
          const periodItems = filteredRoutine.filter(r => r.period === period)
          if (periodItems.length === 0) return null

          const config = periodConfig[period]
          const Icon = config.icon

          return (
            <motion.div
              key={period}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              {/* Period Header */}
              <div className="flex items-center gap-2 mb-3">
                <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center', config.color)}>
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="font-semibold text-gray-900">{config.label}</h3>
                <span className="text-xs text-gray-400">{config.time}</span>
              </div>

              {/* Items */}
              <div className="space-y-2 pl-10">
                {periodItems.map((item, index) => {
                  const catConfig = categoryConfig[item.category]
                  const CatIcon = catConfig.icon

                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      onClick={() => toggleItem(item.id)}
                      className="cursor-pointer"
                    >
                      <Card 
                        padding="sm"
                        className={cn(
                          'transition-all',
                          item.completed && 'opacity-50'
                        )}
                      >
                        <div className="flex items-center gap-3">
                          {/* Time */}
                          <div className="text-center w-12 flex-shrink-0">
                            <p className="text-sm font-semibold text-gray-900">{item.time}</p>
                          </div>

                          {/* Vertical line */}
                          <div className="w-0.5 h-12 bg-gray-100 rounded-full flex-shrink-0" />

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <div className={cn('w-6 h-6 rounded-md flex items-center justify-center', catConfig.color)}>
                                <CatIcon className="w-3 h-3" />
                              </div>
                              <h4 className={cn(
                                'font-medium text-sm',
                                item.completed ? 'text-gray-400 line-through' : 'text-gray-900'
                              )}>
                                {item.title}
                              </h4>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">{item.description}</p>
                            {item.duration && (
                              <p className="text-[10px] text-gray-400 mt-1 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {item.duration}
                              </p>
                            )}
                          </div>

                          {/* Status */}
                          {item.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-success-500 flex-shrink-0" />
                          ) : (
                            <div className="w-5 h-5 rounded-full border-2 border-gray-200 flex-shrink-0" />
                          )}
                        </div>
                      </Card>
                    </motion.div>
                  )
                })}
              </div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
