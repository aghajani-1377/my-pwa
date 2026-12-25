import type { ReactNode } from 'react'

interface SectionTitleProps {
  title: string
  action?: ReactNode
  subtitle?: string
}

export default function SectionTitle({ title, action, subtitle }: SectionTitleProps) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}
