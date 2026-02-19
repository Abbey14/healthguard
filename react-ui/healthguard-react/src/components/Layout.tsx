import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  LayoutDashboard, 
  FileText, 
  MessageCircle, 
  BookOpen, 
  User,
  Stethoscope,
  Pill,
  FlaskConical,
  Sparkles,
  ChevronRight,
  Trophy,
  Scale,
  Calendar,
  Settings,
  CheckSquare,
  Activity,
  Watch,
  TrendingUp,
  Database,
  Search,
  Download,
  Users,
  Smartphone,
  Heart,
  type LucideIcon 
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  badge?: string
}

interface NavGroup {
  title: string
  items: NavItem[]
}

const mainNavItems: NavItem[] = [
  { path: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { path: '/records', label: 'Records', icon: FileText },
  { path: '/chat', label: 'Chat', icon: MessageCircle },
  { path: '/diary', label: 'Diary', icon: BookOpen },
  { path: '/profile', label: 'Me', icon: User },
]

const desktopNavGroups: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { path: '/insights', label: 'AI Insights', icon: Sparkles, badge: 'NEW' },
      { path: '/timeline', label: 'Timeline', icon: Calendar },
      { path: '/checklist', label: 'Daily Checklist', icon: CheckSquare },
    ]
  },
  {
    title: 'Health Data',
    items: [
      { path: '/records', label: 'Medical Records', icon: FileText },
      { path: '/my-health-data', label: 'Biomarkers', icon: Database },
      { path: '/longitudinal', label: 'Biomarker Trends', icon: TrendingUp },
      { path: '/diary', label: 'Lifestyle Diary', icon: BookOpen },
      { path: '/screening', label: 'Screening Tests', icon: FlaskConical },
      { path: '/body-composition', label: 'Body Composition', icon: Scale },
      { path: '/glucose', label: 'Glucose Tracker', icon: Activity },
    ]
  },
  {
    title: 'Health Management',
    items: [
      { path: '/medications', label: 'Medications', icon: Pill },
      { path: '/my-routine', label: 'My Routine', icon: Calendar },
      { path: '/diagnosis', label: 'Diagnosis', icon: Stethoscope },
      { path: '/treatment', label: 'Treatment', icon: Pill },
      { path: '/womens-health', label: "Women's Health", icon: Heart },
    ]
  },
  {
    title: 'Connected Devices',
    items: [
      { path: '/wearable-data', label: 'Wearable Data', icon: Watch },
      { path: '/samsung-health', label: 'Samsung Health', icon: Smartphone },
    ]
  },
  {
    title: 'Resources',
    items: [
      { path: '/research', label: 'Research', icon: Search },
      { path: '/medicine-database', label: 'Medicine Database', icon: Pill },
    ]
  },
  {
    title: 'Progress',
    items: [
      { path: '/achievements', label: 'Achievements', icon: Trophy },
    ]
  },
  {
    title: 'Data & Account',
    items: [
      { path: '/profiles', label: 'Family Profiles', icon: Users },
      { path: '/export', label: 'Export Data', icon: Download },
      { path: '/settings', label: 'Settings', icon: Settings },
      { path: '/profile', label: 'Profile', icon: User },
    ]
  }
]

export function Layout() {
  return (
    <div className="min-h-screen min-h-[100dvh] gradient-mesh">
      {/* Main Content Area */}
      <main className="pb-20 lg:pb-0 lg:pl-64">
        <div className="max-w-2xl mx-auto px-4 py-4 lg:py-6">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav />

      {/* Desktop Sidebar - Hidden on mobile */}
      <DesktopSidebar />
    </div>
  )
}

function MobileBottomNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 lg:hidden">
      <div className="glass safe-bottom">
        <div className="flex items-center justify-around h-16">
          {mainNavItems.map((item) => (
            <NavItem key={item.path} item={item} />
          ))}
        </div>
      </div>
    </nav>
  )
}

function NavItem({ item: { path, label, icon: Icon } }: { item: NavItem }) {
  return (
    <NavLink
      to={path}
      className={({ isActive }) => cn(
        'relative flex flex-col items-center justify-center gap-0.5 w-16 py-2',
        'transition-colors duration-200',
        isActive ? 'text-primary-600' : 'text-gray-400'
      )}
    >
      {({ isActive }) => (
        <>
          <AnimatePresence>
            {isActive && (
              <motion.div
                layoutId="nav-indicator"
                className="absolute -top-0.5 w-8 h-1 rounded-full gradient-primary"
                initial={false}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            )}
          </AnimatePresence>
          <Icon className="w-5 h-5" />
          <span className="text-[10px] font-medium">{label}</span>
        </>
      )}
    </NavLink>
  )
}

function DesktopSidebar() {
  return (
    <aside className="fixed left-0 top-0 bottom-0 w-64 bg-white border-r border-gray-100 hidden lg:flex flex-col z-40">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100">
        <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
          <span className="text-white text-lg">🛡️</span>
        </div>
        <div>
          <h1 className="font-display font-bold text-gray-900">HealthGuard</h1>
          <p className="text-xs text-gray-400">Your health companion</p>
        </div>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 p-3 overflow-y-auto">
        {desktopNavGroups.map((group) => (
          <div key={group.title} className="mb-4">
            <h3 className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider px-4 mb-1">
              {group.title}
            </h3>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <DesktopNavItem key={item.path} item={item} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* User section */}
      <div className="p-3 border-t border-gray-100">
        <NavLink
          to="/profile"
          className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-gray-50 cursor-pointer transition-colors"
        >
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center">
            <span className="text-white text-sm font-semibold">A</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">Abhishek</p>
            <p className="text-xs text-gray-400 truncate">Self</p>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400" />
        </NavLink>
      </div>
    </aside>
  )
}

function DesktopNavItem({ item: { path, label, icon: Icon, badge } }: { item: NavItem }) {
  return (
    <NavLink
      to={path}
      className={({ isActive }) => cn(
        'flex items-center gap-3 px-4 py-2.5 rounded-xl',
        'transition-all duration-200',
        isActive 
          ? 'bg-primary-50 text-primary-600 font-medium' 
          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
      )}
    >
      <Icon className="w-5 h-5 shrink-0" />
      <span className="flex-1">{label}</span>
      {badge && (
        <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-primary-100 text-primary-600">
          {badge}
        </span>
      )}
    </NavLink>
  )
}
