import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  User,
  Bell,
  Shield,
  Smartphone,
  Palette,
  Globe,
  Database,
  Download,
  HelpCircle,
  FileText,
  ChevronRight,
  Moon,
  Volume2,
  Lock,
  Trash2,
  ExternalLink
} from 'lucide-react'
import { Card, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

interface SettingItem {
  icon: React.ReactNode
  label: string
  description: string
  action?: 'toggle' | 'link' | 'button'
  value?: boolean | string
}

interface SettingSection {
  title: string
  items: SettingItem[]
}

export function Settings() {
  const [notifications, setNotifications] = useState(true)
  const [darkMode, setDarkMode] = useState(false)
  const [soundEffects, setSoundEffects] = useState(true)
  const [biometricLock, setBiometricLock] = useState(true)

  const settingSections: SettingSection[] = [
    {
      title: 'Account',
      items: [
        { 
          icon: <User className="w-5 h-5" />, 
          label: 'Edit Profile', 
          description: 'Name, email, phone number',
          action: 'link' as const
        },
        { 
          icon: <Shield className="w-5 h-5" />, 
          label: 'Privacy & Security', 
          description: 'Password, 2FA, data sharing',
          action: 'link' as const
        },
        { 
          icon: <Lock className="w-5 h-5" />, 
          label: 'Biometric Lock', 
          description: 'Use fingerprint or face ID',
          action: 'toggle' as const,
          value: biometricLock
        },
      ]
    },
    {
      title: 'Preferences',
      items: [
        { 
          icon: <Bell className="w-5 h-5" />, 
          label: 'Notifications', 
          description: 'Reminders, alerts, updates',
          action: 'toggle' as const,
          value: notifications
        },
        { 
          icon: <Moon className="w-5 h-5" />, 
          label: 'Dark Mode', 
          description: 'Switch to dark theme',
          action: 'toggle' as const,
          value: darkMode
        },
        { 
          icon: <Volume2 className="w-5 h-5" />, 
          label: 'Sound Effects', 
          description: 'Play sounds for actions',
          action: 'toggle' as const,
          value: soundEffects
        },
        { 
          icon: <Palette className="w-5 h-5" />, 
          label: 'Appearance', 
          description: 'Theme colors and fonts',
          action: 'link' as const
        },
        { 
          icon: <Globe className="w-5 h-5" />, 
          label: 'Language', 
          description: 'English (US)',
          action: 'link' as const
        },
      ]
    },
    {
      title: 'Data & Sync',
      items: [
        { 
          icon: <Smartphone className="w-5 h-5" />, 
          label: 'Connected Devices', 
          description: 'Wearables, smart scales',
          action: 'link' as const
        },
        { 
          icon: <Database className="w-5 h-5" />, 
          label: 'Data Management', 
          description: 'Sync, backup, restore',
          action: 'link' as const
        },
        { 
          icon: <Download className="w-5 h-5" />, 
          label: 'Export Data', 
          description: 'Download your health data',
          action: 'link' as const
        },
      ]
    },
    {
      title: 'Support',
      items: [
        { 
          icon: <HelpCircle className="w-5 h-5" />, 
          label: 'Help Center', 
          description: 'FAQs and tutorials',
          action: 'link' as const
        },
        { 
          icon: <FileText className="w-5 h-5" />, 
          label: 'Terms & Privacy', 
          description: 'Legal information',
          action: 'link' as const
        },
      ]
    },
  ]

  const handleToggle = (sectionIndex: number, itemIndex: number) => {
    const item = settingSections[sectionIndex].items[itemIndex]
    if (item.label === 'Notifications') setNotifications(!notifications)
    if (item.label === 'Dark Mode') setDarkMode(!darkMode)
    if (item.label === 'Sound Effects') setSoundEffects(!soundEffects)
    if (item.label === 'Biometric Lock') setBiometricLock(!biometricLock)
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500 mt-1">Customize your experience</p>
      </motion.header>

      {/* Profile Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center">
              <span className="text-white text-2xl font-bold">A</span>
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-gray-900 text-lg">Abhishek Garg</h3>
              <p className="text-sm text-gray-500">abhishek@example.com</p>
              <Badge variant="primary" size="sm" className="mt-1">Premium</Badge>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-400" />
          </div>
        </Card>
      </motion.div>

      {/* Settings Sections */}
      {settingSections.map((section, sectionIndex) => (
        <motion.div
          key={section.title}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 + sectionIndex * 0.05 }}
        >
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 px-1">
            {section.title}
          </h3>
          <Card padding="none">
            {section.items.map((item, itemIndex) => (
              <div
                key={item.label}
                className={cn(
                  'flex items-center gap-4 px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors',
                  itemIndex !== section.items.length - 1 && 'border-b border-gray-100'
                )}
                onClick={() => item.action === 'toggle' && handleToggle(sectionIndex, itemIndex)}
              >
                <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600">
                  {item.icon}
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{item.label}</p>
                  <p className="text-xs text-gray-500">{item.description}</p>
                </div>
                {item.action === 'toggle' && (
                  <button
                    className={cn(
                      'w-12 h-7 rounded-full transition-colors relative',
                      item.value ? 'bg-primary-500' : 'bg-gray-300'
                    )}
                  >
                    <motion.div
                      className="absolute top-1 w-5 h-5 bg-white rounded-full shadow"
                      animate={{ left: item.value ? 24 : 4 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    />
                  </button>
                )}
                {item.action === 'link' && (
                  <ChevronRight className="w-5 h-5 text-gray-400" />
                )}
              </div>
            ))}
          </Card>
        </motion.div>
      ))}

      {/* Danger Zone */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 px-1">
          Danger Zone
        </h3>
        <Card padding="none" className="border-danger-200">
          <div className="flex items-center gap-4 px-4 py-3 cursor-pointer hover:bg-red-50 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-red-600">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <p className="font-medium text-red-600">Delete Account</p>
              <p className="text-xs text-red-400">Permanently remove all data</p>
            </div>
            <ChevronRight className="w-5 h-5 text-red-400" />
          </div>
        </Card>
      </motion.div>

      {/* Version */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="text-center py-4"
      >
        <p className="text-xs text-gray-400">HealthGuard React v1.0.0</p>
        <p className="text-[10px] text-gray-300 mt-1">Made with ❤️ for your health</p>
      </motion.div>
    </div>
  )
}
