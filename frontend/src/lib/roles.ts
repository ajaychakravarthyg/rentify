import type { Mode } from '../api'

/**
 * Display names for the two modes. Internally (API, database) they stay 'renter' / 'owner';
 * change the wording here and it updates everywhere.
 */
export const ROLES: Record<Mode, { name: string; short: string; emoji: string; title: string; blurb: string }> = {
  renter: {
    name: 'Borrower', short: 'Borrow', emoji: '🧳', title: 'I want to borrow',
    blurb: 'Find things nearby for a day or a week, and ask lenders for what you need.',
  },
  owner: {
    name: 'Lender', short: 'Lend', emoji: '🏠', title: 'I want to lend',
    blurb: 'Earn from things you own and see what borrowers nearby are looking for.',
  },
}
