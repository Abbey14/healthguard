import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  CheckCircle2,
  Circle,
  Clock,
  Calendar,
  AlertTriangle,
  Filter,
  ChevronDown,
  Plus
} from 'lucide-react'
import { Card, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

interface ChecklistItem {
  id: string
  title: string
  description: string
  category: 'medication' | 'exercise' | 'diet' | 'screening' | 'lifestyle'
  dueDate?: string
  dueTime?: string
  completed: boolean
  priority: 'low' | 'medium' | 'high'
  recurrence?: 'daily' | 'weekly' | 'monthly' | 'once'
}

const mockChecklist: ChecklistItem[] = [
  {
    id: '1',
    title: 'Take morning medication',
    description: 'Atorvastatin 10mg - cholesterol management',
    category: 'medication',
    dueTime: '08:00',
    completed: true,
    priority: 'high',
    recurrence: 'daily',
  },
  {
    id: '2',
    title: '30-minute walk',
    description: 'Morning exercise routine',
    category: 'exercise',
    dueTime: '07:00',
    completed: false,
    priority: 'medium',
    recurrence: 'daily',
  },
  {
    id: '3',
    title: 'Log breakfast',
    description: 'Track your first meal of the day',
    category: 'diet',
    dueTime: '09:00',
    completed: false,
    priority: 'low',
    recurrence: 'daily',
  },
  {
    id: '4',
    title: 'Take Vitamin D3',
    description: 'Weekly supplement - 60,000 IU',
    category: 'medication',
    dueDate: '2026-02-22',
    completed: false,
    priority: 'high',
    recurrence: 'weekly',
  },
  {
    id: '5',
    title: 'Blood pressure check',
    description: 'Monitor BP after morning routine',
    category: 'screening',
    dueTime: '10:00',
    completed: false,
    priority: 'medium',
    recurrence: 'daily',
  },
  {
    id: '6',
    title: 'Drink 2L water',
    description: 'Stay hydrated throughout the day',
    category: 'lifestyle',
    completed: false,
    priority: 'low',
    recurrence: 'daily',
  },
  {
    id: '7',
    title: 'Schedule annual checkup',
    description: 'Book appointment with Dr. Kumar',
    category: 'screening',
    dueDate: '2026-02-28',
    completed: false,
    priority: 'high',
    recurrence: 'once',
  },
  {
    id: '8',
    title: 'Evening meditation',
    description: '10-minute mindfulness session',
    category: 'lifestyle',
    dueTime: '21:00',
    completed: false,
    priority: 'low',
    recurrence: 'daily',
  },
]

const categoryConfig = {
  medication: { color: 'bg-orange-100 text-orange-600', label: 'Medication' },
  exercise: { color: 'bg-green-100 text-green-600', label: 'Exercise' },
  diet: { color: 'bg-blue-100 text-blue-600', label: 'Diet' },
  screening: { color: 'bg-purple-100 text-purple-600', label: 'Screening' },
  lifestyle: { color: 'bg-pink-100 text-pink-600', label: 'Lifestyle' },
}

const priorityConfig = {
  low: { color: 'text-gray-400', label: 'Low' },
  medium: { color: 'text-amber-500', label: 'Medium' },
  high: { color: 'text-red-500', label: 'High' },
}

export function Checklist() {
  const [checklist, setChecklist] = useState(mockChecklist)
  const [activeFilter, setActiveFilter] = useState<'all' | 'pending' | 'completed'>('all')

  const filteredChecklist = checklist.filter(item => {
    if (activeFilter === 'pending') return !item.completed
    if (activeFilter === 'completed') return item.completed
    return true
  })

  const completedCount = checklist.filter(item => item.completed).length
  const progress = (completedCount / checklist.length) * 100

  const toggleItem = (id: string) => {
    setChecklist(prev => 
      prev.map(item => 
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start justify-between"
      >
        <div>
          <h1 className="font-display text-2xl font-bold text-gray-900">Daily Checklist</h1>
          <p className="text-sm text-gray-500 mt-1">Stay on track with your health tasks</p>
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
                {completedCount} of {checklist.length} tasks completed
              </p>
              <div className="flex gap-2 mt-3">
                <Badge variant={progress === 100 ? 'success' : 'info'} size="sm">
                  {Math.round(progress)}%
                </Badge>
                {progress === 100 && (
                  <Badge variant="success" size="sm">
                    🎉 Perfect day!
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex gap-2"
      >
        {(['all', 'pending', 'completed'] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={cn(
              'px-4 py-2 rounded-xl text-sm font-medium capitalize transition-all',
              activeFilter === filter
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 border border-gray-100'
            )}
          >
            {filter === 'all' ? `All (${checklist.length})` : filter === 'pending' ? `Pending (${checklist.length - completedCount})` : `Completed (${completedCount})`}
          </button>
        ))}
      </motion.div>

      {/* Checklist Items */}
      <div className="space-y-3">
        <AnimatePresence mode="popLayout">
          {filteredChecklist.map((item, index) => {
            const category = categoryConfig[item.category]
            const priority = priorityConfig[item.priority]

            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -100 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card 
                  padding="sm"
                  className={cn(
                    'cursor-pointer transition-all',
                    item.completed && 'opacity-60'
                  )}
                  onClick={() => toggleItem(item.id)}
                >
                  <div className="flex items-start gap-3">
                    {/* Checkbox */}
                    <button className="mt-0.5 flex-shrink-0">
                      {item.completed ? (
                        <CheckCircle2 className="w-6 h-6 text-success-500" />
                      ) : (
                        <Circle className="w-6 h-6 text-gray-300" />
                      )}
                    </button>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className={cn(
                          'font-medium',
                          item.completed ? 'text-gray-400 line-through' : 'text-gray-900'
                        )}>
                          {item.title}
                        </h4>
                        <div className={cn('w-2 h-2 rounded-full', priority.color.replace('text', 'bg'))} />
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{item.description}</p>
                      
                      <div className="flex items-center gap-2 mt-2">
                        <span className={cn(
                          'px-2 py-0.5 rounded-lg text-[10px] font-semibold',
                          category.color
                        )}>
                          {category.label}
                        </span>
                        {item.dueTime && (
                          <span className="flex items-center gap-1 text-[10px] text-gray-400">
                            <Clock className="w-3 h-3" />
                            {item.dueTime}
                          </span>
                        )}
                        {item.dueDate && (
                          <span className="flex items-center gap-1 text-[10px] text-gray-400">
                            <Calendar className="w-3 h-3" />
                            {item.dueDate}
                          </span>
                        )}
                        {item.recurrence && (
                          <Badge variant="default" size="sm">
                            {item.recurrence}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      {/* Empty State */}
      {filteredChecklist.length === 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-12"
        >
          <CheckCircle2 className="w-16 h-16 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No tasks to show</p>
        </motion.div>
      )}
    </div>
  )
}
