import React, { useEffect, useRef, useState } from 'react'
import { Bot, Mic, Send, Square, Sparkles, Trash2, User as UserIcon } from 'lucide-react'
import { askAssistant, ChatMessage } from '../services/assistantApi'
import { extractApiError } from '../services/api'
import { useVoiceInput } from '../hooks/useVoiceInput'
import { useI18n } from '../context/I18nContext'
import { useIsCoarsePointer } from '../hooks/useMediaQuery'

const SUGGESTIONS = [
  'How much milk did we produce this month?',
  'Which 5 cows produced the most in the last 30 days?',
  'What is the outstanding balance from buyers?',
  'What did we spend on feed this month?',
  'Show profit for the last 30 days',
  'Which cows are sick or dry right now?',
]

interface UiMessage extends ChatMessage {
  id: number
  isError?: boolean
}

export const AssistantPage: React.FC = () => {
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const nextId = useRef(1)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const { language, tx } = useI18n()
  // Manipuri speech is not offered by browsers, so it listens in Indian English.
  const voice = useVoiceInput({ en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN', ta: 'ta-IN', mni: 'en-IN' }[language], setInput)
  const isTouch = useIsCoarsePointer()

  // iOS Safari does not shrink the layout when the keyboard opens, so follow the
  // visual viewport instead. Layout reads --vvh to size the chat shell.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const update = () => {
      if (vv.scale > 1.01) return // ignore pinch-zoom
      root.style.setProperty('--vvh', `${Math.round(vv.height)}px`)
      if (vv.offsetTop > 0) window.scrollTo(0, 0) // iOS pans the page up when the keyboard opens
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      root.style.removeProperty('--vvh')
      root.classList.remove('kbd-open')
    }
  }, [])

  // Grow the textarea with its content (Enter adds new lines on touch devices).
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`
  }, [input])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, isLoading])

  const send = async (text: string) => {
    voice.stop()
    const question = text.trim()
    if (!question || isLoading) return
    const userMsg: UiMessage = { id: nextId.current++, role: 'user', content: question }
    const history = [...messages, userMsg]
    setMessages(history)
    setInput('')
    setIsLoading(true)
    try {
      // Error bubbles are UI-only; never send them back to the model.
      const payload = history.filter(m => !m.isError).map(({ role, content }) => ({ role, content }))
      const res = await askAssistant(payload)
      setMessages(prev => [...prev, { id: nextId.current++, role: 'assistant', content: res.reply }])
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          id: nextId.current++,
          role: 'assistant',
          isError: true,
          content: extractApiError(err, 'The assistant could not answer. Please try again.'),
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Touch keyboards: Enter = new line, the Send button sends. Desktop: Enter sends, Shift+Enter = new line.
    if (e.key === 'Enter' && !e.shiftKey && !isTouch) {
      e.preventDefault()
      void send(input)
    }
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      <div className="assistant-head flex items-start justify-between gap-4 shrink-0">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <Sparkles size={26} className="text-emerald-600 dark:text-emerald-400" />
            Farm AI Assistant
          </h2>
          <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5 [@media(max-height:500px)]:hidden">
            Ask questions about your cows, milk, supply, payments and expenses
          </p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={() => setMessages([])}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Trash2 size={14} /> Clear
          </button>
        )}
      </div>

      <div className="glass rounded-3xl flex-1 min-h-[6rem] overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-6">
            <div className="w-14 h-14 rounded-2xl icon-chip icon-chip-emerald">
              <Bot size={28} />
            </div>
            <div>
              <p className="text-base font-semibold text-neutral-900 dark:text-white">What would you like to know?</p>
              <p className="text-xs text-neutral-500 mt-1">I read your live farm records. I can’t change any data.</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl">
              {SUGGESTIONS.map(s => (
                <button
                  key={s}
                  onClick={() => void send(s)}
                  className="px-3 py-2 rounded-full glass text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-emerald-500/10 hover:border-emerald-500/40 transition-colors cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map(m => (
            <div key={m.id} className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded-xl icon-chip icon-chip-emerald shrink-0">
                  <Bot size={16} />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                  m.role === 'user'
                    ? 'bg-emerald-600 text-white'
                    : m.isError
                      ? 'border border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                      : 'bg-black/5 dark:bg-white/10 text-neutral-900 dark:text-neutral-100'
                }`}
              >
                {m.content}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-black/10 dark:bg-white/15 flex items-center justify-center shrink-0 text-neutral-700 dark:text-neutral-200">
                  <UserIcon size={16} />
                </div>
              )}
            </div>
          ))
        )}
        {isLoading && (
          <div className="flex gap-2.5 items-center">
            <div className="w-8 h-8 rounded-xl icon-chip icon-chip-emerald shrink-0">
              <Bot size={16} />
            </div>
            <div className="rounded-2xl px-4 py-2.5 text-sm bg-black/5 dark:bg-white/10 text-neutral-500 animate-pulse">
              Checking your farm records…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={e => {
          e.preventDefault()
          void send(input)
        }}
        className="glass rounded-2xl p-2 flex items-end gap-2 shrink-0"
      >
        <textarea
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => { if (isTouch) document.documentElement.classList.add('kbd-open') }}
          onBlur={() => document.documentElement.classList.remove('kbd-open')}
          enterKeyHint={isTouch ? 'enter' : 'send'}
          autoComplete="off"
          rows={1}
          maxLength={2000}
          placeholder={voice.listening ? tx('Listening…') : tx('Ask anything')}
          aria-label="Ask the farm assistant"
          className="flex-1 resize-none bg-transparent px-3 py-2.5 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none max-h-32"
        />
        {voice.supported && (
          <button
            type="button"
            onClick={voice.toggle}
            disabled={isLoading}
            aria-label={voice.listening ? 'Stop voice input' : 'Speak your question'}
            aria-pressed={voice.listening}
            className={`w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0 ${
              voice.listening ? 'bg-rose-600 text-white' : 'glass text-neutral-700 dark:text-neutral-200'
            }`}
          >
            {voice.listening ? <Square size={16} /> : <Mic size={18} />}
          </button>
        )}
        <button
          type="submit"
          // keep focus (and the keyboard) in the textarea when Send is tapped, so the layout does not jump under the finger
          onMouseDown={e => e.preventDefault()}
          disabled={isLoading || !input.trim()}
          aria-label="Send"
          className="w-11 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        >
          <Send size={18} />
        </button>
      </form>
      {voice.error && <p role="alert" className="text-xs text-center text-rose-600 -mt-2">{voice.error}</p>}
      <p className="text-mini text-center text-neutral-500 -mt-2 shrink-0 [@media(max-height:500px)]:hidden">
        AI can make mistakes. Check important figures on the Analytics and Payments pages.
      </p>
    </div>
  )
}

export default AssistantPage
