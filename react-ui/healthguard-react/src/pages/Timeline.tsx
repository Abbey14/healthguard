import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Calendar,
  FileText,
  Stethoscope,
  Pill,
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Filter,
  ExternalLink
} from 'lucide-react'
import { Card, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

type EventType = 'lab' | 'diagnosis' | 'treatment' | 'screening' | 'medication' | 'lifestyle'

interface TimelineEvent {
  id: string
  type: EventType
  title: string
  description: string
  date: string
  status: 'completed' | 'ongoing' | 'pending' | 'attention'
  metadata?: Record<string, string>
}

const mockEvents: TimelineEvent[] = [
  {
    id: '1',
    type: 'lab',
    title: 'Blood Work - Comprehensive',
    description: 'Annual health checkup with full metabolic panel',
    date: '2026-02-18',
    status: 'completed',
    metadata: {
      'Lab': 'Metropolis Healthcare',
      'Tests': 'CBC, Lipid Profile, Liver, Kidney',
    },
  },
  {
    id: '2',
    type: 'diagnosis',
    title: 'Cardiology Consultation',
    description: 'Follow-up for elevated cholesterol levels',
    date: '2026-02-15',
    status: 'completed',
    metadata: {
      'Doctor': 'Dr. Rajesh Kumar',
      'Hospital': 'Apollo Hospital',
    },
  },
  {
    id: '3',
    type: 'medication',
    title: 'Started Atorvastatin 10mg',
    description: 'Cholesterol management therapy initiated',
    date: '2026-02-15',
    status: 'ongoing',
    metadata: {
      'Prescriber': 'Dr. Rajesh Kumar',
      'Duration': '3 months',
    },
  },
  {
    id: '4',
    type: 'screening',
    title: 'ECG Test',
    description: 'Routine cardiac screening',
    date: '2026-02-10',
    status: 'completed',
    metadata: {
      'Result': 'Normal',
      'Facility': 'Apollo Diagnostics',
    },
  },
  {
    id: '5',
    type: 'lifestyle',
    title: 'Started Exercise Program',
    description: '30-minute daily walking routine',
    date: '2026-02-01',
    status: 'ongoing',
    metadata: {
      'Goal': '10,000 steps daily',
      'Streak': '12 days',
    },
  },
  {
    id: '6',
    type: 'lab',
    title: 'HbA1c Test',
    description: 'Diabetes screening',
    date: '2026-01-20',
    status: 'attention',
    metadata: {
      'Result': '6.2%',
      'Status': 'Prediabetic range',
    },
  },
  {
    id: '7',
    type: 'treatment',
    title: 'Diet Plan - Low Carb',
    description: 'Customized meal plan for glucose management',
    date: '2026-01-15',
    status: 'ongoing',
    metadata: {
      'Nutritionist': 'Dr. Priya Sharma',
      'Duration': '6 months',
    },
  },
  {
    id: '8',
    type: 'diagnosis',
    title: 'Vitamin D Deficiency',
    description: 'Identified through routine blood work',
    date: '2026-01-10',
    status: 'ongoing',
    metadata: {
      'Level': '18 ng/mL',
      'Normal': '30-100 ng/mL',
    },
  },
  {
    id: '9',
    type: 'medication',
    title: 'Started Vitamin D3 60K',
    description: 'Weekly supplement for deficiency',
    date: '2026-01-10',
    status: 'ongoing',
    metadata: {
      'Duration': '8 weeks',
      'Next Test': 'March 2026',
    },
  },
  {
    id: '10',
    type: 'screening',
    title: 'Eye Examination',
    description: 'Annual vision checkup',
    date: '2025-12-20',
    status: 'completed',
    metadata: {
      'Result': 'Normal',
      'Vision': '20/20',
    },
  },
]

const typeConfig = {
  lab: { icon: Activity, color: 'bg-blue-100 text-blue-600', border: 'border-blue-200' },
  diagnosis: { icon: Stethoscope, color: 'bg-purple-100 text-purple-600', border: 'border-purple-200' },
  treatment: { icon: FileText, color: 'bg-green-100 text-green-600', border: 'border-green-200' },
  screening: { icon: CheckCircle2, color: 'bg-teal-100 text-teal-600', border: 'border-teal-200' },
  medication: { icon: Pill, color: 'bg-orange-100 text-orange-600', border: 'border-orange-200' },
  lifestyle: { icon: Activity, color: 'bg-pink-100 text-pink-600', border: 'border-pink-200' },
}

const statusConfig = {
  completed: { label: 'Completed', variant: 'success' as const },
  ongoing: { label: 'Ongoing', variant: 'info' as const },
  pending: { label: 'Pending', variant: 'warning' as const },
  attention: { label: 'Needs Attention', variant: 'danger' as const },
}

export function Timeline() {
  const [activeFilter, setActiveFilter] = useState<EventType | 'all'>('all')
  const [expandedEvents, setExpandedEvents] = useState<Set<string>>(new Set())

  const filteredEvents = mockEvents.filter(event => 
    activeFilter === 'all' || event.type === activeFilter
  )

  // Group events by month
  const groupedEvents = filteredEvents.reduce((acc, event) => {
    const month = new Date(event.date).toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long' 
    })
    if (!acc[month]) acc[month] = []
    acc[month].push(event)
    return acc
  }, {} as Record<string, TimelineEvent[]>)

  const toggleExpand = (id: string) => {
    setExpandedEvents(prev => {
      const newSet = new Set(prev)
      if (newSet.has(id)) {
        newSet.delete(id)
      } else {
        newSet.add(id)
      }
      return newSet
    })
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Health Timeline</h1>
        <p className="text-sm text-gray-500 mt-1">Your health journey chronologically</p>
      </motion.header>

      {/* Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="grid grid-cols-4 gap-3"
      >
        <Card padding="sm" className="text-center">
          <p className="text-2xl font-bold text-gray-900">
            {mockEvents.filter(e => e.type === 'lab').length}
          </p>
          <p className="text-xs text-gray-500">Lab Tests</p>
        </Card>
        <Card padding="sm" className="text-center">
          <p className="text-2xl font-bold text-gray-900">
            {mockEvents.filter(e => e.type === 'diagnosis').length}
          </p>
          <p className="text-xs text-gray-500">Diagnoses</p>
        </Card>
        <Card padding="sm" className="text-center">
          <p className="text-2xl font-bold text-gray-900">
            {mockEvents.filter(e => e.status === 'ongoing').length}
          </p>
          <p className="text-xs text-gray-500">Ongoing</p>
        </Card>
        <Card padding="sm" className="text-center">
          <p className="text-2xl font-bold text-gray-900">
            {mockEvents.filter(e => e.status === 'attention').length}
          </p>
          <p className="text-xs text-gray-500">Alerts</p>
        </Card>
      </motion.div>

      {/* Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        <Filter className="w-4 h-4 text-gray-400 flex-shrink-0" />
        {(['all', 'lab', 'diagnosis', 'treatment', 'screening', 'medication', 'lifestyle'] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-medium capitalize whitespace-nowrap transition-all',
              activeFilter === filter
                ? 'bg-primary-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            )}
          >
            {filter}
          </button>
        ))}
      </motion.div>

      {/* Timeline */}
      <div className="space-y-6">
        {Object.entries(groupedEvents).map(([month, events], monthIndex) => (
          <motion.div
            key={month}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + monthIndex * 0.1 }}
          >
            {/* Month Header */}
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-primary-600" />
              </div>
              <h3 className="font-semibold text-gray-900">{month}</h3>
              <div className="flex-1 h-px bg-gray-100" />
            </div>

            {/* Events */}
            <div className="space-y-3 pl-4 border-l-2 border-gray-100 ml-5">
              <AnimatePresence>
                {events.map((event, eventIndex) => {
                  const config = typeConfig[event.type]
                  const status = statusConfig[event.status]
                  const isExpanded = expandedEvents.has(event.id)
                  const Icon = config.icon

                  return (
                    <motion.div
                      key={event.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 10 }}
                      transition={{ delay: eventIndex * 0.05 }}
                      className="relative"
                    >
                      {/* Timeline dot */}
                      <div className="absolute -left-[21px] top-4 w-4 h-4 rounded-full border-2 border-white bg-gray-200" />
                      
                      <Card 
                        padding="sm"
                        className={cn(
                          'cursor-pointer transition-all',
                          event.status === 'attention' && 'border-l-4 border-l-danger-500'
                        )}
                        onClick={() => toggleExpand(event.id)}
                      >
                        <div className="flex items-start gap-3">
                          {/* Icon */}
                          <div className={cn(
                            'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0',
                            config.color
                          )}>
                            <Icon className="w-5 h-5" />
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h4 className="font-semibold text-gray-900">{event.title}</h4>
                                <p className="text-sm text-gray-500 mt-0.5">{event.description}</p>
                              </div>
                              <Badge variant={status.variant} size="sm">
                                {status.label}
                              </Badge>
                            </div>
                            <p className="text-xs text-gray-400 mt-2">{event.date}</p>
                          </div>

                          {/* Expand indicator */}
                          <ChevronDown className={cn(
                            'w-5 h-5 text-gray-400 transition-transform flex-shrink-0',
                            isExpanded && 'rotate-180'
                          )} />
                        </div>

                        {/* Expanded metadata */}
                        <AnimatePresence>
                          {isExpanded && event.metadata && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="mt-4 pt-4 border-t border-gray-100"
                            >
                              <div className="grid grid-cols-2 gap-3">
                                {Object.entries(event.metadata).map(([key, value]) => (
                                  <div key={key}>
                                    <p className="text-xs text-gray-400">{key}</p>
                                    <p className="text-sm font-medium text-gray-900">{value}</p>
                                  </div>
                                ))}
                              </div>
                              <button className="mt-3 w-full flex items-center justify-center gap-2 text-sm text-primary-600 font-medium">
                                View Details
                                <ExternalLink className="w-4 h-4" />
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </Card>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
