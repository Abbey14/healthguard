import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

interface ProgressRingProps {
  value: number
  max?: number
  size?: 'sm' | 'md' | 'lg' | 'xl'
  strokeWidth?: number
  gradient?: 'primary' | 'cardio' | 'recovery' | 'fitness' | 'stress' | 'body' | 'custom'
  customGradient?: [string, string]
  showValue?: boolean
  valuePrefix?: string
  valueSuffix?: string
  animated?: boolean
  className?: string
}

const sizes = {
  sm: { ring: 48, text: 'text-xs' },
  md: { ring: 64, text: 'text-sm' },
  lg: { ring: 80, text: 'text-base' },
  xl: { ring: 96, text: 'text-lg' },
}

const gradients = {
  primary: ['#0d9488', '#3b82f6'],
  cardio: ['#e11d48', '#f97316'],
  recovery: ['#7c3aed', '#a855f7'],
  fitness: ['#10b981', '#22c55e'],
  stress: ['#f59e0b', '#fbbf24'],
  body: ['#3b82f6', '#6366f1'],
}

export function ProgressRing({
  value,
  max = 100,
  size = 'md',
  strokeWidth = 6,
  gradient = 'primary',
  customGradient,
  showValue = true,
  valuePrefix = '',
  valueSuffix = '',
  animated = true,
  className,
}: ProgressRingProps) {
  const { ring: ringSize, text } = sizes[size]
  const radius = (ringSize - strokeWidth) / 2
  const circumference = radius * 2 * Math.PI
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100)
  const strokeDashoffset = circumference - (percentage / 100) * circumference

  const gradientColors = customGradient || gradients[gradient]
  const gradientId = `ring-gradient-${gradient}-${Math.random().toString(36).substr(2, 9)}`

  return (
    <div className={cn('relative inline-flex items-center justify-center', className)}>
      <svg
        width={ringSize}
        height={ringSize}
        className="-rotate-90 transform"
      >
        {/* Gradient definition */}
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={gradientColors[0]} />
            <stop offset="100%" stopColor={gradientColors[1]} />
          </linearGradient>
        </defs>

        {/* Background circle */}
        <circle
          cx={ringSize / 2}
          cy={ringSize / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-gray-100"
        />

        {/* Progress circle */}
        <motion.circle
          cx={ringSize / 2}
          cy={ringSize / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={animated ? { strokeDashoffset: circumference } : false}
          animate={{ strokeDashoffset }}
          transition={{
            duration: 1,
            ease: 'easeOut',
            delay: 0.2,
          }}
        />
      </svg>

      {/* Value display */}
      {showValue && (
        <div className={cn('absolute inset-0 flex flex-col items-center justify-center', text)}>
          <span className="font-display font-bold text-gray-900">
            {valuePrefix}{Math.round(value)}{valueSuffix}
          </span>
        </div>
      )}
    </div>
  )
}
