import type { ActionCardKind, PouchGood } from '@tabletop/feudum'
import type { FifthCardRefusal } from './handPicks.js'
import type { SeatPaint } from './seatPaint.js'

export interface HandCardView {
    readonly kind: ActionCardKind
    readonly number: number
    readonly label: string
    readonly picked: boolean
}

/** R-3.3 */
export interface SulfurToken {
    readonly on: boolean
    readonly greyed: boolean
}

export interface HandRefusal {
    readonly card?: ActionCardKind
    readonly cause: FifthCardRefusal | 'full'
}

/** R-3.1-H1 */
export interface BottomHandView {
    readonly paint: SeatPaint
    readonly cards: readonly HandCardView[]
    readonly drafting: boolean
    readonly playing?: true
    /** R-3.14.1, R-3.14.2 */
    readonly answering?: { readonly lit?: ActionCardKind }
    /** R-3.15, R-3.15.2 */
    readonly replaying?: {
        readonly lit: readonly ActionCardKind[]
        readonly dejaVu: readonly ActionCardKind[]
    }
    /** R-3.3 */
    readonly two?: { readonly on: boolean }
    /** R-3.3 */
    readonly raised?: ActionCardKind
    /** R-3.3 */
    readonly pouchGood?: PouchGood
    /** R-3.3 */
    readonly saltpeterOn?: ActionCardKind
    readonly sulfur?: SulfurToken
    /** R-3.1, R-3.3, R-X.2 */
    readonly king?: string
    readonly refused?: HandRefusal
}
