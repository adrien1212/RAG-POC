export type DocumentStatus = 'PENDING' | 'INDEXING' | 'INDEXED' | 'FAILED'

export interface SourceDocument {
  id: string
  filename: string
  mimeType: string | null
  sizeBytes: number
  status: DocumentStatus
  errorMessage: string | null
  chunkCount: number | null
  createdAt: string
  indexedAt: string | null
}

interface Page<T> {
  content: T[]
}

async function check(res: Response): Promise<Response> {
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(text || `HTTP ${res.status}`)
  }
  return res
}

export interface Conversation {
  id: string
  title: string
  createdAt: string
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  text: string
}

export async function listConversations(): Promise<Conversation[]> {
  const res = await fetch('/conversations?page=0&size=100&sort=createdAt,desc')
  const page: Page<Conversation> = await (await check(res)).json()
  return page.content
}

export async function getMessages(conversationId: string): Promise<ChatMessage[]> {
  const res = await fetch(`/conversations/${encodeURIComponent(conversationId)}/messages`)
  return (await check(res)).json()
}

export async function createConversation(): Promise<Conversation> {
  const res = await fetch('/conversations', { method: 'POST' })
  return (await check(res)).json()
}

/** One chunk retrieved by the RAG advisor and given to the model. */
export interface Source {
  documentId: string
  filename: string
  excerpt: string
  score: number | null
}

export interface Answer {
  text: string
  sources: Source[]
}

export async function ask(conversationId: string, question: string): Promise<Answer> {
  const res = await fetch(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  })
  return (await check(res)).json()
}

export async function listFiles(): Promise<SourceDocument[]> {
  const res = await fetch('/files?page=0&size=100&sort=createdAt,desc')
  const page: Page<SourceDocument> = await (await check(res)).json()
  return page.content
}

export async function uploadFile(file: File): Promise<void> {
  const body = new FormData()
  body.append('file', file)
  await check(await fetch('/files', { method: 'POST', body }))
}

export async function deleteFile(id: string): Promise<void> {
  const res = await fetch(`/files/${id}`, { method: 'DELETE' })
  if (res.status === 409) throw new Error('Document is being indexed, try again later.')
  if (res.status === 404) throw new Error('Document not found.')
  await check(res)
}
