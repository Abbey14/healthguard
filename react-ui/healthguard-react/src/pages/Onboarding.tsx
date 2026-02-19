import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ChevronRight,
  User,
  Activity,
  Heart,
  Target,
  CheckCircle2
} from 'lucide-react'
import { Card, Badge, Button, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

interface OnboardingStep {
  id: number
  title: string
  description: string
  icon: React.ReactNode
  fields?: { label: string; type: string; placeholder?: string }[]
}

const onboardingSteps: OnboardingStep[] = [
  {
    id: 1,
    title: 'Personal Information',
    description: 'Tell us about yourself',
    icon: <User className="w-8 h-8" />,
    fields: [
      { label: 'Full Name', type: 'text', placeholder: 'Enter your name' },
      { label: 'Age', type: 'number', placeholder: 'Years' },
      { label: 'Gender', type: 'select' },
    ]
  },
  {
    id: 2,
    title: 'Health Profile',
    description: 'Your current health status',
    icon: <Heart className="w-8 h-8" />,
    fields: [
      { label: 'Height', type: 'number', placeholder: 'cm' },
      { label: 'Weight', type: 'number', placeholder: 'kg' },
      { label: 'Blood Type', type: 'select' },
    ]
  },
  {
    id: 3,
    title: 'Health Conditions',
    description: 'Any existing conditions?',
    icon: <Activity className="w-8 h-8" />,
  },
  {
    id: 4,
    title: 'Health Goals',
    description: 'What do you want to achieve?',
    icon: <Target className="w-8 h-8" />,
  },
]

export function Onboarding() {
  const [currentStep, setCurrentStep] = useState(1)
  const [completedSteps, setCompletedSteps] = useState<number[]>([])

  const handleNext = () => {
    if (!completedSteps.includes(currentStep)) {
      setCompletedSteps([...completedSteps, currentStep])
    }
    if (currentStep < onboardingSteps.length) {
      setCurrentStep(currentStep + 1)
    }
  }

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1)
    }
  }

  const progress = (completedSteps.length / onboardingSteps.length) * 100
  const step = onboardingSteps.find(s => s.id === currentStep)

  if (completedSteps.length === onboardingSteps.length) {
    return (
      <div className="min-h-screen gradient-mesh flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full"
        >
          <Card className="text-center p-8">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: 'spring' }}
              className="w-24 h-24 rounded-full gradient-primary mx-auto flex items-center justify-center mb-4"
            >
              <CheckCircle2 className="w-12 h-12 text-white" />
            </motion.div>
            <h2 className="font-display text-2xl font-bold text-gray-900 mb-2">All Set!</h2>
            <p className="text-gray-500 mb-6">Your health profile is ready. Let's start your journey to better health.</p>
            <Button variant="primary" size="lg" fullWidth>
              Go to Dashboard
            </Button>
          </Card>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="min-h-screen gradient-mesh flex flex-col">
      {/* Progress Bar */}
      <div className="p-4">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Step {currentStep} of {onboardingSteps.length}</span>
            <span className="text-sm text-gray-400">{Math.round(progress)}%</span>
          </div>
          <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
            <motion.div
              className="h-full gradient-primary rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-4">
        <motion.div
          key={currentStep}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="max-w-md w-full"
        >
          <Card className="p-6">
            {/* Step Icon */}
            <div className="w-20 h-20 rounded-2xl gradient-primary flex items-center justify-center text-white mx-auto mb-4">
              {step?.icon}
            </div>

            {/* Step Title */}
            <h2 className="font-display text-2xl font-bold text-gray-900 text-center mb-2">
              {step?.title}
            </h2>
            <p className="text-gray-500 text-center mb-6">{step?.description}</p>

            {/* Form Fields */}
            {step?.fields && (
              <div className="space-y-4 mb-6">
                {step.fields.map((field, index) => (
                  <div key={index}>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">
                      {field.label}
                    </label>
                    {field.type === 'select' ? (
                      <select className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-primary-500">
                        <option>Select {field.label}</option>
                      </select>
                    ) : (
                      <input
                        type={field.type}
                        placeholder={field.placeholder}
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Health Conditions (Step 3) */}
            {currentStep === 3 && (
              <div className="grid grid-cols-2 gap-2 mb-6">
                {['Diabetes', 'Hypertension', 'Thyroid', 'Heart Disease', 'Asthma', 'None'].map((condition) => (
                  <button
                    key={condition}
                    className="px-4 py-3 rounded-xl border-2 border-gray-200 text-sm font-medium text-gray-600 hover:border-primary-500 hover:text-primary-600 transition-colors"
                  >
                    {condition}
                  </button>
                ))}
              </div>
            )}

            {/* Health Goals (Step 4) */}
            {currentStep === 4 && (
              <div className="space-y-2 mb-6">
                {['Lose Weight', 'Build Muscle', 'Improve Sleep', 'Manage Stress', 'Track Medications', 'Prevent Disease'].map((goal) => (
                  <button
                    key={goal}
                    className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 text-sm font-medium text-gray-600 text-left hover:border-primary-500 hover:text-primary-600 transition-colors"
                  >
                    {goal}
                  </button>
                ))}
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="flex gap-3">
              {currentStep > 1 && (
                <Button variant="outline" size="lg" onClick={handleBack} className="flex-1">
                  Back
                </Button>
              )}
              <Button variant="primary" size="lg" onClick={handleNext} className="flex-1">
                {currentStep === onboardingSteps.length ? 'Complete' : 'Next'}
              </Button>
            </div>
          </Card>
        </motion.div>
      </div>

      {/* Step Indicators */}
      <div className="p-4">
        <div className="flex items-center justify-center gap-2">
          {onboardingSteps.map((s) => (
            <div
              key={s.id}
              className={cn(
                'w-2 h-2 rounded-full transition-all',
                completedSteps.includes(s.id)
                  ? 'w-6 gradient-primary'
                  : currentStep === s.id
                    ? 'w-6 bg-primary-300'
                    : 'bg-gray-300'
              )}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
