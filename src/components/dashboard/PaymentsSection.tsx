import type { ComponentType, ReactNode } from 'react'
import { Plus } from 'lucide-react'

type PaymentsSectionProps = {
  title: string
  count: number
  icon: ComponentType<{ className?: string }>
  iconClassName: string
  /** Shown in place of the cards while the section is empty, e.g. "Add a loan" */
  addLabel: string
  onAdd: () => void
  children: ReactNode
}

export function PaymentsSection({
  title,
  count,
  icon: Icon,
  iconClassName,
  addLabel,
  onAdd,
  children,
}: PaymentsSectionProps) {
  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-3 text-xl font-bold text-gray-900">
          <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${iconClassName}`}>
            <Icon className="h-5 w-5" />
          </span>
          {title}
          <span className="ml-2 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
            {count}
          </span>
        </h2>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {count === 0 ? (
          <button
            type="button"
            onClick={onAdd}
            className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gray-200 bg-white/60 p-5 text-sm font-semibold text-gray-500 transition-colors hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-700"
          >
            <Plus className="h-5 w-5" />
            {addLabel}
          </button>
        ) : (
          children
        )}
      </div>
    </section>
  )
}
