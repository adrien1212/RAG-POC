import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, FileText, Loader2, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { deleteFile, listFiles, uploadFile, type DocumentStatus, type SourceDocument } from '../api'

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const statusStyle: Record<DocumentStatus, { label: string; className: string; dot: string }> = {
  PENDING: { label: 'Pending', className: 'bg-sunken text-ink-2', dot: 'bg-ink-3' },
  INDEXING: { label: 'Indexing', className: 'bg-warn-soft text-warn', dot: 'bg-warn animate-pulse' },
  INDEXED: { label: 'Indexed', className: 'bg-ok-soft text-ok', dot: 'bg-ok' },
  FAILED: { label: 'Failed', className: 'bg-danger-soft text-danger', dot: 'bg-danger' },
}

export default function FilesPage() {
  const queryClient = useQueryClient()
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const files = useQuery({
    queryKey: ['files'],
    queryFn: listFiles,
    // Refresh while a document is being indexed
    refetchInterval: (query) =>
      query.state.data?.some((d) => d.status === 'INDEXING') ? 2000 : false,
  })

  const upload = useMutation({
    mutationFn: uploadFile,
    onSettled: () => {
      if (inputRef.current) inputRef.current.value = ''
      return queryClient.invalidateQueries({ queryKey: ['files'] })
    },
  })

  const remove = useMutation({
    mutationFn: deleteFile,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['files'] }),
  })

  function pick(file: File | undefined) {
    if (file && !upload.isPending) upload.mutate(file)
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files?.[0])
  }

  const docs = files.data ?? []
  const total = docs.length
  const indexed = docs.filter((d) => d.status === 'INDEXED').length

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-10">
        <header className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight">Documents</h1>
          <p className="mt-1 text-ink-2">
            The assistant answers only from these files.
            {total > 0 && (
              <span className="text-ink-3 tabular-nums">
                {' '}
                {indexed} of {total} indexed.
              </span>
            )}
          </p>
        </header>

        {/* Upload */}
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`group flex cursor-pointer items-center gap-4 rounded-xl border border-dashed px-5 py-5 transition-colors duration-150 has-[:focus-visible]:border-accent has-[:focus-visible]:bg-accent-soft ${
            upload.isPending
              ? 'pointer-events-none border-line-strong bg-panel'
              : dragging
                ? 'border-accent bg-accent-soft'
                : 'border-line-strong bg-panel hover:border-accent hover:bg-accent-soft/60'
          }`}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-canvas text-accent ring-1 ring-line">
            {upload.isPending ? (
              <Loader2 size={18} strokeWidth={1.75} className="animate-spin" />
            ) : (
              <Upload size={18} strokeWidth={1.75} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">
              {upload.isPending
                ? `Uploading and indexing ${upload.variables?.name ?? ''}…`
                : 'Drop a file here, or click to choose one'}
            </span>
            <span className="mt-0.5 block text-xs text-ink-3">
              {upload.isPending
                ? 'Large files can take a minute while chunks are embedded.'
                : 'PDF, Word, text, HTML and most office formats. One file at a time.'}
            </span>
          </span>
          <input
            ref={inputRef}
            type="file"
            className="sr-only"
            disabled={upload.isPending}
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>

        {upload.isError && (
          <Notice>Upload failed: {upload.error.message}</Notice>
        )}
        {remove.isError && (
          <Notice>Couldn't delete the document: {remove.error.message}</Notice>
        )}

        {/* List */}
        <div className="mt-8">
          {files.isPending && <TableSkeleton />}
          {files.isError && <Notice>Couldn't load documents: {files.error.message}</Notice>}
          {files.data && total === 0 && (
            <div className="rounded-xl border border-line px-6 py-12 text-center">
              <FileText size={22} strokeWidth={1.5} className="mx-auto text-ink-3" />
              <p className="mt-3 font-medium">No documents yet</p>
              <p className="mt-1 text-ink-2">Upload your first file above. Once it's indexed, you can ask about it in Chat.</p>
            </div>
          )}
          {total > 0 && (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left">
                <thead className="bg-panel text-xs text-ink-2">
                  <tr className="border-b border-line">
                    <th scope="col" className="px-4 py-2.5 font-medium">Name</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                    <th scope="col" className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">Size</th>
                    <th scope="col" className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">Chunks</th>
                    <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">Uploaded</th>
                    <th scope="col" className="w-0 px-2 py-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {docs.map((doc) => (
                    <Row
                      key={doc.id}
                      doc={doc}
                      deleting={remove.isPending && remove.variables === doc.id}
                      disabled={remove.isPending}
                      onDelete={() => remove.mutate(doc.id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Row({
  doc,
  deleting,
  disabled,
  onDelete,
}: {
  doc: SourceDocument
  deleting: boolean
  disabled: boolean
  onDelete: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const status = statusStyle[doc.status]

  // Drop the confirmation if the user doesn't follow through
  useEffect(() => {
    if (!confirming) return
    const t = window.setTimeout(() => setConfirming(false), 4000)
    return () => window.clearTimeout(t)
  }, [confirming])

  return (
    <tr className={`transition-colors duration-150 hover:bg-panel/60 ${deleting ? 'opacity-50' : ''}`}>
      <td className="px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileText size={16} strokeWidth={1.5} className="shrink-0 text-ink-3" />
          <span className="font-medium [overflow-wrap:anywhere]">
            {doc.filename}
          </span>
        </div>
        {doc.status === 'FAILED' && doc.errorMessage && (
          <p className="mt-1 pl-[26px] text-xs text-danger">{doc.errorMessage}</p>
        )}
      </td>
      <td className="px-4 py-3">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${status.className}`}
        >
          <span className={`size-1.5 rounded-full ${status.dot}`} />
          {status.label}
        </span>
      </td>
      <td className="hidden px-4 py-3 text-right text-ink-2 tabular-nums sm:table-cell">{formatSize(doc.sizeBytes)}</td>
      <td className="hidden px-4 py-3 text-right text-ink-2 tabular-nums sm:table-cell">{doc.chunkCount ?? '—'}</td>
      <td className="hidden px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums md:table-cell">{formatDate(doc.createdAt)}</td>
      <td className="px-2 py-2 text-right">
        {confirming ? (
          <button
            type="button"
            onClick={() => {
              setConfirming(false)
              onDelete()
            }}
            onBlur={() => setConfirming(false)}
            autoFocus
            className="btn h-8 bg-danger px-2.5 text-xs text-white hover:enabled:bg-danger/90"
          >
            Confirm delete
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={doc.status === 'INDEXING' || disabled}
            aria-label={`Delete ${doc.filename}`}
            title={doc.status === 'INDEXING' ? 'Wait for indexing to finish' : 'Delete'}
            className="btn btn-ghost size-8 px-0 hover:enabled:bg-danger-soft hover:enabled:text-danger"
          >
            {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} strokeWidth={1.75} />}
          </button>
        )}
      </td>
    </tr>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-danger">
      <AlertCircle size={16} strokeWidth={2} className="mt-px shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  )
}

function TableSkeleton() {
  return (
    <div className="rounded-xl border border-line" aria-label="Loading documents">
      <div className="h-9 border-b border-line bg-panel" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3.5 last:border-b-0">
          <div className="h-3.5 w-1/3 animate-pulse rounded bg-sunken" />
          <div className="h-4 w-16 animate-pulse rounded-full bg-sunken" />
        </div>
      ))}
    </div>
  )
}
