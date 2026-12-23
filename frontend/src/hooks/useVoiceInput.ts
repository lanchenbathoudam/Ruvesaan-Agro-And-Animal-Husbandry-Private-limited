import { useEffect, useRef, useState } from 'react'

interface Recognition {
  lang: string
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type Ctor = new () => Recognition
const w = typeof window === 'undefined' ? undefined : (window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor })
const Speech = w?.SpeechRecognition ?? w?.webkitSpeechRecognition

/** Speak into a text box using the browser's speech recognition. */
export function useVoiceInput(lang: string, onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<Recognition | null>(null)
  useEffect(() => () => ref.current?.abort(), [])

  const toggle = () => {
    if (!Speech) return
    if (listening) return ref.current?.stop()
    const rec = new Speech()
    ref.current = rec
    rec.lang = lang
    rec.interimResults = true
    rec.onresult = e => onText(Array.from(e.results, r => r[0].transcript).join(''))
    rec.onerror = e => setError(e.error === 'not-allowed' ? 'Allow microphone access to use voice.' : `Voice input did not work (${e.error}). Try again.`)
    rec.onend = () => setListening(false)
    setError(null)
    setListening(true)
    rec.start()
  }

  return { supported: Boolean(Speech), listening, error, toggle, stop: () => ref.current?.abort() }
}
