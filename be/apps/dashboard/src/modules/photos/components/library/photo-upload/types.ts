export type FileEntry = {
  index: number
  id: string
  name: string
  size: number
  previewUrl: string | null
}

export type PreviewCache = Map<string, string | null>
