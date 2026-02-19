import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Sparkles, 
  TrendingUp, 
  TrendingDown, 
  Minus,
  Brain,
  Moon,
  Utensils,
  Activity,
  Heart,
  Target,
  ChevronRight,
  Filter,
  Lightbulb,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react'
import { Card, Button, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

type InsightCategory = 'nutrition' | 'sleep' | 'activity' | 'stress' | 'biomarkers' | 'medications'
type InsightSeverity = 'positive' | 'info' | 'warning' | 'urgent'

interface LifestyleInsight {
  id: string
  title: string
  description: string
  category: InsightCategory
  severity: InsightSeverity
  trend?: 'up' | 'down' | 'stable'
  trendValue?: string
  actionable: boolean
  actionText?: string
  createdAt: string
}

const mockInsights: LifestyleInsight[] = [
  {
    id: '1',
    title: 'Sleep Quality Improving',
    description: 'Your average sleep duration increased from 5.5h to 6.5h this week. Deep sleep percentage also improved by 12%.',
    category: 'sleep',
    severity: 'positive',
    trend: 'up',
    trendValue: '+18%',
    actionable: true,
    actionText: 'View sleep tips',
    createdAt: new Date().toISOString(),
  },
  {
    id: '2',
    title: 'Fiber Intake Below Target',
    description: "You're averaging 14g fiber daily against a target of 25-30g. This may affect gut health and cholesterol levels.",
    category: 'nutrition',
    severity: 'warning',
    trend: 'down',
    trendValue: '-8%',
    actionable: true,
    actionText: 'High-fiber food suggestions',
    createdAt: new Date().toISOString(),
  },
  {
    id: '3',
    title: 'Consistent Medication Adherence',
    description: "Great job! You've maintained 95% medication adherence over the past 2 weeks. This significantly improves treatment effectiveness.",
    category: 'medications',
    severity: 'positive',
    trend: 'up',
    trendValue: '+5%',
    actionable: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: '4',
    title: 'Vitamin D Trend Improving',
    description: 'Your Vitamin D levels have increased from 18 to 22 ng/mL over 6 weeks. Continue supplementation and sun exposure.',
    category: 'biomarkers',
    severity: 'positive',
    trend: 'up',
    trendValue: '+22%',
    actionable: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: '5',
    title: 'Stress Patterns Detected',
    description: 'Your diary logs indicate higher stress levels on weekdays, especially Monday-Wednesday. Consider incorporating short breaks.',
    category: 'stress',
    severity: 'info',
    trend: 'stable',
    actionable: true,
    actionText: 'Stress management tips',
    createdAt: new Date().toISOString(),
  },
  {
    id: '6',
    title: 'Step Count Declining',
    description: 'Average daily steps dropped from 6,200 to 4,800 this week. Regular movement is important for cardiovascular health.',
    category: 'activity',
    severity: 'warning',
    trend: 'down',
    trendValue: '-23%',
    actionable: true,
    actionText: 'Set step reminders',
    createdAt: new Date().toISOString(),
  },
  {
    id: '7',
    title: 'Hydration On Track',
    description: "You've met your daily water intake goal (2L) 5 out of 7 days this week. Keep it up!",
    category: 'nutrition',
    severity: 'positive',
    actionable: false,
    createdAt: new Date().toISOString(),
  },
]

const categoryConfig = {
  nutrition: { icon: Utensils, color: 'bg-green-100 text-green-600', label: 'Nutrition' },
  sleep: { icon: Moon, color: 'bg-indigo-100 text-indigo-600', label: 'Sleep' },
  activity: { icon: Activity, color: 'bg-orange-100 text-orange-600', label: 'Activity' },
  stress: { icon: Brain, color: 'bg-purple-100 text-purple-600', label: 'Stress' },
  biomarkers: { icon: Heart, color: 'bg-rose-100 text-rose-600', label: 'Biomarkers' },
  medications: { icon: Target, color: 'bg-blue-100 text-blue-600', label: 'Medications' },
}

const severityConfig = {
  positive: { icon: CheckCircle2, color: 'border-success-200 bg-success-50', badge: 'success' },
  info: { icon: Lightbulb, color: 'border-primary-200 bg-primary-50', badge: 'info' },
  warning: { icon: AlertTriangle, color: 'border-warning-200 bg-warning-50', badge: 'warning' },
  urgent: { icon: AlertTriangle, color: 'border-danger-200 bg-danger-50', badge: 'danger' },
}

const trendConfig = {
  up: { icon: TrendingUp, color: 'text-success-600' },
  down: { icon: TrendingDown, color: 'text-danger-600' },
  stable: { icon: Minus, color: 'text-gray-400' },
}

export function Insights() {
  const [activeCategory, setActiveCategory] = useState<InsightCategory | 'all'>('all')
  const [activeSeverity, setActiveSeverity] = useState<InsightSeverity | 'all'>('all')

  const filteredInsights = mockInsights.filter(insight => {
    const matchesCategory = activeCategory === 'all' || insight.category === activeCategory
    const matchesSeverity = activeSeverity === 'all' || insight.severity === activeSeverity
    return matchesCategory && matchesSeverity
  })

  const positiveCount = mockInsights.filter(i => i.severity === 'positive').length
  const warningCount = mockInsights.filter(i => i.severity === 'warning').length

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">AI Insights</h1>
        <p className="text-sm text-gray-500 mt-1">Personalized health intelligence</p>
      </motion.header>

      {/* Summary Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl gradient-primary flex items-center justify-center shrink-0">
              <Sparkles className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-gray-900">Your Health Summary</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                {positiveCount} positive trends • {warningCount} need attention
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Category Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="space-y-3"
      >
        <h2 className="text-sm font-semibold text-gray-700">Filter by Category</h2>
        <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
          <button
            onClick={() => setActiveCategory('all')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all',
              activeCategory === 'all'
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 border border-gray-100'
            )}
          >
            All
          </button>
          {(Object.keys(categoryConfig) as InsightCategory[]).map((cat) => {
            const config = categoryConfig[cat]
            const Icon = config.icon
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all',
                  activeCategory === cat
                    ? 'bg-primary-500 text-white'
                    : 'bg-white text-gray-600 border border-gray-100'
                )}
              >
                <Icon className="w-4 h-4" />
                {config.label}
              </button>
            )
          })}
        </div>
      </motion.div>

      {/* Insights List */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-700">Recent Insights</h2>
          <span className="text-xs text-gray-400">{filteredInsights.length} insights</span>
        </div>

        <AnimatePresence mode="popLayout">
          {filteredInsights.map((insight, index) => (
            <InsightCard key={insight.id} insight={insight} index={index} />
          ))}
        </AnimatePresence>

        {filteredInsights.length === 0 && (
          <div className="text-center py-12">
            <Filter className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">No insights found</p>
            <p className="text-sm text-gray-400 mt-1">Try a different filter</p>
          </div>
        )}
      </motion.div>
    </div>
  )
}

interface InsightCardProps {
  insight: LifestyleInsight
  index: number
}

function InsightCard({ insight, index }: InsightCardProps) {
  const category = categoryConfig[insight.category]
  const severity = severityConfig[insight.severity]
  const CategoryIcon = category.icon
  const TrendIcon = insight.trend ? trendConfig[insight.trend].icon : null

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ delay: index * 0.05 }}
    >
      <Card 
        padding="sm" 
        hover 
        className={cn('cursor-pointer border-l-4', severity.color)}
      >
        <div className="flex items-start gap-3">
          {/* Category Icon */}
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', category.color)}>
            <CategoryIcon className="w-5 h-5" />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-medium text-gray-900">{insight.title}</h4>
                  {insight.trend && TrendIcon && (
                    <span className={cn('flex items-center gap-0.5 text-xs font-medium', trendConfig[insight.trend].color)}>
                      <TrendIcon className="w-3.5 h-3.5" />
                      {insight.trendValue}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500 mt-1 leading-relaxed">{insight.description}</p>
              </div>
            </div>

            {/* Action */}
            {insight.actionable && insight.actionText && (
              <div className="mt-3">
                <Button size="sm" variant="ghost" icon={<ChevronRight className="w-4 h-4" />} iconPosition="right">
                  {insight.actionText}
                </Button>
              </div>
            )}
          </div>
        </div>
      </Card>
    </motion.div>
  )
}
