import { motion } from 'framer-motion'
import { ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'
import type { PillarDetail } from '@/types'

interface HealthPillarsProps {
  pillars: PillarDetail[]
  overallScore: number
  isLoading?: boolean
}

const pillarGradients = {
  cardiovascular: 'cardio',
  recovery: 'recovery',
  fitness: 'fitness',
  stress: 'stress',
  body: 'body',
} as const

const pillarEmojis = {
  cardiovascular: '❤️',
  recovery: '💜',
  fitness: '💚',
  stress: '🧡',
  body: '💙',
}

export function HealthPillars({ pillars, overallScore, isLoading }: HealthPillarsProps) {
  if (isLoading) {
    return <HealthPillarsSkeleton />
  }

  return (
    <div className="space-y-4">
      {/* Overall Score */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-4 p-4 rounded-2xl glass"
      >
        <ProgressRing
          value={overallScore}
          size="xl"
          strokeWidth={8}
          gradient="primary"
          animated
        />
        <div className="flex-1">
          <p className="text-sm text-gray-500 mb-0.5">Overall Health Score</p>
          <p className="font-display text-2xl font-bold text-gray-900">
            {overallScore >= 85 ? 'Excellent' : overallScore >= 70 ? 'Good' : overallScore >= 55 ? 'Fair' : 'Needs Attention'}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Based on 5 health pillars
          </p>
        </div>
      </motion.div>

      {/* Pillar Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {pillars.map((pillar, index) => (
          <PillarCard
            key={pillar.name}
            pillar={pillar}
            index={index}
          />
        ))}
      </div>
    </div>
  )
}

interface PillarCardProps {
  pillar: PillarDetail
  index: number
}

function PillarCard({ pillar, index }: PillarCardProps) {
  const gradientKey = pillarGradients[pillar.name.toLowerCase().replace(/[^a-z]/g, '') as keyof typeof pillarGradients] || 'primary'
  const emoji = pillarEmojis[pillar.name.toLowerCase().replace(/[^a-z]/g, '') as keyof typeof pillarEmojis] || '💪'

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: index * 0.1 + 0.2 }}
      whileHover={{ y: -2, transition: { duration: 0.2 } }}
      className={cn(
        'relative p-4 rounded-2xl cursor-pointer transition-shadow',
        'shadow-soft hover:shadow-medium',
        `gradient-${gradientKey}`
      )}
    >
      {/* Glass overlay */}
      <div className="absolute inset-0 bg-white/60 backdrop-blur-sm rounded-2xl" />
      
      {/* Content */}
      <div className="relative flex flex-col items-center text-center">
        <span className="text-2xl mb-2">{emoji}</span>
        <ProgressRing
          value={pillar.percentage}
          size="md"
          strokeWidth={5}
          gradient={gradientKey}
          valueSuffix="%"
          animated
        />
        <p className="mt-2 text-xs font-medium text-gray-700">
          {pillar.name.split(' ')[0]}
        </p>
        <p className={cn(
          'text-xs font-semibold mt-0.5',
          pillar.status === 'excellent' && 'text-success-600',
          pillar.status === 'good' && 'text-success-500',
          pillar.status === 'fair' && 'text-warning-600',
          pillar.status === 'poor' && 'text-danger-600',
        )}>
          {pillar.status.charAt(0).toUpperCase() + pillar.status.slice(1)}
        </p>
      </div>
    </motion.div>
  )
}

function HealthPillarsSkeleton() {
  return (
    <div className="space-y-4">
      {/* Overall Score Skeleton */}
      <div className="flex items-center gap-4 p-4 rounded-2xl bg-white/50">
        <div className="w-24 h-24 rounded-full animate-shimmer" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-24 rounded animate-shimmer" />
          <div className="h-6 w-32 rounded animate-shimmer" />
          <div className="h-3 w-20 rounded animate-shimmer" />
        </div>
      </div>

      {/* Pillar Cards Skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[...Array(5)].map((_, i) => (
          <div
            key={i}
            className="p-4 rounded-2xl bg-white/50 space-y-3"
          >
            <div className="w-8 h-8 mx-auto rounded-full animate-shimmer" />
            <div className="w-16 h-16 mx-auto rounded-full animate-shimmer" />
            <div className="h-3 w-16 mx-auto rounded animate-shimmer" />
            <div className="h-3 w-12 mx-auto rounded animate-shimmer" />
          </div>
        ))}
      </div>
    </div>
  )
}
