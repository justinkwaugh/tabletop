import type { GameAction } from '@tabletop/common'
import {
    type ActionCardKind,
    type BeadValue,
    beadValue,
    type Character,
    type CollectedLandscape,
    type CompletionCount,
    type Epoch,
    type Good,
    type GoodCounts,
    Goods,
    type GuildAction,
    type GuildId,
    GuildRanks,
    type KnightRowId,
    type KnightRowLeft,
    type LandscapeKind,
    type LocationKind,
    type MonsterId,
    type RankChange,
    type RegionId,
    type SealId,
    type SpaceId,
    type TileId,
    type VesselType,
    type WildTileSpend,
    type WritId
} from '@tabletop/feudum'
import type { ScoreColumn } from './dawnScores.js'
import { seesWrits, type Looker } from './perspective.js'

export interface Tally {
    readonly count: number
    readonly change?: 'gained' | 'spent'
}

export interface CardPart {
    readonly kind: 'card'
    readonly card: ActionCardKind
    readonly playerId: string
    /** R-3.15 It lies on that card. */
    readonly over?: 'repeat' | 'deja-vu'
    /** R-3.3 */
    readonly secondCard?: true
}

export type GuildFn = GuildAction['fn']

/** R-4.12.1, R-4.9.2, R-6.2 */
export type ScoreSource = ScoreColumn | 'voyage' | 'empire' | 'shillings' | 'charters'

export type OutcomePart =
    | { readonly kind: 'score'; readonly of: ScoreSource; readonly vp: number }
    /** R-1.4-H1 A marker of a row no seat has: its colour is the table's to say. */
    | { readonly kind: 'row-marker'; readonly rowId: KnightRowId; readonly tally: Tally }
    /** R-4.6.1 */
    | { readonly kind: 'bars'; readonly lines: CompletionCount; readonly finished: number }
    | { readonly kind: 'krud-barrel' }
    /** R-3.14-H1 The seat asked, whatever its hand. */
    | { readonly kind: 'ask'; readonly playerId: string }
    /** R-4.8.2 */
    | { readonly kind: 'swords' }
    | {
          readonly kind: 'tally'
          readonly attack: number
          readonly defence: number
          readonly won: boolean
      }
    | { readonly kind: 'die'; readonly region: RegionId }
    | { readonly kind: 'sun'; readonly epoch: Epoch }
    /** R-2.2.5 */
    | { readonly kind: 'crown'; readonly playerId: string }
    /** R-6.3 */
    | { readonly kind: 'laurel'; readonly playerId: string; readonly score: number }
    | { readonly kind: 'seats'; readonly winnerId?: string }

export type Part =
    | CardPart
    /** R-3.1 One back, whatever its size. */
    | { readonly kind: 'hand'; readonly playerId: string }
    | { readonly kind: 'forfeit'; readonly card: ActionCardKind; readonly playerId: string }
    | { readonly kind: 'seat'; readonly playerId: string }
    | {
          readonly kind: 'pawn'
          readonly playerId: string
          readonly character?: Character
          /** R-4.10.2 */
          readonly drunk?: true
          readonly lost?: true
      }
    | {
          readonly kind: 'monster'
          readonly monster: MonsterId
          readonly playerId: string
          readonly lost?: true
      }
    | { readonly kind: 'space'; readonly spaceId: SpaceId }
    | {
          readonly kind: 'location'
          readonly location: LocationKind
          readonly guild?: GuildId
          readonly lost?: true
      }
    | {
          readonly kind: 'good'
          readonly good: Good
          readonly tally?: Tally
          /** R-3.1-H1 It ends a seat's pair, so the next seat's dot stands off it. */
          readonly endsPair?: true
      }
    | { readonly kind: 'shillings'; readonly tally: Tally }
    | {
          readonly kind: 'marker'
          readonly playerId: string
          readonly tally?: Tally
          readonly ruler?: true
          readonly lost?: true
      }
    | { readonly kind: 'disc'; readonly disc: 'player' | 'reeve'; readonly playerId: string }
    | { readonly kind: 'track'; readonly track: 'voyage' | 'military'; readonly space?: number }
    | { readonly kind: 'vp'; readonly vp: number; readonly total?: true }
    | {
          readonly kind: 'guild'
          readonly guild: GuildId
          /** R-4.6.1 */
          readonly fn?: GuildFn
          /** R-4.6.4 */
          readonly number?: number
      }
    | {
          readonly kind: 'rank'
          readonly playerId: string
          readonly guild: GuildId
          readonly fell: boolean
          /** None once the seat has left the guild. */
          readonly stars: number
          readonly reeveReturned: boolean
      }
    | { readonly kind: 'seal'; readonly tally: Tally }
    /** R-5-H1 A bead that turned back over is counted, not told apart. */
    | {
          readonly kind: 'bead'
          readonly value?: BeadValue
          readonly tally?: Tally
          readonly lost?: true
      }
    /** R-4.4.4 */
    | {
          readonly kind: 'writ'
          readonly writId?: WritId
          readonly tally?: Tally
          readonly lost?: true
      }
    /** R-4.4.4 Named to the seat that put them there alone. */
    | {
          readonly kind: 'under-deck'
          readonly count: number
          readonly writIds: readonly WritId[]
      }
    | {
          readonly kind: 'tile'
          readonly tileId: TileId
          readonly landscape?: LandscapeKind
          readonly tally?: Tally
          readonly lost?: true
      }
    | { readonly kind: 'no-tile'; readonly region: RegionId; readonly lost: true }
    | { readonly kind: 'landscape'; readonly landscape: LandscapeKind }
    | {
          readonly kind: 'vessel'
          readonly vessel: VesselType
          readonly tally?: Tally
          readonly lost?: true
      }
    | { readonly kind: 'target'; readonly tally: Tally }
    | { readonly kind: 'way'; readonly way: Way }
    /** R-4.10.2 */
    | {
          readonly kind: 'barrel'
          readonly playerId: string
          readonly tally?: Tally
          readonly held?: number
      }
    | { readonly kind: 'haversack' }
    | { readonly kind: 'arrow' }
    | { readonly kind: 'none' }
    | OutcomePart

