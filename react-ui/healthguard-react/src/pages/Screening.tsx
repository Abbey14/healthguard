import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Calendar, 
  Clock, 
  CheckCircle2,
  AlertCircle,
  Filter,
  ChevronRight,
  Bell,
  FileText,
  Search
} from 'lucide-react'
import { Card, Button, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

type ScreeningStatus = 'pending' | 'scheduled' | 'completed' | 'overdue'
type ScreeningTier = 1 | 2 | 3

interface ScreeningTest {
  id: string
  name: string
  description: string
  category: string
  status: ScreeningStatus
  tier: ScreeningTier
  dueDate?: string
  lastDone?: string
  frequency: string
  importance: 'essential' | 'recommended' | 'optional'
}

const mockScreenings: ScreeningTest[] = [
  {
    id: '1',
    name: 'Complete Blood Count (CBC)',
    description: 'Comprehensive blood cell analysis',
    category: 'Hematology',
    status: 'completed',
    tier: 1,
    lastDone: '2026-02-15',
    frequency: 'Yearly',
    importance: 'essential',
  },
  {
    id: '2',
    name: 'Lipid Profile',
    description: 'Cholesterol and triglycerides',
    category: 'Cardiovascular',
    status: 'completed',
    tier: 1,
    lastDone: '2026-02-15',
    frequency: 'Yearly',
    importance: 'essential',
  },
  {
    id: '3',
    name: 'Fasting Blood Sugar',
    description: 'Glucose metabolism assessment',
    category: 'Metabolism',
    status: 'pending',
    tier: 1,
    dueDate: '2026-03-01',
    frequency: 'Yearly',
    importance: 'essential',
  },
  {
    id: '4',
    name: 'Thyroid Panel (TSH, T3, T4)',
    description: 'Thyroid function test',
    category: 'Endocrine',
    status: 'scheduled',
    tier: 2,
    dueDate: '2026-02-25',
    frequency: 'Every 2 years',
    importance: 'recommended',
  },
  {
    id: '5',
    name: 'Vitamin D',
    description: '25-hydroxyvitamin D level',
    category: 'Vitamins',
    status: 'completed',
    tier: 2,
    lastDone: '2026-02-15',
    frequency: 'Yearly',
    importance: 'recommended',
  },
  {
    id: '6',
    name: 'Vitamin B12',
    description: 'Cobalamin level',
    category: 'Vitamins',
    status: 'completed',
    tier: 2,
    lastDone: '2026-02-15',
    frequency: 'Yearly',
    importance: 'recommended',
  },
  {
    id: '7',
    name: 'HbA1c',
    description: '3-month average blood sugar',
    category: 'Metabolism',
    status: 'pending',
    tier: 2,
    dueDate: '2026-03-15',
    frequency: 'Yearly',
    importance: 'recommended',
  },
  {
    id: '8',
    name: 'Liver Function Test',
    description: 'AST, ALT, Bilirubin, etc.',
    category: 'Liver',
    status: 'overdue',
    tier: 1,
    dueDate: '2026-01-15',
    frequency: 'Yearly',
    importance: 'essential',
  },
  {
    id: '9',
    name: 'Kidney Function Test',
    description: 'Creatinine, BUN, eGFR',
    category: 'Kidney',
    status: 'pending',
    tier: 1,
    dueDate: '2026-04-01',
    frequency: 'Yearly',
    importance: 'essential',
  },
  {
    id: '10',
    name: 'ECG',
    description: 'Heart rhythm analysis',
    category: 'Cardiovascular',
    status: 'pending',
    tier: 3,
    dueDate: '2026-06-01',
    frequency: 'Every 2 years',
    importance: 'optional',
  },
]

const statusConfig = {
  pending: { icon: Clock, color: 'text-gray-500', bg: 'bg-gray-100', label: 'Pending' },
  scheduled: { icon: Bell, color: 'text-primary-600', bg: 'bg-primary-50', label: 'Scheduled' },
  completed: { icon: CheckCircle2, color: 'text-success-600', bg: 'bg-success-50', label: 'Completed' },
  overdue: { icon: AlertCircle, color: 'text-danger-600', bg: 'bg-danger-50', label: 'Overdue' },
}

const tierConfig = {
  1: { label: 'Essential', color: 'bg-primary-100 text-primary-700' },
  2: { label: 'Recommended', color: 'bg-warning-100 text-warning-700' },
  3: { label: 'Optional', color: 'bg-gray-100 text-gray-600' },
}

export function Screening() {
  const [activeFilter, setActiveFilter] = useState<'all' | ScreeningStatus>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const filteredScreenings = mockScreenings.filter(test => {
    const matchesFilter = activeFilter === 'all' || test.status === activeFilter
    const matchesSearch = test.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          test.category.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesFilter && matchesSearch
  })

  const completedCount = mockScreenings.filter(t => t.status === 'completed').length
  const overdueCount = mockScreenings.filter(t => t.status === 'overdue').length

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Screening Tests</h1>
        <p className="text-sm text-gray-500 mt-1">Preventive health recommendations</p>
      </motion.header>

      {/* Summary Cards */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="grid grid-cols-3 gap-3"
      >
        <Card padding="sm" className="text-center">
          <p className="text-2xl font-bold text-success-600">{completedCount}</p>
          <p className="text-xs text-gray-500 mt-0.5">Completed</p>
        </Card>
        <Card padding="sm" className="text-center">
          <p className="text-2xl font-bold text-primary-600">{mockScreenings.filter(t => t.status === 'pending' || t.status === 'scheduled').length}</p>
          <p className="text-xs text-gray-500 mt-0.5">Pending</p>
        </Card>
        <Card padding="sm" className={cn('text-center', overdueCount > 0 && 'bg-danger-50')}>
          <p className={cn('text-2xl font-bold', overdueCount > 0 ? 'text-danger-600' : 'text-gray-400')}>
            {overdueCount}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">Overdue</p>
        </Card>
      </motion.div>

      {/* Search */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search tests..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-gray-100 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
          />
        </div>
      </motion.div>

      {/* Status Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide"
      >
        {['all', 'pending', 'scheduled', 'completed', 'overdue'].map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter as 'all' | ScreeningStatus)}
            className={cn(
              'px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all capitalize',
              activeFilter === filter
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 border border-gray-100'
            )}
          >
            {filter === 'all' ? 'All' : filter}
          </button>
        ))}
      </motion.div>

      {/* Screening List */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="space-y-3"
      >
        <AnimatePresence mode="popLayout">
          {filteredScreenings.map((test, index) => (
            <ScreeningCard key={test.id} test={test} index={index} />
          ))}
        </AnimatePresence>

        {filteredScreenings.length === 0 && (
          <div className="text-center py-12">
            <Filter className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">No tests found</p>
            <p className="text-sm text-gray-400 mt-1">Try a different filter</p>
          </div>
        )}
      </motion.div>
    </div>
  )
}

interface ScreeningCardProps {
  test: ScreeningTest
  index: number
}

function ScreeningCard({ test, index }: ScreeningCardProps) {
  const status = statusConfig[test.status]
  const tier = tierConfig[test.tier]
  const StatusIcon = status.icon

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
        className={cn(
          'cursor-pointer',
          test.status === 'overdue' && 'border-danger-200 bg-danger-50/30'
        )}
      >
        <div className="flex items-start gap-3">
          {/* Status Icon */}
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', status.bg)}>
            <StatusIcon className={cn('w-5 h-5', status.color)} />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-medium text-gray-900">{test.name}</h4>
                <p className="text-sm text-gray-500 mt-0.5">{test.description}</p>
              </div>
              <Badge variant="default" size="sm">{test.category}</Badge>
            </div>

            {/* Meta Info */}
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-medium', tier.color)}>
                {tier.label}
              </span>
              <span className="text-xs text-gray-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {test.frequency}
              </span>
              {test.lastDone && (
                <span className="text-xs text-gray-400">
                  Last: {new Date(test.lastDone).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </span>
              )}
              {test.dueDate && test.status !== 'completed' && (
                <span className={cn(
                  'text-xs flex items-center gap-1',
                  test.status === 'overdue' ? 'text-danger-600 font-medium' : 'text-gray-400'
                )}>
                  <Calendar className="w-3.5 h-3.5" />
                  Due: {new Date(test.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </span>
              )}
            </div>
          </div>

          <ChevronRight className="w-5 h-5 text-gray-300 shrink-0" />
        </div>
      </Card>
    </motion.div>
  )
}
