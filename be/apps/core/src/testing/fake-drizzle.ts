import { Column, getTableColumns, getTableName, is, Param, SQL, StringChunk, Table } from 'drizzle-orm'

/** One query a service ran, as the fake database saw it. */
export interface FakeQuery {
  kind: 'select' | 'insert' | 'update' | 'delete' | 'execute'
  table: string | null
  /** Rows passed to `insert().values()`. */
  values: Record<string, unknown>[]
  /** The patch passed to `update().set()`. */
  set: Record<string, unknown> | null
  /** Every value bound in the `where` clause, flattened. */
  params: unknown[]
  /** The `where` condition itself; `matchesWhere` evaluates it against a row. */
  where: SQL | null
  /** Set when `onConflictDoUpdate` / `onConflictDoNothing` was used. */
  onConflict: 'update' | 'nothing' | null
  /** The transaction the query ran in, or null outside one. */
  tx: number | null
}

export type FakeQueryHandler = (query: FakeQuery) => unknown

function collectParams(value: unknown, into: unknown[]): void {
  if (value === null || value === undefined) {
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectParams(item, into)
    }
    return
  }
  if (is(value, Param)) {
    collectParams((value as Param).value, into)
    return
  }
  if (is(value, SQL)) {
    collectParams((value as SQL).queryChunks, into)
    return
  }
  if (typeof value !== 'object') {
    into.push(value)
  }
}

function tableName(table: unknown): string | null {
  return is(table, Table) ? getTableName(table as Table) : null
}

/**
 * A stand-in for a Drizzle database that hands every query to `handler`, which plays the tables.
 * It records which transaction each query ran in, so tests can assert that writes were atomic.
 */
export function createFakeDb(
  handler: FakeQueryHandler,
  options: { snapshot?: () => unknown, restore?: (snapshot: unknown) => void } = {},
) {
  let transactions = 0

  const build = (tx: number | null) => {
    const start = (kind: FakeQuery['kind'], table: unknown) => {
      const query: FakeQuery = {
        kind,
        table: tableName(table),
        values: [],
        set: null,
        params: [],
        where: null,
        onConflict: null,
        tx,
      }
      const chain: Record<string, unknown> = {}
      const passthrough = ['orderBy', 'limit', 'offset', 'groupBy', 'innerJoin', 'leftJoin', 'returning', 'for']
      for (const name of passthrough) {
        chain[name] = () => chain
      }
      chain.from = (from: unknown) => {
        query.table = tableName(from)
        return chain
      }
      chain.where = (condition: unknown) => {
        query.where = is(condition, SQL) ? (condition as SQL) : null
        collectParams(condition, query.params)
        return chain
      }
      chain.values = (values: Record<string, unknown> | Record<string, unknown>[]) => {
        query.values = Array.isArray(values) ? values : [values]
        return chain
      }
      chain.set = (patch: Record<string, unknown>) => {
        query.set = patch
        return chain
      }
      chain.onConflictDoUpdate = () => {
        query.onConflict = 'update'
        return chain
      }
      chain.onConflictDoNothing = () => {
        query.onConflict = 'nothing'
        return chain
      }
      chain.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => {
        try {
          return Promise.resolve(handler(query)).then(resolve, reject)
        }
        catch (error) {
          return Promise.reject(error).then(resolve, reject)
        }
      }
      return chain
    }

    const db: Record<string, unknown> = {
      select: () => start('select', null),
      insert: (table: unknown) => start('insert', table),
      update: (table: unknown) => start('update', table),
      delete: (table: unknown) => start('delete', table),
      execute: async (statement: unknown) => {
        const params: unknown[] = []
        collectParams(statement, params)
        return await handler({
          kind: 'execute',
          table: null,
          values: [],
          set: null,
          params,
          where: null,
          onConflict: null,
          tx,
        })
      },
      transaction: async <T>(fn: (txDb: unknown) => Promise<T>): Promise<T> => {
        transactions += 1
        const snapshot = options.snapshot?.()
        try {
          return await fn(build(transactions))
        }
        catch (error) {
          if (snapshot !== undefined) {
            options.restore?.(snapshot)
          }
          throw error
        }
      },
    }
    return db
  }

  return build(null)
}

const JSON_PATH_PATTERN = /^((?:\s*->>?\s*'[^']+')+)\s*(=|<>)\s*$/
const JSON_SEGMENT_PATTERN = /'([^']+)'/g

function chunkText(chunk: unknown): string {
  return is(chunk, StringChunk) ? (chunk as StringChunk).value.join('') : ''
}

function columnKey(column: Column): string {
  const entry = Object.entries(getTableColumns(column.table)).find(([, value]) => value === column)
  return entry ? entry[0] : column.name
}

function boundValue(chunk: unknown): unknown {
  if (is(chunk, Param)) {
    return (chunk as Param).value
  }
  if (Array.isArray(chunk)) {
    return chunk.map(item => (is(item, Param) ? (item as Param).value : item))
  }
  return chunk
}

function compare(op: string, actual: unknown, expected: unknown): boolean {
  switch (op) {
    case '=': {
      return actual === expected
    }
    case '<>': {
      return actual !== expected
    }
    case 'in': {
      return Array.isArray(expected) && expected.includes(actual)
    }
    case 'not in': {
      return Array.isArray(expected) && !expected.includes(actual)
    }
    case 'is null': {
      return actual === null || actual === undefined
    }
    case 'is not null': {
      return actual !== null && actual !== undefined
    }
    case '<=': {
      return String(actual) <= String(expected)
    }
    case '<': {
      return String(actual) < String(expected)
    }
    case '>=': {
      return String(actual) >= String(expected)
    }
    case '>': {
      return String(actual) > String(expected)
    }
    default: {
      // Raw SQL the fake cannot read (JSON paths, functions): treated as matching.
      return true
    }
  }
}

function evaluate(node: SQL, row: Record<string, unknown>): boolean {
  const chunks = node.queryChunks
  const columnIndex = chunks.findIndex(chunk => is(chunk, Column))
  if (columnIndex >= 0) {
    const column = chunks[columnIndex] as Column
    const text = chunkText(chunks[columnIndex + 1]).trim()
    let actual = row[columnKey(column)]
    let op = text.toLowerCase()
    // A JSON path such as `->'data'->'video'->>'s3Key' = `.
    const path = JSON_PATH_PATTERN.exec(text)
    if (path) {
      for (const segment of path[1].matchAll(JSON_SEGMENT_PATTERN)) {
        actual = (actual as Record<string, unknown> | null | undefined)?.[segment[1]]
      }
      op = path[2]
    }
    return compare(op, actual, boundValue(chunks[columnIndex + 2]))
  }
  const children = chunks.filter(chunk => is(chunk, SQL)) as SQL[]
  if (children.length === 0) {
    return true
  }
  const joiners = chunks.map(chunk => chunkText(chunk).trim().toLowerCase())
  const results = children.map(child => evaluate(child, row))
  return joiners.includes('or') ? results.some(Boolean) : results.every(Boolean)
}

/** Whether a row satisfies the query's `where` clause (eq, in, is null, comparisons, and/or). */
export function matchesWhere(query: FakeQuery, row: Record<string, unknown>): boolean {
  return query.where ? evaluate(query.where, row) : true
}
