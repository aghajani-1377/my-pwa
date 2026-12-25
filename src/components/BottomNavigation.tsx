import { GitCompareArrows, House, Lightbulb, Wallet } from 'lucide-react'

export type AppSection = 'home' | 'assets' | 'market' | 'compare' | 'suggestions' | 'transaction-history' | 'asset-history'

interface BottomNavigationProps {
  active: AppSection
  onChange: (section: AppSection) => void
}

const navigationItems = [
  { id: 'home', label: 'خانه', Icon: House },
  { id: 'assets', label: 'دارایی‌ها', Icon: Wallet },
  { id: 'compare', label: 'مقایسه', Icon: GitCompareArrows },
  { id: 'suggestions', label: 'پیشنهادها', Icon: Lightbulb },
] as const

export default function BottomNavigation({ active, onChange }: BottomNavigationProps) {
  return (
    <nav className="bottom-navigation" aria-label="ناوبری اصلی">
      {navigationItems.map(({ id, label, Icon }) => (
        <button
          className={`nav-item ${active === id ? 'is-active' : ''}`}
          type="button"
          key={id}
          onClick={() => onChange(id)}
          aria-current={active === id ? 'page' : undefined}
        >
          <Icon size={19} strokeWidth={1.8} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
