// OpenStreetMap's public tiles are fine for development but their usage policy forbids
// production traffic. Set VITE_TILE_URL / VITE_TILE_ATTRIBUTION to a provider (MapTiler, Stadia…).
export const TILE_URL = import.meta.env.VITE_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
export const TILE_ATTRIBUTION = import.meta.env.VITE_TILE_ATTRIBUTION || '&copy; OpenStreetMap contributors'
