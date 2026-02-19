import { motion } from 'framer-motion'
import { Sparkles, TrendingUp, AlertTriangle, Info, ChevronRight } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'
import type { HealthInsight } from '@/types'

interface AIInsightsProps {
  insights: HealthInsight[]
  isLoading?: boolean
}

const severityConfig = {
  info: {
    icon: Info,
    color: 'text-primary-500',
    bg: 'bg-primary-50',
    border: 'border-primary-100',
  },
  warning: {
    icon: AlertTriangle,
    color: 'text-warning-500',
    bg: 'bg-warning-50',
    border: 'border-warning-100',
  },
  urgent: {
    icon: TrendingUp,
    color: 'text-danger-500',
    bg: 'bg-danger-50',
    border: 'border-danger-100',
  },
}

export function AIInsights({ insights, isLoading }: AIInsightsProps) {
  if (isLoading) {
    return <AIInsightsSkeleton />
  }

  return (
    <Card variant="glass" hover>
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <CardTitle>AI Health Insights</CardTitle>
        </div>
        <Badge variant="info" size="sm">
          <span className="animate-pulse-ring">✨</span>
          AI Generated
        </Badge>
      </CardHeader>

      <CardContent className="space-y-3">
        {insights.length === 0 ? (
          <div className="text-center py-6 text-gray-400">
            <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No insights available yet</p>
            <p className="text-xs mt-1">Upload a health report to get personalized insights</p>
          </div>
        ) : (
          insights.slice(0, 3).map((insight, index) => (
            <InsightCard key={insight.id} insight={insight} index={index} />
          ))
        )}

        {insights.length > 3 && (
          <motion.button
            whileHover={{ x: 4 }}
            className="w-full flex items-center justify-center gap-1 text-sm text-primary-600 font-medium py-2 hover:text-primary-700 transition-colors"
          >
            View all {insights.length} insights
            <ChevronRight className="w-4 h-4" />
          </motion.button>
        )}
      </CardContent>
    </Card>
  )
}

interface InsightCardProps {
  insight: HealthInsight
  index: number
}

function InsightCard({ insight, index }: InsightCardProps) {
  const config = severityConfig[insight.severity]
  const Icon = config.icon

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.1 }}
      className={cn(
        'flex items-start gap-3 p-3 rounded-xl border',
        config.bg,
        config.border
      )}
    >
      <div className={cn('mt-0.5', config.color)}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900">{insight.title}</p>
        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{insight.description}</p>
        {insight.actionable && insight.action_text && (
          <button className="mt-2 text-xs font-semibold text-primary-600 hover:text-primary-700 flex items-center gap-1">
            {insight.action_text}
            <ChevronRight className="w-3 h-3" />
          </button>
        )}
      </div>
    </motion.div>
  )
}

function AIInsightsSkeleton() {
  return (
    <Card variant="glass">
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg animate-shimmer" />
          <div className="h-5 w-32 rounded animate-shimmer" />
        </div>
        <div className="h-5 w-20 rounded-full animate-shimmer" />
      </CardHeader>
      <CardContent className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-gray-50">
            <div className="w-5 h-5 rounded animate-shimmer" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 rounded animate-shimmer" />
              <div className="h-3 w-full rounded animate-shimmer" />
              <div className="h-3 w-2/3 rounded animate-shimmer" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
