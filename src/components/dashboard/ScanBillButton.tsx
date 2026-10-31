import { useRef, useState } from 'react'
import { LoaderCircle, ScanLine } from 'lucide-react'
import { scanBillFn } from './dashboard.functions'
import { SMART_ADD_FILE_TYPES, localDateKey } from './dashboard-utils'
import { prepareSmartAddFile } from './smart-add-file'
import type { ExtractedPayment } from './smart-add.server'

type ScanBillButtonProps = {
  onStart: () => void
  /** The payment was read and saved */
  onSaved: (payment: ExtractedPayment) => Promise<void>
  /** Read, but something a payment needs is missing: finish it in the form */
  onNeedsDetails: (payment: ExtractedPayment) => void
  onError: (message: string) => void
}

/**
 * "Scan a bill": pick a photo or PDF of a bill or EMI notice and the payment
 * on it is saved in one step. On a phone the picker offers the camera.
 */
export function ScanBillButton({ onStart, onSaved, onNeedsDetails, onError }: ScanBillButtonProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [isScanning, setIsScanning] = useState(false)

  const scan = async (file: File) => {
    setIsScanning(true)
    onStart()
    try {
      const upload = await prepareSmartAddFile(file)
      if ('error' in upload) {
        onError(upload.error)
        return
      }
      // The user's calendar day, for due dates printed without a year
      const res = await scanBillFn({ data: { file: upload.file, today: localDateKey() } })
      if (!res.success) onError(res.error)
      else if (res.saved) await onSaved(res.payment)
      else onNeedsDetails(res.payment)
    } catch (_error) {
      onError("Couldn't read that bill right now. Please try again.")
    } finally {
      setIsScanning(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => fileInput.current?.click()}
        disabled={isScanning}
        className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-emerald-200 bg-white px-6 py-3 text-base font-semibold text-emerald-700 shadow-sm transition-all hover:translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-70"
      >
        {isScanning ? (
          <LoaderCircle className="h-5 w-5 animate-spin" />
        ) : (
          <ScanLine className="h-5 w-5" />
        )}
        {isScanning ? 'Reading bill…' : 'Scan a Bill'}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept={SMART_ADD_FILE_TYPES.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Otherwise picking the same file again fires no change event
          e.target.value = ''
          if (file) void scan(file)
        }}
      />
    </>
  )
}
