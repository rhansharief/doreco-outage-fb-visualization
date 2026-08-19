import { FileQuestion } from 'lucide-react'

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty-state">
      <FileQuestion aria-hidden="true" size={26} />
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  )
}
