import React from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Calendar, NotebookPen, Target, User } from 'lucide-react'

interface StandardNavigationProps {
  currentPage?: string
  onNavigate?: ((page: string) => void) | null
}

interface NavItem {
  id: string
  icon: React.ComponentType<{ className?: string }>
  title: string
  action: () => void
}

/**
 * Standard 5-icon navigation.
 *
 * Fixed order: Add → History → Journal → Goals → Profile
 * The current page's icon is dimmed. Buttons and gaps are smaller below
 * 380px so the five icons and a short title fit on 360px phones.
 *
 * @param currentPage - 'dashboard', 'history', 'journal', 'goals', 'profile'
 * @param onNavigate - Optional callback for custom navigation (used by AthleticTracker state-based views)
 */
const StandardNavigation: React.FC<StandardNavigationProps> = ({
  currentPage = '',
  onNavigate = null
}) => {
  const router = useRouter()

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      icon: Plus,
      title: 'Add Workout',
      action: () => onNavigate ? onNavigate('log') : router.push('/')
    },
    {
      id: 'history',
      icon: Calendar,
      title: 'History',
      action: () => onNavigate ? onNavigate('history') : router.push('/history')
    },
    {
      id: 'journal',
      icon: NotebookPen,
      title: 'Journal',
      action: () => onNavigate ? onNavigate('journal') : router.push('/journal')
    },
    {
      id: 'goals',
      icon: Target,
      title: 'Goals',
      action: () => onNavigate ? onNavigate('goals') : router.push('/goals')
    },
    {
      id: 'profile',
      icon: User,
      title: 'Profile',
      action: () => onNavigate ? onNavigate('profile') : router.push('/profile')
    }
  ]

  return (
    <div className="flex flex-none space-x-1 min-[380px]:space-x-2">
      {navItems.map((item) => {
        const Icon = item.icon
        const isCurrent = currentPage === item.id

        return (
          <button
            key={item.id}
            onClick={item.action}
            className="bg-white bg-opacity-10 backdrop-blur-sm rounded-xl p-2.5 min-[380px]:p-3 hover:bg-opacity-20 transition-all duration-200 touch-manipulation"
            title={item.title}
            aria-label={item.title}
          >
            <Icon
              className={`w-5 h-5 sm:w-6 sm:h-6 ${
                isCurrent ? 'text-white text-opacity-60' : 'text-white'
              }`}
            />
          </button>
        )
      })}
    </div>
  )
}

export default StandardNavigation
