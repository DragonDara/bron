import { Upload } from 'lucide-react'
import {
  type ChangeEvent,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Button, cn } from '@ury/ui'
import { MENU_BACKGROUND_PATTERNS, MENU_BACKGROUND_PHOTOS } from '../backgrounds'
import { ImageLibraryContext } from './editor-context'

export function BackgroundSetting({
  value,
  onChange,
}: {
  value: unknown
  onChange: (value: string) => void
}) {
  const { upload, list } = useContext(ImageLibraryContext)
  const input = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [library, setLibrary] = useState<string[]>([])

  useEffect(() => {
    if (!list) return
    let active = true
    list()
      .then((urls) => {
        if (active) setLibrary(urls)
      })
      .catch(() => {
        if (active) setError('Could not load your images.')
      })
    return () => {
      active = false
    }
  }, [list])

  const current = typeof value === 'string' && value ? value : 'none'
  const isBuiltIn =
    current === 'none' ||
    MENU_BACKGROUND_PATTERNS.some((pattern) => pattern.value === current) ||
    MENU_BACKGROUND_PHOTOS.some((photo) => photo.value === current)
  const images = [...new Set(isBuiltIn ? library : [current, ...library])]

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !upload) return
    setUploading(true)
    setError('')
    try {
      const url = await upload(file)
      setLibrary((urls) => [url, ...urls])
      onChange(url)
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
      <Tiles>
        {[{ value: 'none', label: 'Solid', url: undefined }, ...MENU_BACKGROUND_PATTERNS].map(
          (option) => (
            <Tile
              key={option.value}
              label={option.label}
              preview={option.url}
              pressed={current === option.value}
              onClick={() => onChange(option.value)}
            />
          ),
        )}
      </Tiles>
      <details className="rounded-md border border-border">
        <summary className="cursor-pointer select-none px-2 py-1.5 text-xs font-semibold">
          Photos
        </summary>
        <div className="max-h-64 overflow-y-auto p-1.5">
          <Tiles>
            {MENU_BACKGROUND_PHOTOS.map((photo) => (
              <Tile
                key={photo.value}
                label={photo.label}
                preview={photo.thumbnail}
                pressed={current === photo.value}
                onClick={() => onChange(photo.value)}
              />
            ))}
          </Tiles>
        </div>
      </details>
      {images.length > 0 && (
        <div className="space-y-1">
          <span className="text-xs font-semibold">My images</span>
          <Tiles>
            {images.map((url, index) => (
              <Tile
                key={url}
                label={`Image ${index + 1}`}
                preview={url}
                pressed={current === url}
                onClick={() => onChange(url)}
              />
            ))}
          </Tiles>
        </div>
      )}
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

function Tiles({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-3 gap-1.5">{children}</div>
}

function Tile({
  label,
  preview,
  pressed,
  onClick,
}: {
  label: string
  preview: string | undefined
  pressed: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        'overflow-hidden rounded-md border text-center text-xs',
        pressed ? 'border-primary ring-1 ring-primary' : 'border-border',
      )}
      onClick={onClick}
    >
      <span aria-hidden className="block h-10 bg-muted">
        {preview && (
          <img src={preview} alt="" loading="lazy" className="size-full object-cover" />
        )}
      </span>
      <span className="block truncate px-1 py-0.5">{label}</span>
    </button>
  )
}
