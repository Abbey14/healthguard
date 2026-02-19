import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Upload, 
  FileText, 
  Calendar, 
  ChevronRight, 
  Filter,
  Search,
  MoreVertical,
  CheckCircle2,
  Clock,
  AlertCircle
} from 'lucide-react'
import { Card, Button } from '@/components/ui'
import { cn } from '@/lib/utils'

interface MedicalRecord {
  id: string
  name: string
  lab_name: string
  report_date: string
  status: 'processed' | 'processing' | 'pending'
  tests_count: number
  abnormal_count: number
}

const mockRecords: MedicalRecord[] = [
  {
    id: '1',
    name: 'Annual Health Checkup',
    lab_name: 'SRL Diagnostics',
    report_date: '2026-02-15',
    status: 'processed',
    tests_count: 45,
    abnormal_count: 3,
  },
  {
    id: '2',
    name: 'Lipid Profile',
    lab_name: 'Metropolis Labs',
    report_date: '2026-02-01',
    status: 'processed',
    tests_count: 8,
    abnormal_count: 1,
  },
  {
    id: '3',
    name: 'Thyroid Panel',
    lab_name: 'Thyrocare',
    report_date: '2026-01-20',
    status: 'processed',
    tests_count: 6,
    abnormal_count: 0,
  },
  {
    id: '4',
    name: 'Complete Blood Count',
    lab_name: 'Dr. Lal PathLabs',
    report_date: '2026-01-10',
    status: 'processed',
    tests_count: 22,
    abnormal_count: 2,
  },
  {
    id: '5',
    name: 'Diabetes Panel',
    lab_name: 'SRL Diagnostics',
    report_date: '2025-12-15',
    status: 'processed',
    tests_count: 5,
    abnormal_count: 1,
  },
]

const statusConfig = {
  processed: { icon: CheckCircle2, color: 'text-success-500', bg: 'bg-success-50', label: 'Processed' },
  processing: { icon: Clock, color: 'text-warning-500', bg: 'bg-warning-50', label: 'Processing' },
  pending: { icon: AlertCircle, color: 'text-gray-400', bg: 'bg-gray-50', label: 'Pending' },
}

export function Records() {
  const [searchQuery, setSearchQuery] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)

  const filteredRecords = mockRecords.filter(record =>
    record.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    record.lab_name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Medical Records</h1>
        <p className="text-sm text-gray-500 mt-1">Your lab reports and health data</p>
      </motion.header>

      {/* Search & Filter */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex gap-2"
      >
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search records..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-gray-100 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
          />
        </div>
        <Button
          variant="outline"
          size="md"
          icon={<Filter className="w-4 h-4" />}
          onClick={() => setFilterOpen(!filterOpen)}
        >
          Filter
        </Button>
      </motion.div>

      {/* Upload Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card variant="gradient" className="overflow-hidden">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl gradient-primary flex items-center justify-center shrink-0">
              <Upload className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-gray-900">Upload New Report</h3>
              <p className="text-sm text-gray-500 mt-0.5">PDF or image, max 10MB</p>
            </div>
            <Button size="sm">Upload</Button>
          </div>
        </Card>
      </motion.div>

      {/* Records List */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-700">Recent Reports</h2>
          <span className="text-xs text-gray-400">{filteredRecords.length} records</span>
        </div>

        <AnimatePresence mode="popLayout">
          {filteredRecords.map((record, index) => (
            <RecordCard key={record.id} record={record} index={index} />
          ))}
        </AnimatePresence>

        {filteredRecords.length === 0 && (
          <div className="text-center py-12">
            <FileText className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">No records found</p>
            <p className="text-sm text-gray-400 mt-1">Try a different search term</p>
          </div>
        )}
      </motion.div>
    </div>
  )
}

interface RecordCardProps {
  record: MedicalRecord
  index: number
}

function RecordCard({ record, index }: RecordCardProps) {
  const status = statusConfig[record.status]
  const StatusIcon = status.icon

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ delay: index * 0.05 }}
    >
      <Card hover className="cursor-pointer">
        <div className="flex items-start gap-3">
          {/* Icon */}
          <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6 text-primary-600" />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-gray-900 truncate">{record.name}</h3>
                <p className="text-sm text-gray-500 mt-0.5">{record.lab_name}</p>
              </div>
              <button className="p-1 -mr-1 text-gray-400 hover:text-gray-600">
                <MoreVertical className="w-5 h-5" />
              </button>
            </div>

            {/* Meta */}
            <div className="flex items-center gap-4 mt-2">
              <div className="flex items-center gap-1 text-xs text-gray-400">
                <Calendar className="w-3.5 h-3.5" />
                {new Date(record.report_date).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </div>
              
              <span className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium',
                status.bg,
                status.color
              )}>
                <StatusIcon className="w-3.5 h-3.5" />
                {status.label}
              </span>
            </div>

            {/* Stats */}
            <div className="flex items-center gap-3 mt-3">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-50">
                <span className="text-xs font-medium text-gray-600">{record.tests_count} tests</span>
              </div>
              {record.abnormal_count > 0 && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-warning-50">
                  <AlertCircle className="w-3.5 h-3.5 text-warning-600" />
                  <span className="text-xs font-medium text-warning-700">{record.abnormal_count} abnormal</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Expand indicator */}
        <div className="flex justify-end mt-2 pt-2 border-t border-gray-50">
          <span className="text-xs text-primary-600 font-medium flex items-center gap-1">
            View Details
            <ChevronRight className="w-4 h-4" />
          </span>
        </div>
      </Card>
    </motion.div>
  )
}
