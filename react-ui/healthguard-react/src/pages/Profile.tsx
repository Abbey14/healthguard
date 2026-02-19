import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  User, 
  Settings, 
  Bell, 
  Shield, 
  HelpCircle, 
  ChevronRight,
  LogOut,
  Moon,
  Globe,
  Smartphone,
  CreditCard,
  FileText,
  Heart,
  Users
} from 'lucide-react'
import { Card, Button } from '@/components/ui'
import { useAuthStore } from '@/stores/authStore'
import { useProfileStore } from '@/stores/profileStore'
import { cn } from '@/lib/utils'

interface MenuItem {
  id: string
  icon: React.ReactNode
  label: string
  description?: string
  badge?: string
  danger?: boolean
}

const accountItems: MenuItem[] = [
  { id: 'profile', icon: <User className="w-5 h-5" />, label: 'Health Profile', description: 'Update your health information' },
  { id: 'family', icon: <Users className="w-5 h-5" />, label: 'Family Profiles', description: 'Manage family members', badge: '3' },
  { id: 'records', icon: <FileText className="w-5 h-5" />, label: 'My Records', description: 'View all medical records' },
  { id: 'achievements', icon: <Heart className="w-5 h-5" />, label: 'Achievements', description: 'Your health milestones' },
]

const settingsItems: MenuItem[] = [
  { id: 'notifications', icon: <Bell className="w-5 h-5" />, label: 'Notifications', description: 'Manage alerts and reminders' },
  { id: 'devices', icon: <Smartphone className="w-5 h-5" />, label: 'Connected Devices', description: 'Samsung Health, wearables' },
  { id: 'privacy', icon: <Shield className="w-5 h-5" />, label: 'Privacy & Security', description: 'Data and permissions' },
  { id: 'language', icon: <Globe className="w-5 h-5" />, label: 'Language', description: 'English (India)' },
]

const supportItems: MenuItem[] = [
  { id: 'help', icon: <HelpCircle className="w-5 h-5" />, label: 'Help & Support' },
  { id: 'logout', icon: <LogOut className="w-5 h-5" />, label: 'Sign Out', danger: true },
]

export function Profile() {
  const { user, logout } = useAuthStore()
  const { activeProfile, profiles } = useProfileStore()
  const [showProfileSwitcher, setShowProfileSwitcher] = useState(false)

  const handleLogout = () => {
    logout()
    // Router will handle redirect to auth
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Profile Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <Card variant="gradient" className="overflow-hidden">
          <div className="flex items-center gap-4">
            {/* Avatar */}
            <button 
              onClick={() => setShowProfileSwitcher(!showProfileSwitcher)}
              className="relative"
            >
              <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center text-2xl font-bold text-white shadow-lg shadow-primary-500/25">
                {activeProfile?.avatar_emoji || '👤'}
              </div>
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white shadow-md flex items-center justify-center">
                <ChevronRight className="w-4 h-4 text-gray-600" />
              </div>
            </button>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <h2 className="font-display text-xl font-bold text-gray-900">
                {activeProfile?.name || 'Guest User'}
              </h2>
              <p className="text-sm text-gray-500 mt-0.5">
                {user?.email || 'guest@example.com'}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <span className="px-2 py-0.5 rounded-full bg-primary-100 text-primary-700 text-xs font-medium">
                  {activeProfile?.relationship || 'Self'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-success-50 text-success-600 text-xs font-medium">
                  Premium
                </span>
              </div>
            </div>
          </div>

          {/* Profile Switcher */}
          {showProfileSwitcher && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 pt-4 border-t border-white/20"
            >
              <p className="text-xs text-gray-500 mb-2 font-medium">Switch Profile</p>
              <div className="space-y-2">
                {profiles.map((profile) => (
                  <button
                    key={profile.id}
                    className={cn(
                      'w-full flex items-center gap-3 p-2 rounded-xl transition-colors',
                      activeProfile?.id === profile.id
                        ? 'bg-white/30'
                        : 'hover:bg-white/20'
                    )}
                  >
                    <span className="text-xl">{profile.avatar_emoji}</span>
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium text-gray-900">{profile.name}</p>
                      <p className="text-xs text-gray-500">{profile.relationship}</p>
                    </div>
                    {activeProfile?.id === profile.id && (
                      <div className="w-2 h-2 rounded-full bg-primary-500" />
                    )}
                  </button>
                ))}
                <button className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/20 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-white/30 flex items-center justify-center">
                    <User className="w-4 h-4 text-gray-600" />
                  </div>
                  <span className="text-sm font-medium text-gray-700">Add Family Member</span>
                </button>
              </div>
            </motion.div>
          )}
        </Card>
      </motion.div>

      {/* Health Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="grid grid-cols-3 gap-3"
      >
        {[
          { label: 'Reports', value: '12', icon: '📄' },
          { label: 'Insights', value: '28', icon: '💡' },
          { label: 'Streak', value: '7d', icon: '🔥' },
        ].map((stat) => (
          <Card key={stat.label} padding="sm" className="text-center">
            <span className="text-2xl">{stat.icon}</span>
            <p className="text-xl font-bold text-gray-900 mt-1">{stat.value}</p>
            <p className="text-xs text-gray-500">{stat.label}</p>
          </Card>
        ))}
      </motion.div>

      {/* Account Section */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="space-y-2"
      >
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider px-1">Account</h3>
        <Card padding="none">
          {accountItems.map((item, index) => (
            <MenuItem key={item.id} item={item} showBorder={index < accountItems.length - 1} />
          ))}
        </Card>
      </motion.section>

      {/* Settings Section */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="space-y-2"
      >
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider px-1">Settings</h3>
        <Card padding="none">
          {settingsItems.map((item, index) => (
            <MenuItem key={item.id} item={item} showBorder={index < settingsItems.length - 1} />
          ))}
        </Card>
      </motion.section>

      {/* Support Section */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="space-y-2"
      >
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider px-1">Support</h3>
        <Card padding="none">
          {supportItems.map((item, index) => (
            <MenuItem 
              key={item.id} 
              item={item} 
              showBorder={index < supportItems.length - 1}
              onClick={item.id === 'logout' ? handleLogout : undefined}
            />
          ))}
        </Card>
      </motion.section>

      {/* App Version */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="text-center pt-4"
      >
        <p className="text-xs text-gray-400">HealthGuard v0.1.0</p>
        <p className="text-xs text-gray-300 mt-1">Made with ❤️ in India</p>
      </motion.div>
    </div>
  )
}

interface MenuItemProps {
  item: MenuItem
  showBorder: boolean
  onClick?: () => void
}

function MenuItem({ item, showBorder, onClick }: MenuItemProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full flex items-center gap-4 px-4 py-3.5 transition-colors',
        showBorder && 'border-b border-gray-50',
        !item.danger && 'hover:bg-gray-50',
        item.danger && 'hover:bg-danger-50'
      )}
    >
      <div className={cn(
        'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
        item.danger ? 'bg-danger-50 text-danger-500' : 'bg-gray-100 text-gray-600'
      )}>
        {item.icon}
      </div>
      <div className="flex-1 min-w-0 text-left">
        <p className={cn(
          'font-medium',
          item.danger ? 'text-danger-600' : 'text-gray-900'
        )}>
          {item.label}
        </p>
        {item.description && (
          <p className="text-xs text-gray-500 mt-0.5">{item.description}</p>
        )}
      </div>
      {item.badge && (
        <span className="px-2 py-0.5 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold">
          {item.badge}
        </span>
      )}
      <ChevronRight className="w-5 h-5 text-gray-300 shrink-0" />
    </button>
  )
}
