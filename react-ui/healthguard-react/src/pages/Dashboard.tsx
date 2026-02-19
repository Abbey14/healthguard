import { motion } from 'framer-motion'
import { Plus, Upload, MessageCircle, Pill } from 'lucide-react'
import { HealthPillars } from '@/components/HealthPillars'
import { AIInsights } from '@/components/AIInsights'
import { Button } from '@/components/ui'
import { useAuthStore } from '@/stores/authStore'
import { useProfileStore } from '@/stores/profileStore'
import { getGreeting, todayIST } from '@/lib/utils'
import type { PillarDetail, HealthInsight } from '@/types'

// Mock data for demonstration
const mockPillars: PillarDetail[] = [
  {
    name: 'Cardiovascular',
    emoji: '❤️',
    score: 82,
    maxScore: 100,
    percentage: 82,
    status: 'good',
    trend: 'up',
    gradient: 'cardio',
  },
  {
    name: 'Recovery',
    emoji: '💜',
    score: 75,
    maxScore: 100,
    percentage: 75,
    status: 'good',
    trend: 'stable',
    gradient: 'recovery',
  },
  {
    name: 'Fitness',
    emoji: '💚',
    score: 68,
    maxScore: 100,
    percentage: 68,
    status: 'fair',
    trend: 'up',
    gradient: 'fitness',
  },
  {
    name: 'Stress',
    emoji: '🧡',
    score: 55,
    maxScore: 100,
    percentage: 55,
    status: 'fair',
    trend: 'down',
    gradient: 'stress',
  },
  {
    name: 'Body',
    emoji: '💙',
    score: 70,
    maxScore: 100,
    percentage: 70,
    status: 'good',
    trend: 'stable',
    gradient: 'body',
  },
]

const mockInsights: HealthInsight[] = [
  {
    id: '1',
    title: 'Vitamin D levels improving',
    description: 'Your Vitamin D has increased by 15% since last month. Keep up the supplementation!',
    severity: 'info',
    category: 'nutrition',
    actionable: false,
    created_at: new Date().toISOString(),
  },
  {
    id: '2',
    title: 'Consider increasing fiber intake',
    description: 'Based on your diary patterns, you\'re averaging 12g fiber daily. Target is 25-30g for optimal gut health.',
    severity: 'warning',
    category: 'nutrition',
    actionable: true,
    action_text: 'View fiber-rich foods',
    action_url: '/diary',
    created_at: new Date().toISOString(),
  },
  {
    id: '3',
    title: 'Sleep quality declining',
    description: 'Your average sleep duration has dropped to 5.5 hours this week. This may impact your recovery pillar.',
    severity: 'warning',
    category: 'lifestyle',
    actionable: true,
    action_text: 'View sleep tips',
    action_url: '/insights',
    created_at: new Date().toISOString(),
  },
]

const quickActions = [
  { icon: Upload, label: 'Upload Report', color: 'bg-blue-500' },
  { icon: MessageCircle, label: 'Ask Doctor', color: 'bg-emerald-500' },
  { icon: Pill, label: 'Log Meds', color: 'bg-purple-500' },
]

export function Dashboard() {
  const { user } = useAuthStore()
  const { activeProfile } = useProfileStore()
  
  const userName = activeProfile?.name || user?.email?.split('@')[0] || 'there'
  const greeting = getGreeting()
  const today = todayIST()

  // Calculate overall score from pillars
  const overallScore = Math.round(
    mockPillars.reduce((sum, p) => sum + p.score, 0) / mockPillars.length
  )

  return (
    <div className="space-y-6 pb-4">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-1"
      >
        <p className="text-xs text-gray-400 font-medium">{formatDate(today)}</p>
        <h1 className="font-display text-2xl font-bold text-gray-900">
          {greeting}, <span className="text-primary-600">{userName.split(' ')[0]}</span>
        </h1>
      </motion.header>

      {/* Health Pillars Section */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <HealthPillars 
          pillars={mockPillars} 
          overallScore={overallScore}
        />
      </motion.section>

      {/* Quick Actions */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
          {quickActions.map((action, index) => (
            <motion.button
              key={action.label}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.25 + index * 0.05 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white shadow-soft border border-gray-100 whitespace-nowrap"
            >
              <div className={`w-8 h-8 rounded-lg ${action.color} flex items-center justify-center`}>
                <action.icon className="w-4 h-4 text-white" />
              </div>
              <span className="text-sm font-medium text-gray-700">{action.label}</span>
            </motion.button>
          ))}
        </div>
      </motion.section>

      {/* AI Insights */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <AIInsights insights={mockInsights} />
      </motion.section>

      {/* Floating Action Button - Mobile Only */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.5, type: 'spring', stiffness: 300 }}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        className="fixed right-4 bottom-24 lg:hidden w-14 h-14 rounded-full gradient-primary shadow-elevated flex items-center justify-center z-40"
      >
        <Plus className="w-6 h-6 text-white" />
      </motion.button>
    </div>
  )
}

// Helper function
function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  })
}
