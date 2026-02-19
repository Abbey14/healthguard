import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Download,
  CheckCircle2,
  Calendar,
  Activity,
  Heart,
  Moon,
  Flame,
  Upload
} from 'lucide-react'
import { Card, Badge, Button, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

interface DataCategory {
  id: string
  name: string
  icon: React.ReactNode
  count: number
  selected: boolean
}

export function SamsungImport() {
  const [categories, setCategories] = useState<DataCategory[]>([
    { id: 'steps', name: 'Steps & Activity', icon: <Activity className="w-5 h-5" />, count: 1245, selected: true },
    { id: 'heart', name: 'Heart Rate', icon: <Heart className="w-5 h-5" />, count: 8420, selected: true },
    { id: 'sleep', name: 'Sleep Data', icon: <Moon className="w-5 h-5" />, count: 365, selected: true },
    { id: 'exercise', name: 'Exercise Sessions', icon: <Flame className="w-5 h-5" />, count: 156, selected: true },
  ])

  const [importProgress, setImportProgress] = useState(0)
  const [isImporting, setIsImporting] = useState(false)

  const toggleCategory = (id: string) => {
    setCategories(prev => prev.map(cat => 
      cat.id === id ? { ...cat, selected: !cat.selected } : cat
    ))
  }

  const handleImport = () => {
    setIsImporting(true)
    const interval = setInterval(() => {
      setImportProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval)
          setIsImporting(false)
          return 100
        }
        return prev + 10
      })
    }, 300)
  }

  const selectedCount = categories.filter(c => c.selected).length
  const totalRecords = categories.filter(c => c.selected).reduce((sum, c) => sum + c.count, 0)

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Import from Samsung</h1>
        <p className="text-sm text-gray-500 mt-1">Transfer your historical health data</p>
      </motion.header>

      {/* Source Info */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-blue-500 flex items-center justify-center">
              <span className="text-white text-2xl font-bold">S</span>
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-gray-900">Samsung Health</h3>
              <p className="text-sm text-gray-500 mt-0.5">Connected account: abhishek@example.com</p>
              <div className="flex items-center gap-2 mt-2">
                <Badge variant="success" size="sm">Ready to Import</Badge>
                <span className="text-xs text-gray-400">~2 years of data available</span>
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Import Progress */}
      {isImporting && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card className="bg-blue-50">
            <div className="flex items-center gap-4">
              <ProgressRing value={importProgress} max={100} size="md" />
              <div className="flex-1">
                <h4 className="font-semibold text-gray-900">Importing Data...</h4>
                <p className="text-sm text-gray-500 mt-0.5">
                  {importProgress < 100 ? 'Please wait while we transfer your data' : 'Import complete!'}
                </p>
              </div>
            </div>
          </Card>
        </motion.div>
      )}

      {/* Data Categories */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="space-y-3"
      >
        <h3 className="font-semibold text-gray-900 px-1">Select Data to Import</h3>
        {categories.map((category, index) => (
          <motion.div
            key={category.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + index * 0.05 }}
          >
            <Card 
              padding="sm"
              className={cn(
                'cursor-pointer transition-all',
                category.selected && 'ring-2 ring-primary-500'
              )}
              onClick={() => toggleCategory(category.id)}
            >
              <div className="flex items-center gap-3">
                <div className={cn(
                  'w-12 h-12 rounded-xl flex items-center justify-center',
                  category.selected ? 'gradient-primary text-white' : 'bg-gray-100 text-gray-600'
                )}>
                  {category.icon}
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900">{category.name}</h4>
                  <p className="text-xs text-gray-500">{category.count.toLocaleString()} records</p>
                </div>
                {category.selected && (
                  <CheckCircle2 className="w-5 h-5 text-success-500" />
                )}
              </div>
            </Card>
          </motion.div>
        ))}
      </motion.div>

      {/* Date Range */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <Calendar className="w-5 h-5 text-gray-600" />
            <h3 className="font-semibold text-gray-900">Date Range</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 mb-1 block">From</label>
              <input
                type="date"
                defaultValue="2024-01-01"
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">To</label>
              <input
                type="date"
                defaultValue="2026-02-20"
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
              />
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
      >
        <Card className="bg-gray-50">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Ready to import</p>
              <p className="text-2xl font-bold text-gray-900">{totalRecords.toLocaleString()} records</p>
            </div>
            <Badge variant="info">{selectedCount} categories</Badge>
          </div>
        </Card>
      </motion.div>

      {/* Import Button */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7 }}
      >
        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={handleImport}
          disabled={selectedCount === 0 || isImporting}
        >
          <Download className="w-5 h-5 mr-2" />
          {isImporting ? 'Importing...' : 'Start Import'}
        </Button>
      </motion.div>
    </div>
  )
}
