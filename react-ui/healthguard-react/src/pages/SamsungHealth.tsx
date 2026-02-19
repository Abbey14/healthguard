import { motion } from 'framer-motion'
import { 
  Activity,
  Heart,
  Footprints,
  Moon,
  Flame,
  Droplet,
  Download,
  Smartphone
} from 'lucide-react'
import { Card, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

const mockSamsungData = {
  steps: { value: 8453, goal: 10000 },
  heartRate: { current: 72, resting: 65, max: 142 },
  sleep: { duration: '7h 32m', quality: 85, deep: '1h 45m', rem: '2h 12m' },
  calories: { burned: 1850, goal: 2200 },
  water: { glasses: 6, goal: 8 },
  exercise: { minutes: 45, goal: 60 },
  stress: { level: 'Low', score: 25 },
  spo2: { value: 98, status: 'Normal' },
}

export function SamsungHealth() {
  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Samsung Health</h1>
        <p className="text-sm text-gray-500 mt-1">Your connected Samsung data</p>
      </motion.header>

      {/* Connection Status */}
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
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-gray-900">Connected</h3>
                <div className="w-2 h-2 rounded-full bg-success-500 animate-pulse" />
              </div>
              <p className="text-sm text-gray-500 mt-0.5">Galaxy Watch 6 • Last sync: 2 min ago</p>
              <button className="text-xs text-primary-600 font-medium mt-1 flex items-center gap-1">
                <Download className="w-3 h-3" /> Sync Now
              </button>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Quick Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-2 gap-3"
      >
        <Card padding="sm" className="text-center">
          <ProgressRing
            value={(mockSamsungData.steps.value / mockSamsungData.steps.goal) * 100}
            max={100}
            size="sm"
            className="mx-auto"
          />
          <p className="text-xl font-bold text-gray-900 mt-2">{mockSamsungData.steps.value.toLocaleString()}</p>
          <p className="text-xs text-gray-500">Steps</p>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-red-100 flex items-center justify-center">
            <Heart className="w-6 h-6 text-red-500" />
          </div>
          <p className="text-xl font-bold text-gray-900 mt-2">{mockSamsungData.heartRate.current}</p>
          <p className="text-xs text-gray-500">BPM</p>
        </Card>
      </motion.div>

      {/* Sleep Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Moon className="w-5 h-5 text-indigo-500" />
              <h3 className="font-semibold text-gray-900">Sleep</h3>
            </div>
            <Badge variant="success">{mockSamsungData.sleep.quality}% Quality</Badge>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-3xl font-bold text-gray-900">{mockSamsungData.sleep.duration}</p>
              <p className="text-xs text-gray-500 mt-1">Deep: {mockSamsungData.sleep.deep} • REM: {mockSamsungData.sleep.rem}</p>
            </div>
            <ProgressRing value={mockSamsungData.sleep.quality} max={100} size="md" />
          </div>
        </Card>
      </motion.div>

      {/* Other Metrics Grid */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="grid grid-cols-2 gap-3"
      >
        <Card padding="sm">
          <div className="flex items-center gap-2 mb-2">
            <Flame className="w-4 h-4 text-orange-500" />
            <span className="text-xs text-gray-500">Calories</span>
          </div>
          <p className="text-xl font-bold text-gray-900">{mockSamsungData.calories.burned}</p>
          <p className="text-xs text-gray-400">of {mockSamsungData.calories.goal} kcal</p>
        </Card>
        <Card padding="sm">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-green-500" />
            <span className="text-xs text-gray-500">Exercise</span>
          </div>
          <p className="text-xl font-bold text-gray-900">{mockSamsungData.exercise.minutes} min</p>
          <p className="text-xs text-gray-400">of {mockSamsungData.exercise.goal} min</p>
        </Card>
        <Card padding="sm">
          <div className="flex items-center gap-2 mb-2">
            <Droplet className="w-4 h-4 text-blue-500" />
            <span className="text-xs text-gray-500">Water</span>
          </div>
          <p className="text-xl font-bold text-gray-900">{mockSamsungData.water.glasses}</p>
          <p className="text-xs text-gray-400">of {mockSamsungData.water.goal} glasses</p>
        </Card>
        <Card padding="sm">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-purple-500" />
            <span className="text-xs text-gray-500">SpO2</span>
          </div>
          <p className="text-xl font-bold text-gray-900">{mockSamsungData.spo2.value}%</p>
          <p className="text-xs text-gray-400">{mockSamsungData.spo2.status}</p>
        </Card>
      </motion.div>

      {/* Import CTA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card className="bg-gradient-to-r from-blue-50 to-cyan-50 border-2 border-dashed border-blue-200">
          <button className="w-full text-center">
            <Download className="w-8 h-8 text-blue-600 mx-auto mb-2" />
            <p className="font-semibold text-gray-900">Import Historical Data</p>
            <p className="text-xs text-gray-500 mt-1">Bring all your Samsung Health data to HealthGuard</p>
          </button>
        </Card>
      </motion.div>
    </div>
  )
}
