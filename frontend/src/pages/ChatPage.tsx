import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowUp, ChevronRight, FileText, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ask, createConversation, getMessages, listConversations, listFiles, type Source } from '../api'

interface Message {
  role: 'user' | 'assistant' | 'error'
  text: string
  // Only on answers received in this session: sources aren't saved in the history
  sources?: Source[]
}

function formatWhen(iso: string) {
  const d = new Date(iso)
  const sameDay = d.toDateString() === new Date().toDateString()
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export default function ChatPage({ onOpenDocuments }: { onOpenDocuments: () => void }) {
  const queryClient = useQueryClient()
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  // Created lazily on the first question, then sent with every follow-up
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  // Conversation the user selected last: ignores history responses that arrive too late
  const selectedRef = useRef<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const conversations = useQuery({ queryKey: ['conversations'], queryFn: listConversations })
  const files = useQuery({ queryKey: ['files'], queryFn: listFiles })
  const indexedCount = files.data?.filter((d) => d.status === 'INDEXED').length

  const mutation = useMutation({
    mutationFn: async (q: string) => {
      let id = conversationId
      if (!id) {
        id = (await createConversation()).id
        selectedRef.current = id
        setConversationId(id)
      }
      return ask(id, q)
    },
    onSuccess: (answer) =>
      setMessages((m) => [...m, { role: 'assistant', text: answer.text, sources: answer.sources }]),
    onError: (err) => setMessages((m) => [...m, { role: 'error', text: err.message }]),
    // The first question renames the conversation: refresh the list
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  })

  const busy = mutation.isPending || loadingHistory

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, mutation.isPending])

  function submit() {
    const q = question.trim()
    if (!q || busy) return
    setMessages((m) => [...m, { role: 'user', text: q }])
    setQuestion('')
    mutation.mutate(q)
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    submit()
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  function newConversation() {
    selectedRef.current = null
    setConversationId(null)
    setMessages([])
    setLoadingHistory(false)
    mutation.reset()
    inputRef.current?.focus()
  }

  async function selectConversation(id: string) {
    if (id === conversationId) return
    selectedRef.current = id
    setConversationId(id)
    setMessages([])
    mutation.reset()
    setLoadingHistory(true)
    try {
      const history = await getMessages(id)
      if (selectedRef.current === id) setMessages(history)
    } catch (err) {
      if (selectedRef.current === id) setMessages([{ role: 'error', text: (err as Error).message }])
    } finally {
      if (selectedRef.current === id) setLoadingHistory(false)
    }
  }

  const current = conversations.data?.find((c) => c.id === conversationId)

  return (
    <div className="flex h-full">
      {/* Conversation history */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line lg:flex">
        <div className="p-3">
          <button
            type="button"
            onClick={newConversation}
            disabled={mutation.isPending}
            className="btn w-full justify-start border border-line bg-canvas text-ink shadow-[0_1px_2px_oklch(0.3_0.02_230/0.06)] hover:enabled:bg-panel"
          >
            <Plus size={16} strokeWidth={1.75} />
            New conversation
          </button>
        </div>
        <h2 className="px-5 pt-2 pb-1.5 text-xs font-medium text-ink-3">History</h2>
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          {conversations.isPending && <ListSkeleton />}
          {conversations.isError && (
            <p className="px-2 py-1 text-xs text-danger">Couldn't load history: {conversations.error.message}</p>
          )}
          {conversations.data?.length === 0 && (
            <p className="px-2 py-1 text-xs leading-relaxed text-ink-3">
              Your conversations will appear here after the first question.
            </p>
          )}
          <ul className="flex flex-col gap-px">
            {conversations.data?.map((c) => {
              const active = c.id === conversationId
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => selectConversation(c.id)}
                    disabled={mutation.isPending}
                    title={c.title}
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full items-baseline gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-150 disabled:cursor-not-allowed ${
                      active ? 'bg-accent-soft text-accent-ink' : 'text-ink-2 hover:enabled:bg-panel hover:enabled:text-ink'
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">{c.title}</span>
                    <span className="shrink-0 text-xs text-ink-3 tabular-nums">{formatWhen(c.createdAt)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </aside>

      {/* Conversation */}
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4 md:px-6">
          <h1
            className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${
              conversations.data?.length ? 'max-lg:sr-only' : ''
            }`}
          >
            {current?.title ?? 'New conversation'}
          </h1>
          {conversations.data && conversations.data.length > 0 && (
            <select
              aria-label="Open a past conversation"
              value={conversationId ?? ''}
              onChange={(e) => (e.target.value ? selectConversation(e.target.value) : newConversation())}
              disabled={mutation.isPending}
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-2 text-sm text-ink lg:hidden"
            >
              <option value="">New conversation</option>
              {conversations.data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={newConversation}
            disabled={mutation.isPending}
            aria-label="New conversation"
            className="btn btn-ghost w-9 px-0 lg:hidden"
          >
            <Plus size={18} strokeWidth={1.75} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 md:px-6">
            {loadingHistory && <MessagesSkeleton />}

            {!loadingHistory && messages.length === 0 && (
              <EmptyState indexedCount={indexedCount} onOpenDocuments={onOpenDocuments} />
            )}

            {messages.map((msg, i) => (
              <MessageRow key={i} message={msg} />
            ))}

            {mutation.isPending && (
              <div className="flex gap-3" role="status" aria-label="Searching your documents">
                <Avatar />
                <div className="flex items-center gap-1 pt-2.5">
                  {[0, 1, 2].map((n) => (
                    <span
                      key={n}
                      className="size-1.5 animate-pulse-dot rounded-full bg-ink-3"
                      style={{ animationDelay: `${n * 160}ms` }}
                    />
                  ))}
                  <span className="ml-2 text-xs text-ink-3">Searching your documents…</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="shrink-0 px-4 pb-4 md:px-6 md:pb-6">
          <form
            onSubmit={handleSubmit}
            className="mx-auto flex max-w-3xl items-end gap-2 rounded-xl border border-line-strong bg-canvas p-2 pl-4 shadow-[0_2px_8px_-2px_oklch(0.3_0.02_230/0.08)] transition-[border-color,box-shadow] duration-150 focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)]"
          >
            <label htmlFor="question" className="sr-only">
              Your question
            </label>
            <textarea
              id="question"
              ref={inputRef}
              rows={1}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question about your documents…"
              autoFocus
              className="field-sizing-content max-h-40 min-h-9 flex-1 resize-none bg-transparent py-2 leading-normal outline-none placeholder:text-ink-3 focus-visible:outline-none"
            />
            <button
              type="submit"
              disabled={!question.trim() || busy}
              aria-label="Send"
              className="btn btn-primary w-9 shrink-0 px-0"
            >
              <ArrowUp size={18} strokeWidth={2} />
            </button>
          </form>
          <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-ink-3">
            Enter to send · Shift + Enter for a new line
          </p>
        </div>
      </section>
    </div>
  )
}

function MessageRow({ message }: { message: Message }) {
  if (message.role === 'user') {
    return (
      <div className="flex animate-rise justify-end">
        <p className="max-w-[80%] rounded-2xl rounded-br-md bg-accent-soft px-4 py-2.5 leading-relaxed whitespace-pre-wrap text-accent-ink">
          {message.text}
        </p>
      </div>
    )
  }
  if (message.role === 'error') {
    return (
      <div className="flex animate-rise gap-3" role="alert">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger">
          <AlertCircle size={15} strokeWidth={2} />
        </span>
        <div className="min-w-0 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-danger">
          <p className="font-medium">The answer couldn't be generated.</p>
          <p className="mt-0.5 text-xs break-words">{message.text}</p>
        </div>
      </div>
    )
  }
  return (
    <div className="flex animate-rise gap-3">
      <Avatar />
      <div className="flex max-w-[68ch] min-w-0 flex-col gap-3 pt-1">
        <p className="text-[15px] leading-7 whitespace-pre-wrap">{message.text}</p>
        {message.sources && <Sources sources={message.sources} />}
      </div>
    </div>
  )
}

/** Passages the RAG advisor retrieved and gave to the model for this answer. */
function Sources({ sources }: { sources: Source[] }) {
  if (sources.length === 0) {
    return <p className="text-xs text-ink-3">No passage from your documents was used.</p>
  }
  return (
    <details className="group rounded-lg border border-line text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-ink-2 select-none hover:bg-panel [&::-webkit-details-marker]:hidden">
        <ChevronRight size={14} strokeWidth={2} className="transition-transform duration-150 group-open:rotate-90" />
        {sources.length} {sources.length === 1 ? 'source' : 'sources'}
      </summary>
      <ol className="flex flex-col divide-y divide-line border-t border-line">
        {sources.map((s, i) => (
          <li key={`${s.documentId}-${i}`} className="flex flex-col gap-1 px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <FileText size={13} strokeWidth={2} className="shrink-0 text-ink-3" />
              <span className="min-w-0 flex-1 truncate font-medium text-ink-2" title={s.filename}>
                {s.filename}
              </span>
              {s.score != null && (
                <span className="shrink-0 text-ink-3 tabular-nums" title="Similarity score">
                  {Math.round(s.score * 100)}%
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed whitespace-pre-wrap text-ink-3">{s.excerpt}</p>
          </li>
        ))}
      </ol>
    </details>
  )
}

function Avatar() {
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-white" aria-hidden="true">
      <FileText size={14} strokeWidth={2} />
    </span>
  )
}

function EmptyState({ indexedCount, onOpenDocuments }: { indexedCount?: number; onOpenDocuments: () => void }) {
  const noDocs = indexedCount === 0
  return (
    <div className="mx-auto mt-[12vh] max-w-md text-center">
      <h2 className="text-xl font-semibold tracking-tight">
        {noDocs ? 'Add a document to get started' : 'What do you want to know?'}
      </h2>
      <p className="mt-2 leading-relaxed text-ink-2">
        {noDocs
          ? 'Answers are drawn only from documents you upload. Upload a PDF, Word file or text file, then come back here.'
          : 'Ask in plain language. The assistant searches your documents and answers only from what it finds there.'}
      </p>
      {indexedCount !== undefined && indexedCount > 0 && (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-panel px-3 py-1 text-xs text-ink-2 ring-1 ring-line">
          <span className="size-1.5 rounded-full bg-ok" />
          {indexedCount} {indexedCount === 1 ? 'document' : 'documents'} indexed
        </p>
      )}
      {noDocs && (
        <button type="button" onClick={onOpenDocuments} className="btn btn-primary mt-5">
          Upload documents
        </button>
      )}
    </div>
  )
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-2 px-2.5 py-1" aria-label="Loading history">
      {[70, 55, 80, 45].map((w) => (
        <div key={w} className="h-3.5 animate-pulse rounded bg-sunken" style={{ width: `${w}%` }} />
      ))}
    </div>
  )
}

function MessagesSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-label="Loading messages">
      <div className="ml-auto h-10 w-2/5 animate-pulse rounded-2xl bg-sunken" />
      <div className="flex gap-3">
        <div className="size-7 animate-pulse rounded-lg bg-sunken" />
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <div className="h-3.5 w-11/12 animate-pulse rounded bg-sunken" />
          <div className="h-3.5 w-4/5 animate-pulse rounded bg-sunken" />
          <div className="h-3.5 w-3/5 animate-pulse rounded bg-sunken" />
        </div>
      </div>
    </div>
  )
}
