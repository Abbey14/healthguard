import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Trophy, 
  Star, 
  Flame, 
  Target, 
  Heart, 
  Upload,
  Calendar,
  Activity,
  Pill,
  Sparkles,
  Lock,
  CheckCircle2
} from 'lucide-react'
import { Card, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

interface Achievement {
  id: string
  title: string
  description: string
  icon: React.ReactNode
  category: 'health' | 'streak' | 'activity' | 'engagement' | 'special'
  earned: boolean
  earnedAt?: string
  progress: number
  target: number
  points: number
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary'
}

const mockAchievements: Achievement[] = [
  {
    id: '1',
    title: 'First Steps',
    description: 'Upload your first medical record',
    icon: <Upload className="w-6 h-6" />,
    category: 'engagement',
    earned: true,
    earnedAt: '2025-06-15',
    progress: 1,
    target: 1,
    points: 10,
    rarity: 'common',
  },
  {
    id: '2',
    title: 'Health Guardian',
    description: 'Complete your health profile',
    icon: <Heart className="w-6 h-6" />,
    category: 'health',
    earned: true,
    earnedAt: '2025-06-16',
    progress: 1,
    target: 1,
    points: 25,
    rarity: 'common',
  },
  {
    id: '3',
    title: 'Week Warrior',
    description: 'Maintain a 7-day diary streak',
    icon: <Flame className="w-6 h-6" />,
    category: 'streak',
    earned: true,
    earnedAt: '2026-02-10',
    progress: 7,
    target: 7,
    points: 50,
    rarity: 'uncommon',
  },
  {
    id: '4',
    title: 'Diagnosis Master',
    description: 'Complete 5 AI diagnoses',
    icon: <Target className="w-6 h-6" />,
    category: 'activity',
    earned: false,
    progress: 3,
    target: 5,
    points: 75,
    rarity: 'uncommon',
  },
  {
    id: '5',
    title: 'Medication Champion',
    description: 'Maintain 90% adherence for 30 days',
    icon: <Pill className="w-6 h-6" />,
    category: 'health',
    earned: false,
    progress: 22,
    target: 30,
    points: 100,
    rarity: 'rare',
  },
  {
    id: '6',
    title: 'Month Marathon',
    description: 'Maintain a 30-day diary streak',
    icon: <Calendar className="w-6 h-6" />,
    category: 'streak',
    earned: false,
    progress: 12,
    target: 30,
    points: 150,
    rarity: 'rare',
  },
  {
    id: '7',
    title: 'Data Enthusiast',
    description: 'Upload 10 medical records',
    icon: <Upload className="w-6 h-6" />,
    category: 'engagement',
    earned: true,
    earnedAt: '2026-01-20',
    progress: 10,
    target: 10,
    points: 30,
    rarity: 'uncommon',
  },
  {
    id: '8',
    title: 'Active Lifestyle',
    description: 'Log 50 exercise sessions',
    icon: <Activity className="w-6 h-6" />,
    category: 'activity',
    earned: false,
    progress: 35,
    target: 50,
    points: 80,
    rarity: 'uncommon',
  },
  {
    id: '9',
    title: 'Century Club',
    description: 'Maintain 100 days of activity',
    icon: <Star className="w-6 h-6" />,
    category: 'special',
    earned: false,
    progress: 45,
    target: 100,
    points: 500,
    rarity: 'legendary',
  },
  {
    id: '10',
    title: 'AI Explorer',
    description: 'Use all AI features at least once',
    icon: <Sparkles className="w-6 h-6" />,
    category: 'engagement',
    earned: false,
    progress: 4,
    target: 8,
    points: 200,
    rarity: 'rare',
  },
]

const rarityConfig = {
  common: { color: 'bg-gray-100 text-gray-600', border: 'border-gray-200', glow: '' },
  uncommon: { color: 'bg-green-100 text-green-600', border: 'border-green-200', glow: 'shadow-green-100' },
  rare: { color: 'bg-blue-100 text-blue-600', border: 'border-blue-200', glow: 'shadow-blue-100' },
  legendary: { color: 'bg-amber-100 text-amber-600', border: 'border-amber-300', glow: 'shadow-amber-200 shadow-lg' },
}

const categoryIcons = {
  health: Heart,
  streak: Flame,
  activity: Activity,
  engagement: Upload,
  special: Trophy,
}

export function Achievements() {
  const [activeFilter, setActiveFilter] = useState<'all' | 'earned' | 'locked'>('all')

  const filteredAchievements = mockAchievements.filter(ach => {
    if (activeFilter === 'earned') return ach.earned
    if (activeFilter === 'locked') return !ach.earned
    return true
  })

  const earnedCount = mockAchievements.filter(a => a.earned).length
  const totalPoints = mockAchievements.filter(a => a.earned).reduce((sum, a) => sum + a.points, 0)

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Achievements</h1>
        <p className="text-sm text-gray-500 mt-1">Your health milestones</p>
      </motion.header>

      {/* Stats Cards */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="grid grid-cols-3 gap-3"
      >
        <Card padding="sm" className="text-center">
          <div className="w-10 h-10 mx-auto rounded-xl bg-amber-100 flex items-center justify-center mb-2">
            <Trophy className="w-5 h-5 text-amber-600" />
          </div>
          <p className="text-xl font-bold text-gray-900">{earnedCount}</p>
          <p className="text-xs text-gray-500">Earned</p>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="w-10 h-10 mx-auto rounded-xl bg-purple-100 flex items-center justify-center mb-2">
            <Star className="w-5 h-5 text-purple-600" />
          </div>
          <p className="text-xl font-bold text-gray-900">{totalPoints}</p>
          <p className="text-xs text-gray-500">Points</p>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="w-10 h-10 mx-auto rounded-xl bg-blue-100 flex items-center justify-center mb-2">
            <Target className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-xl font-bold text-gray-900">{mockAchievements.length - earnedCount}</p>
          <p className="text-xs text-gray-500">Locked</p>
        </Card>
      </motion.div>

      {/* Level Progress */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card variant="gradient">
          <div className="flex items-center gap-4">
            <ProgressRing
              value={(totalPoints % 500)}
              max={500}
              size="lg"
              gradient="primary"
            />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-gray-900">Level {Math.floor(totalPoints / 500) + 1}</h3>
                <Badge variant="primary" size="sm">Health Champion</Badge>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                {totalPoints % 500} / 500 XP to next level
              </p>
              <div className="w-full h-2 bg-gray-200 rounded-full mt-2 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${(totalPoints % 500) / 5}%` }}
                  transition={{ duration: 1, delay: 0.5 }}
                  className="h-full gradient-primary rounded-full"
                />
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="flex gap-2"
      >
        {(['all', 'earned', 'locked'] as const).map((filter) => (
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
            {filter === 'all' ? 'All' : filter} 
            {filter === 'all' && ` (${mockAchievements.length})`}
            {filter === 'earned' && ` (${earnedCount})`}
            {filter === 'locked' && ` (${mockAchievements.length - earnedCount})`}
          </button>
        ))}
      </motion.div>

      {/* Achievements Grid */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="grid grid-cols-2 sm:grid-cols-3 gap-3"
      >
        <AnimatePresence mode="popLayout">
          {filteredAchievements.map((achievement, index) => (
            <AchievementCard key={achievement.id} achievement={achievement} index={index} />
          ))}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}

interface AchievementCardProps {
  achievement: Achievement
  index: number
}

function AchievementCard({ achievement: ach, index }: AchievementCardProps) {
  const rarity = rarityConfig[ach.rarity]

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ delay: index * 0.05 }}
    >
      <Card 
        padding="sm" 
        className={cn(
          'relative text-center transition-all',
          ach.earned ? '' : 'opacity-50 grayscale',
          ach.earned && ach.rarity === 'legendary' && 'animate-float'
        )}
      >
        {/* Lock overlay for unearned */}
        {!ach.earned && (
          <div className="absolute top-2 right-2">
            <Lock className="w-4 h-4 text-gray-400" />
          </div>
        )}

        {/* Earned badge */}
        {ach.earned && (
          <div className="absolute top-2 right-2">
            <CheckCircle2 className="w-5 h-5 text-success-500" />
          </div>
        )}

        {/* Icon */}
        <div className={cn(
          'w-14 h-14 mx-auto rounded-2xl flex items-center justify-center mb-3',
          rarity.color,
          ach.earned && rarity.glow
        )}>
          {ach.icon}
        </div>

        {/* Title */}
        <h4 className="font-semibold text-gray-900 text-sm">{ach.title}</h4>
        <p className="text-xs text-gray-500 mt-1 line-clamp-2">{ach.description}</p>

        {/* Progress (for locked) */}
        {!ach.earned && (
          <div className="mt-3">
            <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div 
                className="h-full bg-primary-400 rounded-full transition-all"
                style={{ width: `${(ach.progress / ach.target) * 100}%` }}
              />
            </div>
            <p className="text-[10px] text-gray-400 mt-1">
              {ach.progress} / {ach.target}
            </p>
          </div>
        )}

        {/* Points */}
        <div className="mt-3">
          <span className={cn(
            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold',
            rarity.color
          )}>
            <Star className="w-3 h-3" />
            {ach.points} XP
          </span>
        </div>
      </Card>
    </motion.div>
  )
}
