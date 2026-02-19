import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Pill, 
  Apple, 
  Dumbbell, 
  Heart,
  ChevronRight,
  Check,
  X,
  RotateCcw,
  Sparkles,
  AlertCircle,
  Clock,
  Info
} from 'lucide-react'
import { Card, Button, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

type ItemType = 'lifestyle' | 'supplement' | 'medication'
type ItemStatus = 'pending' | 'accepted' | 'declined' | 'alternative'

interface TreatmentItem {
  id: string
  type: ItemType
  name: string
  description: string
  dosage?: string
  frequency?: string
  status: ItemStatus
  tier: 1 | 2 | 3
  finding: string
  alternatives?: string[]
}

const mockTreatmentItems: TreatmentItem[] = [
  {
    id: '1',
    type: 'supplement',
    name: 'Vitamin B12 Supplement',
    description: 'Methylcobalamin 1000mcg',
    dosage: '1000 mcg',
    frequency: 'Daily after breakfast',
    status: 'accepted',
    tier: 1,
    finding: 'Vitamin B12 Deficiency',
  },
  {
    id: '2',
    type: 'supplement',
    name: 'Vitamin D3',
    description: 'Cholecalciferol with calcium',
    dosage: '2000 IU',
    frequency: 'Daily with lunch',
    status: 'accepted',
    tier: 1,
    finding: 'Vitamin D Insufficiency',
  },
  {
    id: '3',
    type: 'supplement',
    name: 'Iron Supplement',
    description: 'Ferrous fumarate',
    dosage: '325 mg',
    frequency: 'Twice daily',
    status: 'pending',
    tier: 1,
    finding: 'Mild Anemia',
  },
  {
    id: '4',
    type: 'lifestyle',
    name: 'Increase Iron-Rich Foods',
    description: 'Add spinach, lentils, and lean meats to diet',
    status: 'pending',
    tier: 1,
    finding: 'Mild Anemia',
  },
  {
    id: '5',
    type: 'lifestyle',
    name: '30-Min Daily Walk',
    description: 'Moderate intensity cardiovascular exercise',
    frequency: '5 days/week',
    status: 'accepted',
    tier: 1,
    finding: 'LDL Cholesterol Elevated',
  },
  {
    id: '6',
    type: 'lifestyle',
    name: 'Reduce Saturated Fats',
    description: 'Limit fried foods, red meat, and full-fat dairy',
    status: 'pending',
    tier: 2,
    finding: 'LDL Cholesterol Elevated',
  },
]

const tierConfig = {
  1: { label: 'Tier 1', color: 'bg-success-50 text-success-600 border-success-200', description: 'Lifestyle & Supplements' },
  2: { label: 'Tier 2', color: 'bg-warning-50 text-warning-600 border-warning-200', description: 'Targeted Interventions' },
  3: { label: 'Tier 3', color: 'bg-danger-50 text-danger-600 border-danger-200', description: 'Medical Treatment' },
}

const typeIcons = {
  lifestyle: Apple,
  supplement: Pill,
  medication: Heart,
}

const typeColors = {
  lifestyle: 'bg-green-100 text-green-600',
  supplement: 'bg-purple-100 text-purple-600',
  medication: 'bg-rose-100 text-rose-600',
}

export function Treatment() {
  const [items, setItems] = useState(mockTreatmentItems)
  const [activeTier, setActiveTier] = useState<1 | 2 | 3 | 'all'>('all')
  const [showAlternatives, setShowAlternatives] = useState<string | null>(null)

  const filteredItems = activeTier === 'all' 
    ? items 
    : items.filter(item => item.tier === activeTier)

  const acceptedCount = items.filter(i => i.status === 'accepted').length
  const pendingCount = items.filter(i => i.status === 'pending').length

  const handleAccept = (id: string) => {
    setItems(prev => prev.map(item => 
      item.id === id ? { ...item, status: 'accepted' } : item
    ))
  }

  const handleDecline = (id: string) => {
    setShowAlternatives(id)
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Treatment Plan</h1>
        <p className="text-sm text-gray-500 mt-1">Personalized recommendations</p>
      </motion.header>

      {/* Progress Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center gap-4">
            <ProgressRing
              value={acceptedCount}
              max={items.length}
              size="lg"
              gradient="primary"
              valueSuffix={`/${items.length}`}
            />
            <div className="flex-1">
              <h3 className="font-semibold text-gray-900">Treatment Progress</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                {acceptedCount} of {items.length} recommendations accepted
              </p>
              <div className="flex items-center gap-3 mt-2">
                <span className="text-xs text-gray-400">
                  {pendingCount} pending review
                </span>
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Tier Filter */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide"
      >
        <button
          onClick={() => setActiveTier('all')}
          className={cn(
            'px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all',
            activeTier === 'all'
              ? 'bg-primary-500 text-white'
              : 'bg-white text-gray-600 border border-gray-100'
          )}
        >
          All ({items.length})
        </button>
        {[1, 2, 3].map((tier) => (
          <button
            key={tier}
            onClick={() => setActiveTier(tier as 1 | 2 | 3)}
            className={cn(
              'px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all',
              activeTier === tier
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 border border-gray-100'
            )}
          >
            Tier {tier} ({items.filter(i => i.tier === tier).length})
          </button>
        ))}
      </motion.div>

      {/* Treatment Items */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="space-y-3"
      >
        <AnimatePresence mode="popLayout">
          {filteredItems.map((item, index) => (
            <TreatmentItemCard
              key={item.id}
              item={item}
              index={index}
              onAccept={handleAccept}
              onDecline={handleDecline}
              showAlternatives={showAlternatives === item.id}
            />
          ))}
        </AnimatePresence>
      </motion.div>

      {/* Finalize Button */}
      {pendingCount === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Button size="lg" className="w-full" icon={<Sparkles className="w-5 h-5" />}>
            Finalize Treatment Plan
          </Button>
        </motion.div>
      )}
    </div>
  )
}

interface TreatmentItemCardProps {
  item: TreatmentItem
  index: number
  onAccept: (id: string) => void
  onDecline: (id: string) => void
  showAlternatives: boolean
}

function TreatmentItemCard({ item, index, onAccept, onDecline, showAlternatives }: TreatmentItemCardProps) {
  const TypeIcon = typeIcons[item.type]
  const tier = tierConfig[item.tier]

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ delay: index * 0.05 }}
    >
      <Card padding="sm" className={cn(
        'transition-all',
        item.status === 'accepted' && 'border-success-200 bg-success-50/30',
        item.status === 'declined' && 'opacity-60'
      )}>
        <div className="flex items-start gap-3">
          {/* Type Icon */}
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', typeColors[item.type])}>
            <TypeIcon className="w-5 h-5" />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-medium text-gray-900">{item.name}</h4>
                  <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-medium border', tier.color)}>
                    {tier.label}
                  </span>
                </div>
                <p className="text-sm text-gray-500 mt-0.5">{item.description}</p>
              </div>
              
              {item.status === 'accepted' && (
                <div className="w-6 h-6 rounded-full bg-success-500 flex items-center justify-center">
                  <Check className="w-4 h-4 text-white" />
                </div>
              )}
            </div>

            {/* Meta Info */}
            <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
              <span className="flex items-center gap-1">
                <Info className="w-3.5 h-3.5" />
                For: {item.finding}
              </span>
              {item.frequency && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {item.frequency}
                </span>
              )}
            </div>

            {/* Actions */}
            {item.status === 'pending' && (
              <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                <Button
                  size="sm"
                  onClick={() => onAccept(item.id)}
                  icon={<Check className="w-4 h-4" />}
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onDecline(item.id)}
                  icon={<X className="w-4 h-4" />}
                >
                  Decline
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw className="w-4 h-4" />}
                >
                  Alternatives
                </Button>
              </div>
            )}

            {/* Alternatives Panel */}
            {showAlternatives && item.alternatives && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mt-3 pt-3 border-t border-gray-100"
              >
                <p className="text-xs text-gray-500 mb-2">Alternative options:</p>
                <div className="space-y-2">
                  {item.alternatives.map((alt, i) => (
                    <button
                      key={i}
                      className="w-full text-left p-2 rounded-lg bg-gray-50 text-sm text-gray-700 hover:bg-primary-50 transition-colors"
                    >
                      {alt}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </Card>
    </motion.div>
  )
}
