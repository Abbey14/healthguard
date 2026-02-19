import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Watch,
  Smartphone,
  Activity,
  Heart,
  Footprints,
  Moon,
  Flame,
  Zap,
  Battery,
  RefreshCw,
  ChevronRight
} from 'lucide-react'
import { Card, Badge, ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'

interface WearableDevice {
  id: string
  name: string
  brand: string
  battery: number
  lastSync: string
  connected: boolean
}

interface WearableMetric {
  label: string
  value: string | number
  unit: string
  icon: React.ReactNode
  change?: number
  goal?: number
}

const mockDevices: WearableDevice[] = [
  { id: '1', name: 'Galaxy Watch 6', brand: 'Samsung', battery: 78, lastSync: '5 min ago', connected: true },
  { id: '2', name: 'Galaxy S24 Ultra', brand: 'Samsung', battery: 65, lastSync: '2 min ago', connected: true },
]

const mockMetrics: WearableMetric[] = [
  { label: 'Steps', value: 8453, unit: 'steps', icon: <Footprints className="w-5 h-5" />, change: 12, goal: 10000 },
  { label: 'Heart Rate', value: 72, unit: 'bpm', icon: <Heart className="w-5 h-5" /> },
  { label: 'Calories', value: 1850, unit: 'kcal', icon: <Flame className="w-5 h-5" />, change: 8, goal: 2200 },
  { label: 'Sleep', value: '7h 32m', unit: '', icon: <Moon className="w-5 h-5" />, change: 15 },
  { label: 'Active Minutes', value: 45, unit: 'min', icon: <Zap className="w-5 h-5" />, goal: 60 },
  { label: 'Distance', value: 5.2, unit: 'km', icon: <Activity className="w-5 h-5" />, change: 5 },
]

export function WearableData() {
  const [isSyncing, setIsSyncing] = useState(false)

  const handleSync = () => {
    setIsSyncing(true)
    setTimeout(() => setIsSyncing(false), 2000)
  }

  const stepsProgress = ((mockMetrics[0].value as number) / (mockMetrics[0].goal || 10000)) * 100
  const caloriesProgress = ((mockMetrics[2].value as number) / (mockMetrics[2].goal || 2200)) * 100
  const activeMinutesProgress = ((mockMetrics[4].value as number) / (mockMetrics[4].goal || 60)) * 100

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start justify-between"
      >
        <div>
          <h1 className="font-display text-2xl font-bold text-gray-900">Wearable Data</h1>
          <p className="text-sm text-gray-500 mt-1">Synced from your connected devices</p>
        </div>
        <button 
          onClick={handleSync}
          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-100 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          <RefreshCw className={cn('w-4 h-4', isSyncing && 'animate-spin')} />
          <span className="hidden sm:inline">Sync</span>
        </button>
      </motion.header>

      {/* Connected Devices */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card>
          <h3 className="font-semibold text-gray-900 mb-3">Connected Devices</h3>
          <div className="space-y-3">
            {mockDevices.map((device, index) => (
              <motion.div
                key={device.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + index * 0.05 }}
                className="flex items-center gap-3 p-3 rounded-xl bg-gray-50"
              >
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-100 to-cyan-100 flex items-center justify-center">
                  {device.brand === 'Samsung' ? (
                    <Watch className="w-6 h-6 text-blue-600" />
                  ) : (
                    <Smartphone className="w-6 h-6 text-blue-600" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-medium text-gray-900">{device.name}</h4>
                    {device.connected && (
                      <div className="w-2 h-2 rounded-full bg-success-500" />
                    )}
                  </div>
                  <p className="text-xs text-gray-500">{device.brand} • Last sync: {device.lastSync}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Battery className={cn(
                    'w-5 h-5',
                    device.battery > 50 ? 'text-success-500' : device.battery > 20 ? 'text-amber-500' : 'text-red-500'
                  )} />
                  <span className="text-sm font-medium text-gray-600">{device.battery}%</span>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Add Device Button */}
          <button className="w-full mt-4 flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-gray-200 text-gray-500 hover:border-primary-300 hover:text-primary-600 transition-colors">
            <Watch className="w-5 h-5" />
            <span className="text-sm font-medium">Connect New Device</span>
          </button>
        </Card>
      </motion.div>

      {/* Quick Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-3 gap-3"
      >
        <Card padding="sm" className="text-center">
          <ProgressRing value={stepsProgress} max={100} size="sm" className="mx-auto" />
          <p className="text-xl font-bold text-gray-900 mt-2">{mockMetrics[0].value}</p>
          <p className="text-xs text-gray-500">{mockMetrics[0].label}</p>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center mx-auto">
            <Heart className="w-5 h-5 text-red-500" />
          </div>
          <p className="text-xl font-bold text-gray-900 mt-2">{mockMetrics[1].value}</p>
          <p className="text-xs text-gray-500">{mockMetrics[1].unit}</p>
        </Card>
        <Card padding="sm" className="text-center">
          <ProgressRing value={caloriesProgress} max={100} size="sm" className="mx-auto" />
          <p className="text-xl font-bold text-gray-900 mt-2">{mockMetrics[2].value}</p>
          <p className="text-xs text-gray-500">{mockMetrics[2].label}</p>
        </Card>
      </motion.div>

      {/* Detailed Metrics */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card>
          <h3 className="font-semibold text-gray-900 mb-4">Today's Metrics</h3>
          <div className="space-y-4">
            {mockMetrics.map((metric, index) => (
              <motion.div
                key={metric.label}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.35 + index * 0.05 }}
                className="flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600">
                  {metric.icon}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-gray-900">{metric.label}</h4>
                    <div className="flex items-baseline gap-1">
                      <span className="text-xl font-bold text-gray-900">{metric.value}</span>
                      <span className="text-sm text-gray-400">{metric.unit}</span>
                    </div>
                  </div>
                  {metric.goal && (
                    <div className="mt-2">
                      <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div 
                          className="h-full gradient-primary rounded-full transition-all"
                          style={{ width: `${((metric.value as number) / metric.goal) * 100}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-gray-400 mt-1">
                        Goal: {metric.goal} {metric.unit}
                      </p>
                    </div>
                  )}
                  {metric.change && (
                    <div className={cn(
                      'flex items-center gap-1 text-xs mt-1',
                      metric.change > 0 ? 'text-success-500' : 'text-red-500'
                    )}>
                      {metric.change > 0 ? <Activity className="w-3 h-3" /> : <Activity className="w-3 h-3" />}
                      {metric.change > 0 ? '+' : ''}{metric.change}% vs yesterday
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </Card>
      </motion.div>

      {/* Samsung Health Integration */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card className="bg-gradient-to-r from-blue-50 to-cyan-50 border-2 border-dashed border-blue-200">
          <button className="w-full flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-blue-500 flex items-center justify-center">
                <span className="text-white text-lg font-bold">S</span>
              </div>
              <div className="text-left">
                <h4 className="font-semibold text-gray-900">Samsung Health</h4>
                <p className="text-xs text-gray-500">Import historical data</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-400" />
          </button>
        </Card>
      </motion.div>
    </div>
  )
}
