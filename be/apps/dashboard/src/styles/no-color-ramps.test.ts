import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'
import { fileURLToPath } from 'node:url'

// Tenant pages use Pastel tones (bg-green/14, text-orange, …); numbered Tailwind colour ramps bypass the palette.
const RAMP_PATTERN
  = /\b(?:bg|text|border|ring|from|via|to|fill|stroke|outline|divide|color)-(?:emerald|amber|orange|red|green|blue|gray|zinc|slate|neutral|stone|sky|yellow|rose|purple|indigo|violet|teal|cyan|lime|pink|fuchsia)-\d/g
const SRC_DIR = fileURLToPath(new URL('..', import.meta.url))
const SCANNED_EXTENSIONS = ['.ts', '.tsx', '.css']
// The superadmin area keeps its own look (spec "Dashboard restructure", scope).
const EXCLUDED_SEGMENTS = new Set(['superadmin', 'super-admin'])

function collectFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      return EXCLUDED_SEGMENTS.has(entry.name) ? [] : collectFiles(path)
    }
    const scanned = SCANNED_EXTENSIONS.some(extension => entry.name.endsWith(extension))
    return scanned && !entry.name.endsWith('.test.ts') ? [path] : []
  })
}

it('tenant pages use Pastel tones, never Tailwind colour ramps', () => {
  const offenders = collectFiles(SRC_DIR).flatMap((path) => {
    const lines = readFileSync(path, 'utf8').split('\n')
    return lines.flatMap((line, index) => {
      const matches = line.match(RAMP_PATTERN)
      return matches ? [`${relative(SRC_DIR, path).split(sep).join('/')}:${index + 1} ${matches.join(', ')}`] : []
    })
  })

  assert.deepEqual(offenders, [], `${offenders.length} colour-ramp classes found:\n${offenders.join('\n')}`)
})
