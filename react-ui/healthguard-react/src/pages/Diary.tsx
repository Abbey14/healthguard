import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Plus, 
  Camera, 
  Mic,
  Search,
  Flame,
  Coffee,
  Pill,
  Activity,
  Heart,
  Sparkles,
  ChevronRight,
  X
} from 'lucide-react'
import { Card, Button } from '@/components/ui'
import { cn } from '@/lib/utils'

type DiaryTab = 'quick' | 'food' | 'drinks' | 'supplements' | 'exercise' | 'health'

interface DiaryEntry {
  id: string
  type: DiaryTab
  title: string
  description?: string
  time: string
  calories?: number
  icon: string
}

const tabs: { id: DiaryTab; label: string; icon: React.ReactNode }[] = [
  { id: 'quick', label: 'Quick Log', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'food', label: 'Food', icon: <Flame className="w-4 h-4" /> },
  { id: 'drinks', label: 'Drinks', icon: <Coffee className="w-4 h-4" /> },
  { id: 'supplements', label: 'Supplements', icon: <Pill className="w-4 h-4" /> },
  { id: 'exercise', label: 'Exercise', icon: <Activity className="w-4 h-4" /> },
  { id: 'health', label: 'Health Log', icon: <Heart className="w-4 h-4" /> },
]

const mockEntries: DiaryEntry[] = [
  { id: '1', type: 'food', title: 'Breakfast - Poha', description: 'With peanuts and onions', time: '08:30', calories: 280, icon: '🍛' },
  { id: '2', type: 'drinks', title: 'Green Tea', description: '2 cups', time: '09:00', icon: '🍵' },
  { id: '3', type: 'supplements', title: 'Vitamin D3', description: '1000 IU', time: '09:15', icon: '💊' },
  { id: '4', type: 'food', title: 'Lunch - Dal Rice', description: 'With sabzi', time: '13:00', calories: 450, icon: '🍱' },
  { id: '5', type: 'exercise', title: 'Morning Walk', description: '3.2 km in 35 mins', time: '07:00', icon: '🚶' },
  { id: '6', type: 'health', title: 'Feeling energetic', description: 'Good sleep last night', time: '10:00', icon: '😊' },
]

const quickTapItems = [
  { id: 'q1', label: '☕ Morning Tea', type: 'drinks' },
  { id: 'q2', label: '💊 Vitamins', type: 'supplements' },
  { id: 'q3', label: '🚶 Morning Walk', type: 'exercise' },
  { id: 'q4', label: '🥗 Salad', type: 'food' },
  { id: 'q5', label: '💧 2L Water', type: 'drinks' },
  { id: 'q6', label: '🏋️ Gym', type: 'exercise' },
]

export function Diary() {
  const [activeTab, setActiveTab] = useState<DiaryTab>('quick')
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const filteredEntries = mockEntries.filter(entry => {
    if (activeTab === 'quick') return true
    return entry.type === activeTab
  })

  const todayCalories = mockEntries
    .filter(e => e.calories)
    .reduce((sum, e) => sum + (e.calories || 0), 0)

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-gray-900">Lifestyle Diary</h1>
            <p className="text-sm text-gray-500 mt-1">Track your daily habits</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-primary-600">{todayCalories}</p>
            <p className="text-xs text-gray-400">kcal today</p>
          </div>
        </div>
      </motion.header>

      {/* Tabs */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex gap-1 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all',
              activeTab === tab.id
                ? 'bg-primary-500 text-white shadow-lg shadow-primary-500/25'
                : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
            )}
          >
            {tab.icon}
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
      </motion.div>

      {/* Quick Tab - Show Quick Tap Patterns */}
      {activeTab === 'quick' && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">Quick Tap</h2>
            <span className="text-xs text-gray-400">Frequent entries</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {quickTapItems.map((item) => (
              <button
                key={item.id}
                className="flex items-center gap-2 p-3 rounded-xl bg-white border border-gray-100 hover:border-primary-200 hover:bg-primary-50 transition-colors text-left"
              >
                <span className="text-xl">{item.label.split(' ')[0]}</span>
                <span className="text-sm font-medium text-gray-700 truncate">
                  {item.label.split(' ').slice(1).join(' ')}
                </span>
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {/* Natural Language Input */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card variant="gradient" className="overflow-hidden">
          <div className="flex items-center gap-3">
            <div className="flex-1 relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type naturally: 'Had 2 rotis with dal for lunch'"
                className="w-full px-4 py-3 rounded-xl bg-white/80 backdrop-blur text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
              />
            </div>
            <button className="p-3 rounded-xl bg-white/80 backdrop-blur text-gray-500 hover:text-primary-600 transition-colors">
              <Mic className="w-5 h-5" />
            </button>
            <button className="p-3 rounded-xl bg-white/80 backdrop-blur text-gray-500 hover:text-primary-600 transition-colors">
              <Camera className="w-5 h-5" />
            </button>
          </div>
        </Card>
      </motion.div>

      {/* Today's Entries */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-700">Today's Log</h2>
          <span className="text-xs text-gray-400">{filteredEntries.length} entries</span>
        </div>

        <AnimatePresence mode="popLayout">
          {filteredEntries.map((entry, index) => (
            <EntryCard key={entry.id} entry={entry} index={index} />
          ))}
        </AnimatePresence>

        {filteredEntries.length === 0 && (
          <div className="text-center py-12">
            <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gray-100 flex items-center justify-center">
              <Plus className="w-8 h-8 text-gray-300" />
            </div>
            <p className="text-gray-500">No entries yet</p>
            <p className="text-sm text-gray-400 mt-1">Start logging your day!</p>
          </div>
        )}
      </motion.div>
    </div>
  )
}

interface EntryCardProps {
  entry: DiaryEntry
  index: number
}

function EntryCard({ entry, index }: EntryCardProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ delay: index * 0.05 }}
    >
      <Card padding="sm" hover className="cursor-pointer">
        <div className="flex items-center gap-3">
          {/* Icon */}
          <div className="w-12 h-12 rounded-xl bg-gray-50 flex items-center justify-center text-2xl shrink-0">
            {entry.icon}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-medium text-gray-900">{entry.title}</h3>
                {entry.description && (
                  <p className="text-sm text-gray-500 mt-0.5">{entry.description}</p>
                )}
              </div>
              {entry.calories && (
                <span className="text-sm font-semibold text-primary-600">
                  {entry.calories} kcal
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-1">{entry.time}</p>
          </div>

          <ChevronRight className="w-5 h-5 text-gray-300 shrink-0" />
        </div>
      </Card>
    </motion.div>
  )
}
