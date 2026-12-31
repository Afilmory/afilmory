/** Film-strip geometry: sprocket band, frame, frame number, sprocket band. The viewer reserves `height`. */
export const FILM_STRIP = {
  desktop: { frame: 40, height: 74 },
  mobile: { frame: 32, height: 62 },
  gap: 6,
} as const
