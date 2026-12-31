import clsx from 'clsx'

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="skeleton" className={clsx('bg-accent animate-pulse rounded-md', className)} {...props} />
}

export function AppSkeleton() {
  const skeletonRows = [
    [3, 2, 4, 3],
    [2, 3, 3],
    [4, 2, 3, 2],
  ]

  return (
    <div className="min-h-screen bg-neutral-900">
      <header className="fixed top-0 right-0 left-0 z-50">
        <div className="flex h-12 items-center justify-between gap-2 px-3 lg:h-12 lg:gap-3 lg:px-4">
          {/* 左侧：头像 + 标题 + 数字 + 社交图标 */}
          <div className="flex items-center gap-2">
            {/* 头像 */}
            <Skeleton className="size-7 rounded-lg bg-neutral-700 lg:size-8" />

            {/* 标题和数字 */}
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-5 w-32 bg-neutral-700" />
              <Skeleton className="h-4 w-8 rounded-full bg-neutral-700" />
            </div>

            {/* 社交图标组 */}
            <div className="ml-2 flex items-center gap-2">
              <Skeleton className="size-4 rounded bg-neutral-700" />
              <Skeleton className="size-4 rounded bg-neutral-700" />
              <Skeleton className="size-4 rounded bg-neutral-700" />
            </div>
          </div>

          {/* 右侧工具栏 */}
          <div className="flex items-center gap-1 lg:gap-1.5">
            {/* 第一个按钮组：搜索、地图、布局 */}
            <div className="flex items-center gap-1 rounded-lg ">
              <Skeleton className="size-7 rounded bg-neutral-700 lg:size-8" />
              <Skeleton className="size-7 rounded bg-neutral-700 lg:size-8" />
              <Skeleton className="size-7 rounded bg-neutral-700 lg:size-8" />
            </div>

            {/* 第二个按钮组：登录 */}
            <div className="flex items-center gap-1 rounded-lg">
              <Skeleton className="size-7 rounded bg-neutral-700 lg:size-8" />
            </div>
          </div>
        </div>
      </header>

      <div className="h-12" />

      <main className="flex flex-col gap-1 p-1 pt-4 lg:px-4">
        {skeletonRows.map((row, rowIndex) => (
          <div key={rowIndex} className="flex h-[150px] gap-1 lg:h-[240px]">
            {row.map((grow, index) => (
              <Skeleton key={index} className="h-full rounded-none bg-neutral-800" style={{ flexGrow: grow }} />
            ))}
          </div>
        ))}
      </main>
    </div>
  )
}
