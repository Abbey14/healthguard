import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Pill, 
  Plus,
  Clock,
  Check,
  AlertTriangle,
  Calendar,
  ChevronRight,
  Search,
  Filter,
  Sun,
  Moon,
  Coffee,
  Utensils
} from 'lucide-react'
import { Card, Button, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

type MedicationStatus = 'active' | 'completed' | 'discontinued'
type MedicationCategory = 'medication' | 'supplement' | 'herbal'
type TimeSlot = 'morning' | 'afternoon' | 'evening' | 'night' | 'with_meals'

interface Medication {
  id: string
  name: string
  genericName?: string
  dosage: string
  frequency: string
  times: TimeSlot[]
  category: MedicationCategory
  status: MedicationStatus
  startDate: string
  endDate?: string
  remainingDays?: number
  adherence: number
  nextDose?: string
  instructions?: string
}

const mockMedications: Medication[] = [
  {
    id: '1',
    name: 'Thyronorm 50mcg',
    genericName: 'Levothyroxine',
    dosage: '50 mcg',
    frequency: 'Once daily',
    times: ['morning'],
    category: 'medication',
    status: 'active',
    startDate: '2025-06-01',
    adherence: 95,
    nextDose: '08:00',
    instructions: 'Take on empty stomach, 30 mins before breakfast',
  },
  {
    id: '2',
    name: 'Vitamin D3',
    genericName: 'Cholecalciferol',
    dosage: '2000 IU',
    frequency: 'Once daily',
    times: ['with_meals'],
    category: 'supplement',
    status: 'active',
    startDate: '2025-08-15',
    adherence: 88,
    nextDose: '13:00',
    instructions: 'Take with lunch for better absorption',
  },
  {
    id: '3',
    name: 'Vitamin B12',
    genericName: 'Methylcobalamin',
    dosage: '1000 mcg',
    frequency: 'Once daily',
    times: ['morning'],
    category: 'supplement',
    status: 'active',
    startDate: '2025-09-01',
    adherence: 92,
    nextDose: '08:00',
  },
  {
    id: '4',
    name: 'Iron Supplement',
    genericName: 'Ferrous Fumarate',
    dosage: '325 mg',
    frequency: 'Twice daily',
    times: ['morning', 'evening'],
    category: 'supplement',
    status: 'active',
    startDate: '2026-02-01',
    remainingDays: 25,
    adherence: 78,
    nextDose: '20:00',
    instructions: 'Take with vitamin C for better absorption',
  },
  {
    id: '5',
    name: 'Ashwagandha',
    dosage: '500 mg',
    frequency: 'Once daily',
    times: ['night'],
    category: 'herbal',
    status: 'active',
    startDate: '2026-01-15',
    adherence: 85,
    nextDose: '22:00',
  },
  {
    id: '6',
    name: 'Omeprazole 20mg',
    genericName: 'Omeprazole',
    dosage: '20 mg',
    frequency: 'Once daily',
    times: ['morning'],
    category: 'medication',
    status: 'completed',
    startDate: '2025-10-01',
    endDate: '2025-12-31',
    adherence: 90,
  },
]

const timeSlotConfig = {
  morning: { icon: Sun, label: 'Morning', color: 'bg-amber-100 text-amber-600' },
  afternoon: { icon: Coffee, label: 'Afternoon', color: 'bg-orange-100 text-orange-600' },
  evening: { icon: Moon, label: 'Evening', color: 'bg-indigo-100 text-indigo-600' },
  night: { icon: Moon, label: 'Night', color: 'bg-purple-100 text-purple-600' },
  with_meals: { icon: Utensils, label: 'With Meals', color: 'bg-green-100 text-green-600' },
}

const categoryColors = {
  medication: 'bg-rose-100 text-rose-600',
  supplement: 'bg-purple-100 text-purple-600',
  herbal: 'bg-green-100 text-green-600',
}

export function Medications() {
  const [activeStatus, setActiveStatus] = useState<'active' | 'completed' | 'all'>('active')
  const [searchQuery, setSearchQuery] = useState('')

  const filteredMeds = mockMedications.filter(med => {
    const matchesStatus = activeStatus === 'all' || med.status === activeStatus
    const matchesSearch = med.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          med.genericName?.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesStatus && matchesSearch
  })

  const activeMeds = mockMedications.filter(m => m.status === 'active')
  const avgAdherence = Math.round(
    activeMeds.reduce((sum, m) => sum + m.adherence, 0) / activeMeds.length
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Medications</h1>
        <p className="text-sm text-gray-500 mt-1">Track your medications & supplements</p>
      </motion.header>

      {/* Summary Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center gap-4">
            <ProgressRing
              value={avgAdherence}
              size="lg"
              gradient="primary"
              valueSuffix="%"
            />
            <div className="flex-1">
              <h3 className="font-semibold text-gray-900">Adherence Score</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                {activeMeds.length} active medications
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {avgAdherence >= 90 ? 'Excellent!' : avgAdherence >= 70 ? 'Good progress' : 'Needs improvement'}
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Search & Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex gap-2"
      >
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search medications..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-gray-100 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
          />
        </div>
        <Button variant="outline" size="md" icon={<Plus className="w-4 h-4" />}>
          Add
        </Button>
      </motion.div>

      {/* Status Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="flex gap-2"
      >
        {(['active', 'completed', 'all'] as const).map((status) => (
          <button
            key={status}
            onClick={() => setActiveStatus(status)}
            className={cn(
              'px-4 py-2 rounded-xl text-sm font-medium capitalize transition-all',
              activeStatus === status
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 border border-gray-100'
            )}
          >
            {status} ({mockMedications.filter(m => status === 'all' || m.status === status).length})
          </button>
        ))}
      </motion.div>

      {/* Medication List */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="space-y-3"
      >
        <AnimatePresence mode="popLayout">
          {filteredMeds.map((med, index) => (
            <MedicationCard key={med.id} medication={med} index={index} />
          ))}
        </AnimatePresence>

        {filteredMeds.length === 0 && (
          <div className="text-center py-12">
            <Pill className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">No medications found</p>
          </div>
        )}
      </motion.div>
    </div>
  )
}

interface MedicationCardProps {
  medication: Medication
  index: number
}

function MedicationCard({ medication: med, index }: MedicationCardProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ delay: index * 0.05 }}
    >
      <Card padding="sm" hover className={cn(
        'cursor-pointer',
        med.status === 'completed' && 'opacity-60'
      )}>
        <div className="flex items-start gap-3">
          {/* Icon */}
          <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center shrink-0', categoryColors[med.category])}>
            <Pill className="w-6 h-6" />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-medium text-gray-900">{med.name}</h4>
                {med.genericName && (
                  <p className="text-xs text-gray-400">{med.genericName}</p>
                )}
              </div>
              <div className="flex items-center gap-1">
                <span className={cn(
                  'text-sm font-semibold',
                  med.adherence >= 90 ? 'text-success-600' : 
                  med.adherence >= 70 ? 'text-warning-600' : 'text-danger-600'
                )}>
                  {med.adherence}%
                </span>
              </div>
            </div>

            {/* Dosage & Frequency */}
            <div className="flex items-center gap-3 mt-2">
              <span className="text-sm text-gray-600">{med.dosage}</span>
              <span className="text-gray-300">•</span>
              <span className="text-sm text-gray-500">{med.frequency}</span>
            </div>

            {/* Time Slots */}
            <div className="flex items-center gap-2 mt-2">
              {med.times.map((time) => {
                const config = timeSlotConfig[time]
                const TimeIcon = config.icon
                return (
                  <span key={time} className={cn(
                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium',
                    config.color
                  )}>
                    <TimeIcon className="w-3 h-3" />
                    {config.label}
                  </span>
                )
              })}
            </div>

            {/* Next Dose / Instructions */}
            {med.status === 'active' && (
              <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-50">
                <div className="flex items-center gap-1 text-xs text-gray-400">
                  <Clock className="w-3.5 h-3.5" />
                  Next dose: {med.nextDose}
                </div>
                {med.instructions && (
                  <div className="flex items-center gap-1 text-xs text-primary-600">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Special instructions
                  </div>
                )}
              </div>
            )}
          </div>

          <ChevronRight className="w-5 h-5 text-gray-300 shrink-0 mt-1" />
        </div>
      </Card>
    </motion.div>
  )
}
