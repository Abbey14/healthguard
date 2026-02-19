import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Stethoscope, 
  Brain, 
  Heart, 
  Activity,
  Pill,
  FlaskConical,
  Shield,
  Loader2,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText
} from 'lucide-react'
import { Card, Button, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

type DiagnosisStage = 'triage' | 'specialists' | 'pharmacologist' | 'cmo' | 'completed'

interface DiagnosticFinding {
  id: string
  name: string
  value: string
  status: 'normal' | 'low' | 'high' | 'critical'
  category: string
  interpretation: string
}

interface SpecialistReport {
  specialist: string
  emoji: string
  status: 'pending' | 'analyzing' | 'completed'
  findings: string[]
  confidence: number
}

const mockFindings: DiagnosticFinding[] = [
  { id: '1', name: 'Hemoglobin', value: '11.2 g/dL', status: 'low', category: 'Hematology', interpretation: 'Mild anemia detected' },
  { id: '2', name: 'Vitamin B12', value: '180 pg/mL', status: 'low', category: 'Vitamins', interpretation: 'Deficiency likely causing fatigue' },
  { id: '3', name: 'Vitamin D', value: '22 ng/mL', status: 'low', category: 'Vitamins', interpretation: 'Insufficient levels' },
  { id: '4', name: 'LDL Cholesterol', value: '142 mg/dL', status: 'high', category: 'Lipids', interpretation: 'Above optimal range' },
  { id: '5', name: 'Fasting Glucose', value: '95 mg/dL', status: 'normal', category: 'Metabolism', interpretation: 'Within normal range' },
]

const specialists: SpecialistReport[] = [
  { specialist: 'Hematologist', emoji: '🩸', status: 'completed', findings: ['Mild microcytic anemia', 'Suggest iron studies'], confidence: 92 },
  { specialist: 'Endocrinologist', emoji: '🧪', status: 'completed', findings: ['B12 deficiency', 'Vitamin D insufficiency'], confidence: 88 },
  { specialist: 'Cardiologist', emoji: '❤️', status: 'completed', findings: ['LDL slightly elevated', 'Monitor lipid profile'], confidence: 85 },
  { specialist: 'Nutritionist', emoji: '🥗', status: 'completed', findings: ['Dietary modifications recommended', 'Increase iron-rich foods'], confidence: 90 },
]

const statusColors = {
  normal: 'text-success-600 bg-success-50',
  low: 'text-warning-600 bg-warning-50',
  high: 'text-warning-600 bg-warning-50',
  critical: 'text-danger-600 bg-danger-50',
}

export function Diagnosis() {
  const [selectedReport, setSelectedReport] = useState<string | null>('report-1')
  const [currentStage, setCurrentStage] = useState<DiagnosisStage>('completed')

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">AI Diagnosis</h1>
        <p className="text-sm text-gray-500 mt-1">Multi-specialist AI analysis</p>
      </motion.header>

      {/* Diagnosis Pipeline */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Diagnosis Pipeline</h3>
            <Badge variant="success" size="sm">
              <CheckCircle2 className="w-3 h-3" />
              Completed
            </Badge>
          </div>
          
          {/* Pipeline Steps */}
          <div className="flex items-center justify-between gap-2">
            {[
              { id: 'triage', label: 'D1 Triage', icon: Stethoscope },
              { id: 'specialists', label: 'Specialists', icon: Brain },
              { id: 'pharmacologist', label: 'Pharma', icon: Pill },
              { id: 'cmo', label: 'CMO', icon: Shield },
            ].map((step, index) => (
              <div key={step.id} className="flex items-center">
                <div className="flex flex-col items-center">
                  <div className={cn(
                    'w-10 h-10 rounded-xl flex items-center justify-center',
                    'bg-success-100 text-success-600'
                  )}>
                    <step.icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] text-gray-500 mt-1">{step.label}</span>
                </div>
                {index < 3 && (
                  <div className="w-8 h-0.5 bg-success-200 mx-1" />
                )}
              </div>
            ))}
          </div>
        </Card>
      </motion.div>

      {/* Findings Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="space-y-3"
      >
        <h2 className="text-sm font-semibold text-gray-700">Key Findings</h2>
        <div className="grid gap-2">
          {mockFindings.map((finding, index) => (
            <FindingCard key={finding.id} finding={finding} index={index} />
          ))}
        </div>
      </motion.div>

      {/* Specialist Reports */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="space-y-3"
      >
        <h2 className="text-sm font-semibold text-gray-700">Specialist Analysis</h2>
        <div className="grid gap-3">
          {specialists.map((specialist, index) => (
            <SpecialistCard key={specialist.specialist} specialist={specialist} index={index} />
          ))}
        </div>
      </motion.div>

      {/* CMO Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <Card className="border-l-4 border-l-primary-500">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl gradient-primary flex items-center justify-center text-2xl shrink-0">
              🧑‍⚕️
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <h3 className="font-semibold text-gray-900">CMO Summary</h3>
                <Badge variant="primary" size="sm">Final Report</Badge>
              </div>
              <p className="text-sm text-gray-600 leading-relaxed">
                Overall assessment indicates mild anemia with vitamin deficiencies (B12, D). 
                These findings explain reported fatigue. LDL is slightly elevated requiring 
                dietary modifications. No urgent concerns detected. Recommend follow-up in 
                3 months after supplementation.
              </p>
              <div className="flex items-center gap-2 mt-3">
                <Button size="sm" icon={<FileText className="w-4 h-4" />}>
                  View Full Report
                </Button>
                <Button size="sm" variant="outline" icon={<ChevronRight className="w-4 h-4" />}>
                  Start Treatment
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  )
}

interface FindingCardProps {
  finding: DiagnosticFinding
  index: number
}

function FindingCard({ finding, index }: FindingCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.05 }}
    >
      <Card padding="sm" hover className="cursor-pointer">
        <div className="flex items-center gap-3">
          <div className={cn(
            'px-2.5 py-1.5 rounded-lg text-sm font-semibold',
            statusColors[finding.status]
          )}>
            {finding.value}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="font-medium text-gray-900">{finding.name}</h4>
              <Badge variant="default" size="sm">{finding.category}</Badge>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">{finding.interpretation}</p>
          </div>
          <ChevronRight className="w-5 h-5 text-gray-300 shrink-0" />
        </div>
      </Card>
    </motion.div>
  )
}

interface SpecialistCardProps {
  specialist: SpecialistReport
  index: number
}

function SpecialistCard({ specialist, index }: SpecialistCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1 }}
    >
      <Card padding="sm" hover className="cursor-pointer">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-xl shrink-0">
            {specialist.emoji}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <h4 className="font-medium text-gray-900">{specialist.specialist}</h4>
              <div className="flex items-center gap-1 text-success-600">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-xs font-medium">{specialist.confidence}%</span>
              </div>
            </div>
            <ul className="mt-2 space-y-1">
              {specialist.findings.map((finding, i) => (
                <li key={i} className="text-xs text-gray-500 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-400" />
                  {finding}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>
    </motion.div>
  )
}
