import { useQuery } from '@tanstack/react-query'
import { FileText, MessageSquare, type LucideIcon } from 'lucide-react'
import { listFiles } from '../api'

export type Page = 'chat' | 'files'

const items: { id: Page; label: string; icon: LucideIcon }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'files', label: 'Documents', icon: FileText },
]

interface Props {
  current: Page
  onSelect: (page: Page) => void
}

export default function Sidebar({ current, onSelect }: Props) {
  const files = useQuery({ queryKey: ['files'], queryFn: listFiles })
  const indexed = files.data?.filter((d) => d.status === 'INDEXED').length

  return (
    <nav
      aria-label="Main"
      className="flex shrink-0 items-center gap-1 border-b border-line bg-panel px-3 py-2 md:w-56 md:flex-col md:items-stretch md:border-r md:border-b-0 md:px-3 md:py-4"
    >
      <div className="mr-3 flex items-center gap-2.5 px-2 md:mr-0 md:mb-5">
        <Mark />
        <span className="text-[15px] font-semibold tracking-tight">Ask the docs</span>
      </div>

      {items.map(({ id, label, icon: Icon }) => {
        const active = current === id
        return (
          <button
            key={id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(id)}
            className={`btn justify-start px-2.5 ${
              active ? 'bg-canvas text-ink shadow-[0_1px_2px_oklch(0.3_0.02_230/0.08)] ring-1 ring-line' : 'btn-ghost'
            }`}
          >
            <Icon size={16} strokeWidth={1.75} className={active ? 'text-accent' : ''} />
            {label}
            {id === 'files' && indexed !== undefined && (
              <span className="ml-auto hidden rounded-md bg-sunken px-1.5 text-xs text-ink-2 tabular-nums md:inline">
                {indexed}
              </span>
            )}
          </button>
        )
      })}

      <p className="mt-auto hidden px-2.5 text-xs leading-relaxed text-ink-3 md:block">
        Answers come only from your indexed documents.
      </p>
    </nav>
  )
}

function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className="text-accent">
      <rect x="1" y="1" width="20" height="20" rx="6" fill="currentColor" />
      <path d="M6.5 8h9M6.5 11h6M6.5 14h4" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="15" cy="14" r="1.6" fill="white" />
    </svg>
  )
}
