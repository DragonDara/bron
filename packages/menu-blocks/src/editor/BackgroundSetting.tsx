import { Upload } from 'lucide-react'
import { type ChangeEvent, useContext, useRef, useState } from 'react'
import { Button, cn } from '@ury/ui'
import { MENU_BACKGROUND_PATTERNS } from '../backgrounds'
import { ImageUploadContext } from './editor-context'

export function BackgroundSetting({
  value,
  onChange,
}: {
  value: unknown
  onChange: (value: string) => void
}) {
  const upload = useContext(ImageUploadContext)
  const input = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const current = typeof value === 'string' && value ? value : 'none'
  const custom =
    current !== 'none' &&
    !MENU_BACKGROUND_PATTERNS.some((pattern) => pattern.value === current)
  const options = [
    { value: 'none', label: 'Solid', url: undefined },
    ...MENU_BACKGROUND_PATTERNS,
    ...(custom ? [{ value: current, label: 'Your image', url: current }] : []),
  ]

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !upload) return
    setUploading(true)
    setError('')
    try {
      onChange(await upload(file))
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : 'Image upload failed.',
      )
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-2">
      <span className="text-xs font-medium text-muted-foreground">Background</span>
      <div className="grid grid-cols-3 gap-1.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={current === option.value}
            className={cn(
              'overflow-hidden rounded-md border text-center text-xs',
              current === option.value
                ? 'border-primary ring-1 ring-primary'
                : 'border-border',
            )}
            onClick={() => onChange(option.value)}
          >
            <span
              aria-hidden
              className="block h-10 bg-muted"
              style={
                option.url
                  ? { backgroundImage: `url(${JSON.stringify(option.url)})` }
                  : undefined
              }
            />
            <span className="block truncate px-1 py-0.5">{option.label}</span>
          </button>
        ))}
      </div>
      {upload && (
        <>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            aria-label="Background image file"
            onChange={(event) => void handleFile(event)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={uploading}
            onClick={() => input.current?.click()}
          >
            <Upload aria-hidden className="mr-1.5 size-4" />
            {uploading ? 'Uploading…' : 'Upload image'}
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
