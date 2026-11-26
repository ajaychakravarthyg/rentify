import type { Block } from '../api'

export function isBlocked(day: string, blocks: Block[]) {
  return blocks.some((b) => b.start_date <= day && day <= b.end_date)
}
