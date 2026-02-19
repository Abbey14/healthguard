import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

interface BadgeProps {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'outline'
  size?: 'sm' | 'md' | 'lg'
  children: React.ReactNode
  icon?: React.ReactNode
  pulse?: boolean
  className?: string
}

const variants = {
  default: 'bg-gray-100 text-gray-700 border-gray-200',
  success: 'bg-success-50 text-success-600 border-success-200',
  warning: 'bg-warning-50 text-warning-600 border-warning-200',
  danger: 'bg-danger-50 text-danger-600 border-danger-200',
  info: 'bg-primary-50 text-primary-600 border-primary-200',
  outline: 'bg-transparent border-gray-300 text-gray-600',
}

const sizes = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-xs',
  lg: 'px-3 py-1.5 text-sm',
}

export function Badge({
  variant = 'default',
  size = 'md',
  children,
  icon,
  pulse = false,
  className,
}: BadgeProps) {
  return (
    <motion.span
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={cn(
        'inline-flex items-center gap-1 font-medium rounded-full border',
        variants[variant],
        sizes[size],
        className
      )}
    >
      {icon && (
        <span className={cn(pulse && 'animate-pulse-ring')}>{icon}</span>
      )}
      {children}
    </motion.span>
  )
}

// Status-specific badges
interface StatusBadgeProps {
  status: 'excellent' | 'good' | 'fair' | 'poor' | 'critical' | 'normal' | 'high' | 'low'
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const statusConfig = {
  excellent: { variant: 'success' as const, label: 'Excellent', emoji: '✨' },
  good: { variant: 'success' as const, label: 'Good', emoji: '👍' },
  fair: { variant: 'warning' as const, label: 'Fair', emoji: '⚠️' },
  poor: { variant: 'danger' as const, label: 'Poor', emoji: '🔴' },
  critical: { variant: 'danger' as const, label: 'Critical', emoji: '🚨' },
  normal: { variant: 'success' as const, label: 'Normal', emoji: '✓' },
  high: { variant: 'warning' as const, label: 'High', emoji: '↑' },
  low: { variant: 'warning' as const, label: 'Low', emoji: '↓' },
}

export function StatusBadge({ status, size = 'md', className }: StatusBadgeProps) {
  const config = statusConfig[status]
  
  return (
    <Badge variant={config.variant} size={size} className={className}>
      <span>{config.emoji}</span>
      {config.label}
    </Badge>
  )
}
