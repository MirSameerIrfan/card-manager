// Browser-only: turns a file the user picked into what the Smart add server
// functions take.
import {
  checkSmartAddFile,
  isSmartAddFileType,
  type SmartAddFileType,
} from './dashboard-utils'

// Plenty to read a bill, and a phone photo shrinks to a few hundred KB
const MAX_IMAGE_SIDE = 2000
// Photos smaller than this, and already within MAX_IMAGE_SIDE, are sent as-is
const SHRINK_ABOVE_BYTES = 1_500_000

const readAsBase64 = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    // A data URL: "data:<type>;base64,<data>"
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file'))
    reader.readAsDataURL(file)
  })

/**
 * A large photo redrawn as a JPEG at most MAX_IMAGE_SIDE pixels on its longest
 * side, so phone camera photos fit under the upload limit. Anything that
 * can't be redrawn is returned unchanged.
 */
async function shrinkImage(
  file: File,
  type: SmartAddFileType,
): Promise<{ blob: Blob; type: SmartAddFileType }> {
  const original = { blob: file, type }
  if (type === 'application/pdf' || typeof createImageBitmap !== 'function') return original
  try {
    // Applies the photo's EXIF rotation
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.size <= SHRINK_ABOVE_BYTES) {
      bitmap.close()
      return original
    }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext('2d')
    if (!context) {
      bitmap.close()
      return original
    }
    // JPEG has no transparency; a transparent screenshot would turn black
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    )
    return blob && blob.size < file.size ? { blob, type: 'image/jpeg' } : original
  } catch {
    return original
  }
}

/** The file as base64 for the server, or why it can't be used. */
export async function prepareSmartAddFile(
  file: File,
): Promise<{ file: { mediaType: SmartAddFileType; data: string } } | { error: string }> {
  if (!isSmartAddFileType(file.type)) {
    return { error: checkSmartAddFile(file) ?? 'Use a JPG, PNG, or WebP photo, or a PDF.' }
  }
  const { blob, type } = await shrinkImage(file, file.type)
  const error = checkSmartAddFile({ type, size: blob.size })
  if (error) return { error }
  return { file: { mediaType: type, data: await readAsBase64(blob) } }
}
