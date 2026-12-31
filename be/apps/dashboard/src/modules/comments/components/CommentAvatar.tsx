import { clsxm } from '@afilmory/utils'

/** 28px round avatar: the user's image, else the first letter of the name. */
export function CommentAvatar({ name, image, className }: { name: string, image?: string | null, className?: string }) {
  if (image) {
    return <img src={image} alt={name} className={clsxm('size-7 shrink-0 rounded-full object-cover', className)} />
  }
  return (
    <span
      aria-hidden
      className={clsxm(
        'bg-fill-tertiary text-text grid size-7 shrink-0 place-items-center rounded-full text-xs',
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

/** 40px photo thumbnail + title, the column every comment and report row shows. */
export function CommentPhoto({ title, thumbnailUrl }: { title: string, thumbnailUrl: string | null }) {
  return (
    <div className="hidden w-[220px] shrink-0 items-center gap-2.5 md:flex">
      <div className="bg-fill size-10 shrink-0 overflow-hidden rounded-md">
        {thumbnailUrl ? <img src={thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" /> : null}
      </div>
      <span className="text-text min-w-0 flex-1 truncate text-xs">{title}</span>
    </div>
  )
}
