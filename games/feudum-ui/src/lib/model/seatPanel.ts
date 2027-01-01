import {
    type ActionCardKind,
    ActionCardKinds,
    type BeadValue,
    beadValue,
    cardOf,
    ExtraActionHandSize,
    type Good,
    Goods,
    type HydratedFeudumGameState,
    type HydratedFeudumPlayerState,
    type LandscapeKind,
    MachineState,
    type PlayedCard,
    PlayerDiscRoles,
    type PouchGood,
    type RegionId,
    tileById,
    type TileEpoch,
    type TileId,
    type VesselType,
    VesselTypes,
    WineBarrelCapacity,
    type WritId
} from '@tabletop/feudum'
import { seatsAhead } from './leaders.js'
import { handFaceShown, writFaceShown } from './perspective.js'
import { deckNoteOf } from './watching.js'

export interface SeatRibbon {
    readonly name: string
    readonly score: number
    /** R-6 The top score, alone or tied, or it has won. */
    readonly leading: boolean
    /** R-6.3 */
    readonly won: boolean
    readonly turnNumeral: number
    readonly startPlayer: boolean
    readonly deciding: boolean
}

export interface SeatCardFace {
    readonly kind: ActionCardKind
    readonly number: number
    readonly name: string
}

export interface SeatPlayedCard extends SeatCardFace {
    readonly use: PlayedCard['use']
    readonly mark: string
    /** R-3.15 It was played face up, so every seat has it. */
    readonly copied?: SeatCardFace
    readonly ended?: true
}

/** R-3.1, R-3.2, R-5.1 Another seat's hand is counted, never read; set-aside cards never show. */
export interface SeatCards {
    readonly played: readonly SeatPlayedCard[]
    readonly handFaces: readonly SeatCardFace[]
    /** R-3.1 Public, for every seat alike, and 0 for all until every hand is final. */
    readonly handCount?: number
}

export type SeatPouch =
    | { readonly status: 'empty' | 'choosing' }
    /** R-3.1-H1 Another seat's hand is final, its pouch unseen until every hand is. */
    | { readonly status: 'sealed' }
    | { readonly status: 'drafted' | 'committed'; readonly good: PouchGood }
    | {
          readonly status: 'finalised'
          readonly good: PouchGood
          readonly note: 'extra action' | 'sequential'
          readonly spent: boolean
      }

export interface SeatTile {
    readonly tileId: TileId
    readonly epoch: TileEpoch
    readonly region: RegionId
    readonly landscape: LandscapeKind
}

export interface SeatSupply {
    readonly goods: readonly { readonly good: Good; readonly count: number }[]
    readonly shillings: number
    readonly markers: number
    readonly freeDiscs: number
    readonly discsOf: number
    readonly vessels: readonly { readonly vessel: VesselType; readonly count: number }[]
    readonly tiles: readonly SeatTile[]
    readonly beads: readonly BeadValue[]
    /** R-5-H1 Only a count, for everyone: no one knows a held seal's value. */
    readonly seals: number
}

export function countedSupply(
    supply: SeatSupply,
    countOf: (cell: string) => number | undefined
): SeatSupply {
    return {
        ...supply,
        goods: supply.goods.map(({ good, count }) => ({
            good,
            count: countOf(`good:${good}`) ?? count
        })),
        shillings: countOf('shillings') ?? supply.shillings,
        markers: countOf('markers') ?? supply.markers,
        freeDiscs: countOf('discs') ?? supply.freeDiscs
    }
}

/** R-4.4.4 For another seat only the backs; for the owner only the faces. */
export interface SeatWrits {
    readonly backs: number
    readonly sealedBacks: number
    readonly faces: readonly WritId[]
    readonly sealedFaces: readonly WritId[]
    readonly deckNote?: string
}

export interface SeatPanelView {
    readonly playerId: string
    readonly other: boolean
    readonly ribbon: SeatRibbon
    readonly cards: SeatCards
    readonly pouch: SeatPouch
    readonly supply: SeatSupply
    readonly writs: SeatWrits
    readonly barrel: { readonly sulfur: number; readonly capacity: number }
    readonly pawnsInSupply: number
}

