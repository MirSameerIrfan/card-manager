import { useRef, useState } from 'react'
import { FileUp, Sparkles } from 'lucide-react'
import { extractPaymentFn } from './dashboard.functions'
import { SMART_ADD_FILE_TYPES, localDateKey } from './dashboard-utils'
import { prepareSmartAddFile } from './smart-add-file'
import type { ExtractedPayment } from './smart-add.server'

export type SmartAddProvider = 'Gemini' | 'Claude'

/** How the privacy note names each AI */
export const smartAddProviderLabel: Record<SmartAddProvider, string> = {
  Gemini: "Gemini, Google's AI",
  Claude: "Claude, Anthropic's AI",
}

type SmartAddPanelProps = {
  /** null until the server has an AI API key: shows "coming soon" */
  provider: SmartAddProvider | null
  onFill: (payment: ExtractedPayment) => void
}

/** Paste a bill or upload a photo/PDF of it; the AI suggests the payment. */
export function SmartAddPanel({ provider, onFill }: SmartAddPanelProps) {
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [isReading, setIsReading] = useState(false)
  const [message, setMessage] = useState<{ isError: boolean; text: string } | null>(null)

  const handleFill = async () => {
    setMessage(null)
    setIsReading(true)
    try {
      // A large photo is shrunk first so it fits under the upload limit
      const upload = file ? await prepareSmartAddFile(file) : null
      if (upload && 'error' in upload) {
        setMessage({ isError: true, text: upload.error })
        return
      }
      // The user's calendar day, for due dates printed without a year
      const today = localDateKey()
      const res = await extractPaymentFn({
        data: upload ? { file: upload.file, today } : { text, today },
      })
      if (!res.success) {
        setMessage({ isError: true, text: res.error })
        return
      }
      onFill(res.payment)
      setMessage({
        isError: false,
        text: 'Filled in below. Check every field against your bill before saving.',
      })
    } catch (_error) {
      setMessage({ isError: true, text: "Couldn't read that right now. Please try again." })
    } finally {
      setIsReading(false)
    }
  }

  if (!provider) {
    return (
      <div className="space-y-1 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-gray-900">
          <Sparkles className="h-4 w-4 text-emerald-600" />
          Fill in from a bill with AI
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
            Coming soon
          </span>
        </p>
        <p className="text-sm text-gray-600">
          Soon you'll be able to paste a bill or upload a photo of it, and AI will fill in this
          form for you.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-gray-900">
        <Sparkles className="h-4 w-4 text-emerald-600" />
        Fill in from a bill with {provider}
      </p>
      <textarea
        rows={3}
        maxLength={20_000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={file !== null}
        placeholder="Paste a bill, statement, or subscription email"
        className="block w-full rounded-xl border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-900 focus:border-emerald-500 focus:ring-emerald-500 disabled:opacity-50"
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
          <FileUp className="h-4 w-4" />
          {file ? file.name : 'Or upload a photo or PDF'}
          <input
            ref={fileInput}
            type="file"
            accept={SMART_ADD_FILE_TYPES.join(',')}
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        {file ? (
          <button
            type="button"
            onClick={() => {
              setFile(null)
              // Otherwise picking the same file again fires no change event
              if (fileInput.current) fileInput.current.value = ''
            }}
            className="text-sm font-semibold text-gray-500 hover:text-gray-700"
          >
            Remove
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void handleFill()}
          disabled={isReading || (!file && !text.trim())}
          className="ml-auto rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {isReading ? 'Reading…' : 'Fill in'}
        </button>
      </div>
      {message ? (
        <p role="status" className={`text-sm ${message.isError ? 'text-rose-600' : 'text-emerald-700'}`}>
          {message.text}
        </p>
      ) : null}
      <p className="text-xs text-gray-500">
        What you add here is sent to {smartAddProviderLabel[provider]}, to read it, and isn't
        stored by MoneyScope. Don't include full card or account numbers.
      </p>
    </div>
  )
}
