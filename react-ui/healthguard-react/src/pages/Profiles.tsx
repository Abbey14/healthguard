import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  User,
  Plus,
  Edit2,
  Trash2,
  ChevronRight,
  Shield,
  Users
} from 'lucide-react'
import { Card, Badge, Button } from '@/components/ui'
import { cn } from '@/lib/utils'

interface Profile {
  id: string
  name: string
  relation: string
  age: number
  avatar?: string
  isDefault?: boolean
}

const mockProfiles: Profile[] = [
  { id: '1', name: 'Abhishek Garg', relation: 'Self', age: 32, isDefault: true },
  { id: '2', name: 'Priya Garg', relation: 'Spouse', age: 29 },
  { id: '3', name: 'Rajesh Garg', relation: 'Father', age: 58 },
  { id: '4', name: 'Sunita Garg', relation: 'Mother', age: 55 },
]

export function Profiles() {
  const [activeProfile, setActiveProfile] = useState<string>('1')

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Family Profiles</h1>
        <p className="text-sm text-gray-500 mt-1">Manage health profiles for your family</p>
      </motion.header>

      {/* Info Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card variant="gradient">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl bg-purple-100 flex items-center justify-center flex-shrink-0">
              <Users className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Multi-Profile Support</h3>
              <p className="text-sm text-gray-600 mt-1">
                Track health data for your entire family under one account. Switch between profiles anytime.
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Profiles List */}
      <div className="space-y-3">
        {mockProfiles.map((profile, index) => (
          <motion.div
            key={profile.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + index * 0.05 }}
          >
            <Card 
              padding="sm"
              className={cn(
                'cursor-pointer transition-all',
                activeProfile === profile.id && 'ring-2 ring-primary-500'
              )}
              onClick={() => setActiveProfile(profile.id)}
            >
              <div className="flex items-center gap-3">
                <div className={cn(
                  'w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-lg',
                  activeProfile === profile.id ? 'gradient-primary' : 'bg-gray-300'
                )}>
                  {profile.name.charAt(0)}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-gray-900">{profile.name}</h4>
                    {profile.isDefault && (
                      <Badge variant="primary" size="sm">Default</Badge>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {profile.relation} • {profile.age} years
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button className="w-9 h-9 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <ChevronRight className="w-5 h-5 text-gray-400" />
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Add Profile Button */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card className="border-2 border-dashed border-gray-200">
          <button className="w-full flex items-center justify-center gap-2 py-3 text-gray-500 hover:text-primary-600 transition-colors">
            <Plus className="w-5 h-5" />
            <span className="text-sm font-medium">Add Family Member</span>
          </button>
        </Card>
      </motion.div>

      {/* Privacy Note */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
      >
        <Card className="bg-blue-50 border-blue-100">
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-blue-600 mt-0.5" />
            <div>
              <h4 className="font-semibold text-gray-900 text-sm">Privacy Protected</h4>
              <p className="text-xs text-gray-600 mt-1">
                Each profile's health data is kept separate and secure. You control who can access what information.
              </p>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  )
}
