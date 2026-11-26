import { useOutletContext } from 'react-router-dom'
import type { GeoPoint, Item, Mode, User, WantedRequest } from '../api'

/** Shared state for the pages inside the app shell. */
export type ShellCtx = {
  user: User; mode: Mode
  center: GeoPoint; setCenter: (p: GeoPoint) => void
  radius: number; setRadius: (r: number) => void
  category: string; setCategory: (c: string) => void
  q: string; setQ: (q: string) => void
  items: Item[]; wanted: WantedRequest[]; loading: boolean
  changed: () => void; version: number
}
export const useShell = () => useOutletContext<ShellCtx>()
