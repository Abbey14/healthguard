import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Download,
  FileText,
  Database,
  FileJson,
  Calendar,
  CheckCircle2
} from 'lucide-react'
import { Card, Badge, Button } from '@/components/ui'
import { cn } from '@/lib/utils'

interface ExportOption {
  id: string
  title: string
  description: string
  icon: React.ReactNode
  format: string
  size?: string
}

const exportOptions: ExportOption[] = [
  {
    id: 'full',
    title: 'Complete Health Data',
    description: 'All records, tests, medications, and insights',
    icon: <Database className="w-6 h-6" />,
    format: 'JSON',
    size: '~2.5 MB',
  },
  {
    id: 'records',
    title: 'Medical Records',
    description: 'Lab reports, diagnoses, and prescriptions',
    icon: <FileText className="w-6 h-6" />,
    format: 'PDF',
    size: '~1.2 MB',
  },
  {
    id: 'biomarkers',
    title: 'Biomarker History',
    description: 'All test results with trend analysis',
    icon: <FileJson className="w-6 h-6" />,
    format: 'CSV',
    size: '~500 KB',
  },
  {
    id: 'medications',
    title: 'Medication Log',
    description: 'Current and past medications',
    icon: <FileText className="w-6 h-6" />,
    format: 'PDF',
    size: '~300 KB',
  },
  {
    id: 'diary',
    title: 'Lifestyle Diary',
    description: 'Diet, exercise, sleep, and symptoms',
    icon: <FileJson className="w-6 h-6" />,
    format: 'CSV',
    size: '~800 KB',
  },
]

export function Export() {
  const [selectedOptions, setSelectedOptions] = useState<Set<string>>(new Set())
  const [isExporting, setIsExporting] = useState(false)
  const [exportComplete, setExportComplete] = useState(false)

  const toggleOption = (id: string) => {
    setSelectedOptions(prev => {
      const newSet = new Set(prev)
      if (newSet.has(id)) {
        newSet.delete(id)
      } else {
        newSet.add(id)
      }
      return newSet
    })
  }

  const handleExport = () => {
    setIsExporting(true)
    setTimeout(() => {
      setIsExporting(false)
      setExportComplete(true)
      setTimeout(() => setExportComplete(false), 3000)
    }, 2000)
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Export Data</h1>
        <p className="text-sm text-gray-500 mt-1">Download your health data</p>
      </motion.header>

      {/* Info Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0">
              <Download className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Your Data, Your Control</h3>
              <p className="text-sm text-gray-600 mt-1">
                Export all your health data in standard formats. Your data is yours to keep and use wherever you want.
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Export Options */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="space-y-3"
      >
        {exportOptions.map((option, index) => (
          <motion.div
            key={option.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + index * 0.05 }}
          >
            <Card 
              padding="sm"
              className={cn(
                'cursor-pointer transition-all',
                selectedOptions.has(option.id) && 'ring-2 ring-primary-500'
              )}
              onClick={() => toggleOption(option.id)}
            >
              <div className="flex items-center gap-3">
                <div className={cn(
                  'w-12 h-12 rounded-xl flex items-center justify-center',
                  selectedOptions.has(option.id) ? 'gradient-primary text-white' : 'bg-gray-100 text-gray-600'
                )}>
                  {option.icon}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-gray-900">{option.title}</h4>
                    {selectedOptions.has(option.id) && (
                      <CheckCircle2 className="w-4 h-4 text-success-500" />
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">{option.description}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge variant="default" size="sm">{option.format}</Badge>
                    {option.size && (
                      <span className="text-[10px] text-gray-400">{option.size}</span>
                    )}
                  </div>
                </div>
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
                defaultValue="2025-01-01"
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

      {/* Export Button */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
      >
        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={handleExport}
          disabled={selectedOptions.size === 0 || isExporting}
          className={cn(exportComplete && 'bg-success-500')}
        >
          {isExporting ? (
            'Exporting...'
          ) : exportComplete ? (
            <>
              <CheckCircle2 className="w-5 h-5 mr-2" />
              Export Complete!
            </>
          ) : (
            <>
              <Download className="w-5 h-5 mr-2" />
              Export {selectedOptions.size > 0 ? `(${selectedOptions.size} items)` : ''}
            </>
          )}
        </Button>
      </motion.div>

      {/* Privacy Note */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7 }}
        className="text-xs text-center text-gray-400 px-4"
      >
        Your exported data will contain personal health information. Keep it secure and share only with trusted healthcare providers.
      </motion.p>
    </div>
  )
}