export interface SeatPanelInput {
    readonly state: HydratedFeudumGameState
    readonly playerId: string
    readonly viewerId: string | undefined
    /** Host View's explicit look at the faces. */
    readonly hostView?: boolean
    readonly nameOf: (playerId: string) => string
    /** R-3.3 The viewer's own draft, before it is finalised. */
    readonly draftedPouch?: PouchGood
    /** R-3.1 */
    readonly handOnDesk?: boolean
}

/** R-2.2.5 The seat order stays as the marker passes, so the panels keep their places. */
export function seatOrder(state: HydratedFeudumGameState): readonly string[] {
    return state.players.map(({ playerId }) => playerId)
}

/**
 * R-6, R-6.3 Every seat level with the top once any score is not 0; when the game has a result, its
 * winners and no one else.
 */
export function leadersOf(state: HydratedFeudumGameState): ReadonlySet<string> {
    if (state.result) {
        return new Set(state.winningPlayerIds)
    }
    return new Set(seatsAhead(state.players))
}

export function scoreText(score: number): string {
    return score < 0 ? `−${Math.abs(score)}` : `${score}`
}

export function scoreWords({
    score,
    leading,
    won
}: Pick<SeatRibbon, 'score' | 'leading' | 'won'>): string {
    const standing = won ? ', winner' : leading ? ', leading' : ''
    return `${scoreText(score)} vp${standing}`
}

export function useWords({ mark }: Pick<SeatPlayedCard, 'mark'>): string | undefined {
    return mark === 'regular' ? undefined : mark
}

export function cardWords(card: Pick<SeatPlayedCard, 'name' | 'mark'>): string {
    const use = useWords(card)
    return use ? `${card.name} card, ${use}` : `${card.name} card`
}

function faceOf(kind: ActionCardKind): SeatCardFace {
    return { kind, number: ActionCardKinds.indexOf(kind) + 1, name: cardOf(kind).printedName }
}

/** R-3.2, R-3.15 */
function markOf({ use, replayedKind, dejaVu }: PlayedCard): string {
    if (replayedKind) {
        return `${dejaVu ? 'Déjà Vu' : 'replayed'} ${cardOf(replayedKind).printedName}`
    }
    return use === 'defend-flip' ? 'flipped as Defend' : use
}

/** R-3.1-H1 Who has finalised is public. Outside a selection a chosen hand has left a trace. */
function handChosen(state: HydratedFeudumGameState, player: HydratedFeudumPlayerState): boolean {
    const { selection } = state.flow
    return selection
        ? selection.finalised.includes(player.playerId)
        : player.handCount > 0 || player.played.length > 0
}

function cardsOf(
    player: HydratedFeudumPlayerState,
    look: 'own' | 'faces' | 'backs',
    deskShowsHand: boolean,
    finalScored: boolean
): SeatCards {
    const played = player.played.map((card) => ({
        ...faceOf(card.kind),
        use: card.use,
        mark: markOf(card),
        ...(card.replayedKind ? { copied: faceOf(card.replayedKind) } : {})
    }))
    const facesShown = look === 'faces' || (look === 'own' && !deskShowsHand)
    return {
        played,
        handFaces: facesShown ? (player.hand ?? []).map((kind) => faceOf(kind)) : [],
        ...(finalScored ? {} : { handCount: player.handCount })
    }
}

export function withCardEnded(cards: SeatCards): SeatCards {
    const last = cards.played.length - 1
    return {
        ...cards,
        played: cards.played.map((card, at) => (at === last ? { ...card, ended: true } : card))
    }
}