export type PartOf = { readonly [Each in Part as Each['kind']]: Each }

/** R-4.2 */
export type Way = 'road' | 'ferry' | VesselType

export type Row = readonly Part[]

export interface ActionPicture {
    readonly card?: CardPart
    readonly rows: readonly Row[]
}

/** None where its sentence says more. */
export type Drawer = (action: GameAction, looker: Looker) => ActionPicture | undefined

export type Drawn = Part | readonly Drawn[] | undefined

function isPart(drawn: Part | readonly Drawn[]): drawn is Part {
    return 'kind' in drawn
}

export function row(...parts: readonly Drawn[]): Row {
    return parts.flatMap((part): Row => {
        if (part === undefined) {
            return []
        }
        return isPart(part) ? [part] : row(...part)
    })
}

export function picture(card: CardPart | undefined, ...rows: readonly Row[]): ActionPicture {
    return { ...(card ? { card } : {}), rows: rows.filter((parts) => parts.length > 0) }
}

export const Arrow: Part = { kind: 'arrow' }
export const Nothing: Part = { kind: 'none' }

export function gained(count: number): Tally {
    return { count, change: 'gained' }
}

export function spent(count: number): Tally {
    return { count, change: 'spent' }
}

export function counted(count: number): Tally {
    return { count }
}

export function space(spaceId: SpaceId): Part {
    return { kind: 'space', spaceId }
}

export function points(vp: number | undefined): Drawn {
    return vp ? { kind: 'vp', vp } : undefined
}

export function toBarrel(playerId: string, sulfur: number | boolean | undefined): Drawn {
    return sulfur ? [Arrow, { kind: 'barrel', playerId }] : undefined
}

export function goodsRow(counts: Readonly<GoodCounts> | undefined, tally = gained): Drawn {
    return Goods.filter((good) => (counts?.[good] ?? 0) > 0).map((good) => ({
        kind: 'good',
        good,
        tally: tally(counts?.[good] ?? 0)
    }))
}

export function goodsListed(goods: readonly Good[], tally = gained): Drawn {
    return Goods.filter((good) => goods.includes(good)).map((good) => ({
        kind: 'good',
        good,
        tally: tally(goods.filter((one) => one === good).length)
    }))
}

export function cardOfPlay(
    card: ActionCardKind,
    {
        playerId,
        asRepeat,
        secondCard
    }: {
        readonly playerId: string
        readonly asRepeat?: 'repeat' | 'deja-vu'
        readonly secondCard?: true
    }
): CardPart {
    return {
        kind: 'card',
        card,
        playerId,
        ...(asRepeat ? { over: asRepeat } : {}),
        ...(secondCard ? { secondCard } : {})
    }
}

