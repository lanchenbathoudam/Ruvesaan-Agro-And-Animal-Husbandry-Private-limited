import { apiClient } from './api'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AssistantReply {
  reply: string
  tools_used: string[]
}

export async function askAssistant(messages: ChatMessage[]): Promise<AssistantReply> {
  // Claude may chain several database lookups, so allow more time than the 15s default (a local model on a CPU can be slow).
  const { data } = await apiClient.post<AssistantReply>(
    '/assistant/chat/',
    { messages },
    { timeout: 180_000 },
  )
  return data
}
