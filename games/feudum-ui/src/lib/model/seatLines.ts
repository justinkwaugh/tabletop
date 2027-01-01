import type { BeadValue, Good, VesselType } from '@tabletop/feudum'
import type {
    SeatCardFace,
    SeatPanelView,
    SeatPlayedCard,
    SeatPouch,
    SeatTile,
    SeatWrits
} from './seatPanel.js'

/** The five goods always stand on a line, so a missing good reads as 0. */
export type SeatCardsItem =
    | { readonly item: 'face'; readonly card: SeatCardFace }
    | { readonly item: 'played'; readonly card: SeatPlayedCard }
    | { readonly item: 'choosing' }

export type SeatSupplyItem =
    | { readonly item: 'good'; readonly good: Good; readonly count: number }
    | { readonly item: 'shillings'; readonly count: number }
    | { readonly item: 'seals'; readonly count: number }
    | { readonly item: 'bead'; readonly value: BeadValue }

export type SeatHoldingsItem =
    | { readonly item: 'markers'; readonly count: number }
    | { readonly item: 'discs'; readonly free: number; readonly of: number }
    | { readonly item: 'barrel'; readonly sulfur: number; readonly capacity: number }
    | { readonly item: 'writs'; readonly writs: SeatWrits; readonly count: number }
    | { readonly item: 'tile'; readonly tile: SeatTile }
    | { readonly item: 'vessel'; readonly vessel: VesselType; readonly count: number }
    | {
          readonly item: 'pouch'
          readonly pouch: Exclude<SeatPouch, { status: 'empty' | 'choosing' }>
      }

export type SeatRowItem =
    | Exclude<SeatSupplyItem, { item: 'seals' | 'bead' }>
    | { readonly item: 'markers'; readonly count: number }
    | { readonly item: 'discs'; readonly free: number }
    | Extract<SeatHoldingsItem, { item: 'tile' | 'vessel' | 'writs' | 'pouch' }>
    | Extract<SeatSupplyItem, { item: 'seals' | 'bead' }>

export interface SeatLines {
    readonly cards: readonly SeatCardsItem[]
    readonly supply: readonly SeatSupplyItem[]
    readonly holdings: readonly SeatHoldingsItem[]
    readonly row: readonly SeatRowItem[]
}

/** R-3.1, R-3.2, R-3.3 */
function cardsLine({ cards, pouch }: SeatPanelView): readonly SeatCardsItem[] {
    const choosing = pouch.status === 'choosing' || pouch.status === 'drafted'
    return [
        ...(choosing ? [{ item: 'choosing' as const }] : []),
        ...cards.handFaces.map((card) => ({ item: 'face' as const, card })),
        ...cards.played.map((card) => ({ item: 'played' as const, card }))
    ]
}

/** R-5.3, R-5-H1, R-3.11.1 */
function supplyLine({ supply }: SeatPanelView): readonly SeatSupplyItem[] {
    return [
        ...supply.goods.map(({ good, count }) => ({ item: 'good' as const, good, count })),
        { item: 'shillings', count: supply.shillings },
        ...(supply.seals > 0 ? [{ item: 'seals' as const, count: supply.seals }] : []),
        ...supply.beads.map((value) => ({ item: 'bead' as const, value }))
    ]
}

/** R-1.1, R-4.10.2, R-4.4.4 */
function holdingsLine({
    supply,
    barrel,
    writs,
    pouch
}: SeatPanelView): readonly SeatHoldingsItem[] {
    const count = writs.backs + writs.sealedBacks + writs.faces.length + writs.sealedFaces.length
    return [
        { item: 'markers', count: supply.markers },
        { item: 'discs', free: supply.freeDiscs, of: supply.discsOf },
        { item: 'barrel', ...barrel },
        { item: 'writs', writs, count },
        ...supply.tiles.map((tile) => ({ item: 'tile' as const, tile })),
        ...supply.vessels
            .filter(({ count }) => count > 0)
            .map(({ vessel, count }) => ({ item: 'vessel' as const, vessel, count })),
        ...(pouch.status === 'finalised' ||
        pouch.status === 'drafted' ||
        pouch.status === 'committed' ||
        pouch.status === 'sealed'
            ? [{ item: 'pouch' as const, pouch }]
            : [])
    ]
}

/** R-4.10.2 Its barrel is on the board, so it has none here. */
function rowLine(view: SeatPanelView): readonly SeatRowItem[] {
    const supply = supplyLine(view)
    const held = holdingsLine(view)
    const { supply: pieces } = view
    return [
        ...supply.filter(
            (entry): entry is Extract<SeatSupplyItem, { item: 'good' | 'shillings' }> =>
                entry.item === 'good' || entry.item === 'shillings'
        ),
        { item: 'markers', count: pieces.markers },
        { item: 'discs', free: pieces.freeDiscs },
        ...held.filter(
            (entry): entry is Extract<SeatHoldingsItem, { item: 'tile' | 'vessel' }> =>
                entry.item === 'tile' || entry.item === 'vessel'
        ),
        ...held.filter(
            (entry): entry is Extract<SeatHoldingsItem, { item: 'writs' }> => entry.item === 'writs'
        ),
        ...supply.filter(
            (entry): entry is Extract<SeatSupplyItem, { item: 'seals' | 'bead' }> =>
                entry.item === 'seals' || entry.item === 'bead'
        ),
        ...held.filter(
            (entry): entry is Extract<SeatHoldingsItem, { item: 'pouch' }> => entry.item === 'pouch'
        )
    ]
}

export function seatLinesOf(view: SeatPanelView): SeatLines {
    return {
        cards: cardsLine(view),
        supply: supplyLine(view),
        holdings: holdingsLine(view),
        row: rowLine(view)
    }
}

/** R-1.1 The board cannot show the pawns in supply. */
export function pawnsNoteOf({ pawnsInSupply }: SeatPanelView): string | undefined {
    return pawnsInSupply > 0
        ? `${pawnsInSupply} ${pawnsInSupply === 1 ? 'pawn' : 'pawns'} in supply`
        : undefined
}
