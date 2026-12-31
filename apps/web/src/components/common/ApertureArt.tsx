import { clsxm } from '@afilmory/utils'
import { useId } from 'react'

export type ApertureVariant = 'gone' | 'empty' | 'narrow' | 'error' | 'lost'

const STOPS = ['1.4', '2', '2.8', '4', '5.6', '8', '11', '16', '22'] as const
const LIT_STOP: Partial<Record<ApertureVariant, (typeof STOPS)[number]>> = { empty: '1.4', narrow: '22' }
const BLADES = 7
const HOLE_RADIUS = 40
const VERTICES = Array.from({ length: BLADES }, (_, index) => {
  const angle = (index * 2 * Math.PI) / BLADES - Math.PI / 2
  return [HOLE_RADIUS * Math.cos(angle), HOLE_RADIUS * Math.sin(angle)] as const
})
const round = (value: number) => Math.round(value * 100) / 100
const HOLE = `M${VERTICES.map(([x, y]) => `${round(x)} ${round(y)}`).join(' L')} Z`
// A disc far larger than the lens with the heptagon cut out: scaling it opens and closes the hole, the rim stays covered.
const BLADE_FILL = `M-1200 0 A1200 1200 0 1 0 1200 0 A1200 1200 0 1 0 -1200 0 Z ${HOLE}`
// Each blade edge runs on from a corner of the hole, along the side before it, out past the rim.
const SEAMS = VERTICES.map(([x, y], index) => {
  const [px, py] = VERTICES[(index + BLADES - 1) % BLADES]
  const length = Math.hypot(x - px, y - py)
  return `M${round(x)} ${round(y)} L${round(x + ((x - px) / length) * 1400)} ${round(y + ((y - py) / length) * 1400)}`
}).join(' ')
const BOKEH = [
  [-150, -70, 14],
  [-118, 40, 22],
  [-170, 95, 10],
  [128, -92, 12],
  [150, 30, 26],
  [112, 104, 16],
  [-60, 128, 18],
  [40, -132, 11],
] as const

interface ApertureArtProps {
  variant: ApertureVariant
  /** lg: iris with bokeh and the f-stop scale; md: iris with bokeh; sm: the iris alone, for inline use */
  size?: 'lg' | 'md' | 'sm'
  className?: string
}

const Iris = ({ bokeh, id }: { bokeh: boolean, id: string }) => (
  <>
    {bokeh && (
      <g className="aperture-bokeh" filter={`url(#${id}-soft)`}>
        {BOKEH.map(([x, y, r], index) => (
          <circle
            key={`${x}:${y}`}
            cx={x}
            cy={y}
            r={r}
            className="fill-accent/15 stroke-accent/25"
            style={{ animationDelay: `${(index % 4) * 1.4}s` }}
          />
        ))}
      </g>
    )}
    <circle r="118" className="fill-none stroke-white/10" strokeWidth="2" />
    <circle r="108" className="fill-black/50" />
    <g clipPath={`url(#${id}-clip)`}>
      <g className="aperture-iris">
        <path d={BLADE_FILL} fillRule="evenodd" className="fill-material-opaque" />
        <path d={SEAMS} className="fill-none stroke-white/10" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={HOLE} className="fill-none stroke-white/15" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </g>
    </g>
  </>
)

/** The site's empty and error illustration: a lens aperture, each state a different setting. */
export const ApertureArt = ({ variant, size = 'lg', className }: ApertureArtProps) => {
  const lit = LIT_STOP[variant]
  const id = useId().replaceAll(':', '')
  const defs = (
    <defs>
      <clipPath id={`${id}-clip`}>
        <circle r="108" />
      </clipPath>
      <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3" />
      </filter>
    </defs>
  )

  if (size !== 'lg') {
    const pixels = size === 'md' ? 160 : 36
    const span = size === 'md' ? 200 : 122
    return (
      <svg
        data-aperture={variant}
        className={clsxm('shrink-0 overflow-visible', className)}
        width={pixels}
        height={pixels}
        viewBox={`${-span} ${-span} ${span * 2} ${span * 2}`}
        aria-hidden="true"
      >
        {defs}
        <Iris bokeh={size === 'md'} id={id} />
      </svg>
    )
  }

  return (
    <svg
      data-aperture={variant}
      className={clsxm('shrink-0 overflow-visible', className)}
      width="300"
      height="290"
      viewBox="-150 -160 300 290"
      aria-hidden="true"
    >
      {defs}
      <g className="font-mono" fontSize="10" letterSpacing="1">
        {STOPS.map((stop, index) => (
          <text
            key={stop}
            x={-128 + index * 32}
            y={-142}
            textAnchor="middle"
            className={stop === lit ? 'fill-accent' : 'fill-text-tertiary'}
          >
            {index === 0 ? `f/${stop}` : stop}
          </text>
        ))}
      </g>
      <Iris bokeh id={id} />
    </svg>
  )
}