function pouchOf(
    state: HydratedFeudumGameState,
    player: HydratedFeudumPlayerState,
    drafted: PouchGood | undefined,
    owner: boolean
): SeatPouch {
    if (player.pouch === 'saltpeter') {
        return {
            status: 'finalised',
            good: player.pouch,
            note: 'extra action',
            spent: player.played.length >= ExtraActionHandSize
        }
    }
    if (player.pouch === 'sulfur') {
        return {
            status: 'finalised',
            good: player.pouch,
            note: 'sequential',
            spent: player.sequentialUsed
        }
    }
    if (owner && player.committedPouch) {
        // R-3.1-H1 Its own committed good, which no other seat sees until every hand is final.
        return { status: 'committed', good: player.committedPouch }
    }
    if (!state.flow.selection) {
        return { status: 'empty' }
    }
    if (handChosen(state, player)) {
        // R-3.1-H1 Whether a good went in is the seat's own until the reveal.
        return owner ? { status: 'empty' } : { status: 'sealed' }
    }
    return drafted ? { status: 'drafted', good: drafted } : { status: 'choosing' }
}

function supplyOf(state: HydratedFeudumGameState, player: HydratedFeudumPlayerState): SeatSupply {
    return {
        goods: Goods.map((good) => ({ good, count: player.goods[good] })),
        shillings: player.shillings,
        markers: player.influenceSupply,
        freeDiscs: state.freeDiscs(player.playerId),
        discsOf: PlayerDiscRoles.shared,
        vessels: VesselTypes.map((vessel) => ({ vessel, count: player.vessels[vessel] })),
        tiles: player.regionTiles.flatMap((tileId) => {
            const tile = tileById(tileId)
            const landscape = state.tileLandscapes[tileId]
            return landscape ? [{ tileId, epoch: tile.epoch, region: tile.region, landscape }] : []
        }),
        beads: player.beads.map((sealId) => beadValue(sealId)),
        seals: player.sealCount
    }
}

function writsOf(
    state: HydratedFeudumGameState,
    player: HydratedFeudumPlayerState,
    facesShown: boolean,
    deckNoteShown: boolean
): SeatWrits {
    const deckNote = deckNoteShown ? deckNoteOf(state, player.playerId) : undefined
    return {
        backs: facesShown ? 0 : player.writCount - player.sealedCharterCount,
        sealedBacks: facesShown ? 0 : player.sealedCharterCount,
        faces: facesShown ? (player.writs ?? []) : [],
        sealedFaces: facesShown ? (player.sealedCharters ?? []) : [],
        ...(deckNote ? { deckNote } : {})
    }
}

/** R-3.1-H1 The viewer's own pouch draft shows to it alone. */
export function seatPouchOf(
    state: HydratedFeudumGameState,
    playerId: string,
    viewerId: string | undefined,
    draftedPouch?: PouchGood
): SeatPouch {
    const isOwner = viewerId === playerId
    return pouchOf(
        state,
        state.getPlayerState(playerId),
        isOwner ? draftedPouch : undefined,
        isOwner
    )
}

/** docs/hidden-information.md: nothing hidden is read unless this viewer may see it. */
export function seatPanelOf({
    state,
    playerId,
    viewerId,
    hostView = false,
    nameOf,
    draftedPouch,
    handOnDesk = false
}: SeatPanelInput): SeatPanelView {
    const player = state.getPlayerState(playerId)
    const isOwner = viewerId === playerId
    const leading = leadersOf(state).has(playerId)
    return {
        playerId,
        other: viewerId !== undefined && !isOwner,
        ribbon: {
            name: nameOf(playerId),
            score: player.score,
            leading,
            won: leading && state.result !== undefined,
            turnNumeral: state.turnManager.turnOrder.indexOf(playerId) + 1,
            startPlayer: state.startingPlayerId === playerId,
            deciding: state.activePlayerIds.includes(playerId)
        },
        cards: cardsOf(
            player,
            handFaceShown(viewerId, playerId) ? 'own' : hostView ? 'faces' : 'backs',
            handOnDesk,
            state.machineState === MachineState.EndOfGame
        ),
        pouch: seatPouchOf(state, playerId, viewerId, draftedPouch),
        supply: supplyOf(state, player),
        writs: writsOf(state, player, hostView || writFaceShown(viewerId, playerId), isOwner),
        barrel: { sulfur: player.barrel, capacity: WineBarrelCapacity },
        pawnsInSupply: player.pawns.filter(({ spaceId }) => spaceId === undefined).length
    }
}
