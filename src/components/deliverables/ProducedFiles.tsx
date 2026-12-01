import { IconBrowseOutline16, IconDownloadOutline16 } from '@/components/ui'
import type { ProducedFile } from '@/types/chat'
import css from './ProducedFiles.module.css'
import { fetchWithAuth } from '@/services/api'

async function downloadArtifact(file: ProducedFile) {
  const response = await fetchWithAuth(file.download_url)
  if (!response.ok) throw new Error('Không thể tải tệp này')
  const blobUrl = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(blobUrl)
}

export interface ProducedFilesProps {
  files: ProducedFile[]
  onOpenFile?: (file: ProducedFile) => void
}

export function ProducedFiles({ files, onOpenFile }: ProducedFilesProps) {
  if (!files || files.length === 0) return null

  return (
    <div className={css.root}>
      <div className={css.header}>
        <IconBrowseOutline16 size={14} />
        <span>Tệp được tạo ({files.length}):</span>
      </div>
      <div className={css.list}>
        {files.map((file) => (
          <button
            key={file.artifact_id}
            type="button"
            className={css.chip}
            onClick={() => onOpenFile ? onOpenFile(file) : void downloadArtifact(file).catch(() => {})}
          >
            <span>{file.name}</span>
            {file.size && <span className={css.fileSize}>({file.size})</span>}
            <IconDownloadOutline16 size={12} style={{ marginLeft: 2 }} />
          </button>
        ))}
      </div>
    </div>
  )
}