/** R-4.5 */
export function ranks(changes: readonly RankChange[] | undefined): Row {
    return (changes ?? []).map(({ guildId, playerId, from, to, reeveReturned }) => ({
        kind: 'rank',
        playerId,
        guild: guildId,
        fell:
            to === undefined ||
            (from !== undefined && GuildRanks.indexOf(to) < GuildRanks.indexOf(from)),
        stars: to === undefined ? 0 : GuildRanks.indexOf(to) + 1,
        reeveReturned: reeveReturned === true
    }))
}

/** R-1.5 */
export function tilesSpent(playerId: string, tiles: readonly WildTileSpend[] | undefined): Row {
    return row(
        ...(tiles ?? []).map(({ tileId, good, sulfurToBarrel }) => [
            { kind: 'tile' as const, tileId, tally: spent(1) },
            Arrow,
            { kind: 'good' as const, good, tally: gained(1) },
            toBarrel(playerId, sulfurToBarrel)
        ])
    )
}

/** R-4.4.4 Who looks is asked before the ids are read: a Local game holds them all. */
export function writsMoved(
    looker: Looker,
    playerId: string,
    count: number | undefined,
    ids: () => readonly WritId[] | undefined
): Drawn {
    if (!count) {
        return undefined
    }
    const named = seesWrits(looker, playerId) ? ids() : undefined
    return named && named.length > 0
        ? named.map((writId) => ({ kind: 'writ', writId, tally: gained(1) }))
        : { kind: 'writ', tally: gained(count) }
}

export function writsUnder(
    looker: Looker,
    playerId: string,
    count: number | undefined,
    ids: () => readonly WritId[] | undefined
): Drawn {
    if (!count) {
        return undefined
    }
    const named = seesWrits(looker, playerId) ? (ids() ?? []) : []
    return { kind: 'under-deck', count, writIds: named }
}

/** R-4.3.4 */
export function sharesOf(
    playerId: string,
    landscape: LandscapeKind,
    { kept, paid, rulerId, seatMarkers, rulerMarkers }: CollectedLandscape['collected']
): Drawn {
    const share = (seatId: string, count: number, markers: number | undefined): Drawn => [
        count > 0 ? givenBy(landscape, count) : undefined,
        markers ? { kind: 'marker', playerId: seatId, tally: gained(markers) } : undefined
    ]
    return [
        share(playerId, kept, seatMarkers),
        paid > 0 && rulerId !== playerId
            ? [{ kind: 'seat', playerId: rulerId }, share(rulerId, paid, rulerMarkers)]
            : undefined
    ]
}

function givenBy(landscape: LandscapeKind, count: number): Part {
    const tally = gained(count)
    switch (landscape) {
        case 'silver-mine':
            return { kind: 'shillings', tally }
        case 'archery-butt':
            return { kind: 'target', tally }
        case 'sulfur-mine':
            return { kind: 'good', good: 'sulfur', tally }
        case 'orchard':
            return { kind: 'good', good: 'food', tally }
    }
}

/**
 * An arrow keeps what it points at, with the fare paid on the way, a seat's dot what follows it,
 * and a guild's sign the lines finished on its board.
 */
export function unbroken(parts: Row): Row[] {
    const groups: Part[][] = []
    let pointing = false
    parts.forEach((part, index) => {
        if (pointing) {
            groups.at(-1)?.push(part)
        } else {
            groups.push([part])
        }
        const leads = part.kind === 'arrow' || part.kind === 'way' || part.kind === 'seat'
        const fare = pointing && part.kind === 'shillings' && part.tally.change === 'spent'
        const finishes =
            (part.kind === 'guild' || part.kind === 'bars') && parts.at(index + 1)?.kind === 'bars'
        pointing = leads || fare || finishes
    })
    return groups
}

export function guildSign(guild: GuildId, fn?: GuildFn): Part {
    return { kind: 'guild', guild, ...(fn ? { fn } : {}) }
}

export function beads(sealIds: readonly SealId[]): Drawn {
    return sealIds.map((sealId) => ({ kind: 'bead', value: beadValue(sealId) }))
}

interface GoodSpace {
    readonly id: string
    readonly good: Good
}

export function goodsAt(spaces: readonly GoodSpace[], ids: readonly string[]): Good[] {
    return ids.flatMap((id) => spaces.filter((one) => one.id === id).map(({ good }) => good))
}

/** R-1.4-H1 */
export function rowMarker({ rowId, owner }: KnightRowLeft, tally: Tally): Part {
    return 'playerId' in owner
        ? { kind: 'marker', playerId: owner.playerId, tally }
        : { kind: 'row-marker', rowId, tally }
}
