import { type ChangeEvent, useContext, useRef, useState } from 'react'
import { Button } from '@ury/ui'
import { ImageLibraryContext } from './editor-context'

/** Cover image of a menu section. */
export function CoverSetting({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const { upload } = useContext(ImageLibraryContext)
  const input = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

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
      <span className="text-xs font-medium text-muted-foreground">Cover image</span>
      {value && <img src={value} alt="" className="h-24 w-full rounded-md object-cover" />}
      <div className="flex gap-2">
        {upload && (
          <>
            <input
              ref={input}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label="Cover image file"
              onChange={(event) => void handleFile(event)}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={uploading}
              onClick={() => input.current?.click()}
            >
              {uploading ? 'Uploading…' : 'Upload image'}
            </Button>
          </>
        )}
        {value && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange('')}>
            Remove
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
