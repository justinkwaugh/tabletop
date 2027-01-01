import { assertExists, type GameAction, type Point } from '@tabletop/common'
import {
    beadValue,
    followUpSeat,
    ChickenSpaces,
    FarmerPurse,
    Goods,
    GuildIds,
    GuildTrackSpaces,
    hiddenBeadCandidates,
    isAnswerAttack,
    isAnswerStarve,
    isBeginDawn,
    isScoreGame,
    type ScoreGame,
    isPlayDefend,
    isChooseStartingGoods,
    isCollectLandscapes,
    isCommitAttack,
    isDiscardWrit,
    isExplore,
    isHarvest,
    isImprove,
    keepWritsOffer,
    isFeast,
    isGuildAction,
    isKeepWrits,
    isMigrate,
    isNourish,
    isNourishPawns,
    isMove,
    isPlaceDisc,
    isPlaceStartingPawn,
    isPlaceVessel,
    isPlayMandate,
    isSpendRegionTile,
    isStoreSulfur,
    isTax,
    isTendLandscape,
    KnightMonsterIcons,
    Landscapes,
    MonkCoffer,
    ScrollSpaces,
    seatKnightRow,
    Spaces,
    tileById,
    type ActionCardKind,
    type PlayedCard,
    type BeadValue,
    type Character,
    type MonsterId,
    type ChickenSpaceId,
    type SpaceId,
    type Good,
    type HydratedFeudumGameState,
    type Landscape,
    type LandscapeKind,
    type PawnNumber,
    type RegionId,
    type SealId,
    type TileEpoch,
    type TileId,
    type VesselType,
    type WritId
} from '@tabletop/feudum'
import { knightMarkerPiece, laneOfRow } from '$lib/model/knightLanes.js'
import type { PawnMeal } from '$lib/model/nourishDraft.svelte.js'
import { writFaceShown } from '$lib/model/perspective.js'
import type { PlateChanges } from '$lib/model/tradeOnPlate.js'
import { halfKey } from '$lib/model/writMat.js'
import {
    GoodSize,
    GuildSizes,
    ImmunitySealShift,
    ImmunitySealSize,
    LandscapeSize,
    MarkerSize,
    monsterIconMarker,
    MonsterSize,
    PawnSize,
    RideDrop,
    Rider,
    StackCentres,
    StackSize,
    SupplyCorner,
    SupplyToken,
    ServiceFanStep,
    ServiceSpaces,
    TrackDiscSize,
    VoyageFanStep,
    VoyageSpaces,
    guildSlot,
    knightCell,
    rosaryBead,
    spaceGeometry,
    trackPlace,
    guildPoint,
    GuildScale
} from '$lib/utils/boardGeometry.js'
import { serviceDiscs, voyageDiscs, type TrackDisc } from '$lib/model/boardView.js'
import { planEndRun } from '$lib/model/endRun.svelte.js'
import { CloseSeconds } from '$lib/utils/growFrom.js'
import { rankMarkerAt, rankReeveAt, trackReadsDown } from '$lib/utils/rankMarkers.js'
import {
    CardFlightSeconds,
    dropsOnTheBoard,
    FastSeconds,
    FlipSeconds,
    type GoodCrossing,
    GoodGap,
    type GoodPlace,
    goodsOffTheBoard,
    type GuildsApart,
    immunityOf,
    keyOfRef,
    paysGoodsFirst,
    PieceFlight,
    pieceGap,
    placedPieces,
    type StandingSteps,
    timedWays,
    trackDiscPlace
} from './boardPlan.js'
import {
    faresOf,
    tallyTheLandscape,
    tallyThePlate,
    tallyTheVessels,
    type PlateTally
} from './plateTallies.js'
import type { DealtGood, DealtGoods } from '$lib/model/harvestDeal.js'
import {
    crossingEnd,
    landscapeChanges,
    mealEnds,
    supplyEndsOf,
    type SupplyEnds
} from './supplyEnds.js'

export type FlightRow =
    'cards' | 'pawns' | 'markers' | 'goods' | 'shillings' | 'tiles' | 'writs' | 'seals' | 'score'

/** R-5-H1 A writ's back and a red-side-up seal carry no id: the markup names nothing hidden. */
export type FlightFace =
    | { readonly kind: 'good'; readonly good: Good; readonly dealt?: true }
    /** R-4.5 */
    | {
          readonly kind: 'marker'
          readonly playerId: string
          readonly rank?: { readonly stars: number; readonly down: boolean }
      }
    | { readonly kind: 'disc'; readonly playerId: string; readonly reeve?: true }
    | { readonly kind: 'pawn'; readonly playerId: string; readonly character: Character }
    | { readonly kind: 'monster'; readonly monster: MonsterId; readonly playerId: string }
    | { readonly kind: 'shilling' }
    | { readonly kind: 'vessel'; readonly vessel: VesselType }
    | { readonly kind: 'target' }
    | {
          readonly kind: 'tile'
          readonly faceShown: boolean
          readonly epoch: TileEpoch
          readonly region: RegionId
          readonly landscape?: LandscapeKind
      }
    | { readonly kind: 'writ'; readonly faceShown: true; readonly writId: WritId }
    | { readonly kind: 'writ'; readonly faceShown: false }
    | { readonly kind: 'seal' }
    | { readonly kind: 'bead'; readonly value: BeadValue }
    | { readonly kind: 'score'; readonly playerId: string; readonly change: number }
    /** R-6.2 */
    | { readonly kind: 'sum'; readonly playerId: string; readonly vp: number }
    | { readonly kind: 'card'; readonly card: ActionCardKind; readonly playerId: string }

export type SeatPart =
    | { readonly part: 'good'; readonly good: Good }
    | {
          readonly part:
              | 'barrel'
              | 'pouch'
              | 'shillings'
              | 'markers'
              | 'discs'
              | 'pawns'
              | 'writs'
              | 'seals'
              | 'score'
              | 'hand'
              | 'cards'
      }
    | { readonly part: 'tile'; readonly tileId: TileId }
    | { readonly part: 'vessel'; readonly vessel: VesselType }
    | { readonly part: 'writ'; readonly writId: WritId }
    | { readonly part: 'bead'; readonly value: BeadValue }

export type FlightEnd =
    | {
          readonly kind: 'board'
          readonly point: Point
          readonly size: number
          readonly piece?: string
          readonly hide?: boolean
          readonly rests?: string
          /** R-4.7 */
          readonly grown?: string
      }
    | {
          readonly kind: 'seat'
          readonly playerId: string
          readonly part: SeatPart
          readonly hide?: boolean
      }
    | {
          readonly kind: 'offer'
          readonly playerId: string
          readonly writId?: WritId
          readonly hide?: boolean
      }
    | { readonly kind: 'table'; readonly size?: number }
    | {
          readonly kind: 'raised'
          readonly playerId: string
          readonly writId: WritId
          readonly half?: string
          readonly hide?: boolean
      }
    | { readonly kind: 'deck'; readonly at: 'beside' | 'under' }
    | { readonly kind: 'popup'; readonly row: string }
    /**
     * R-3.14.1 The seat's own bottom hand shows it; any other seat finds the backs on its panel's
     * band.
     */
    | { readonly kind: 'hand'; readonly playerId: string; readonly card: ActionCardKind }
    /**
     * R-3.14.1 The seat's own sees it in the played slot; any other seat among the seat's cards.
     */
    | { readonly kind: 'played'; readonly playerId: string; readonly card: ActionCardKind }
    | { readonly kind: 'goods-card'; readonly good: Good }
    /** R-4.10.2 On the board, else in its panel, else as its goods card draws it. */
    | { readonly kind: 'barrel'; readonly playerId: string }
    | { readonly kind: 'stage'; readonly playerId: string }
    | { readonly kind: 'tax'; readonly spaceId: SpaceId }
    | { readonly kind: 'seen'; readonly of: readonly FlightEnd[] }
    | {
          readonly kind: 'between'
          readonly from: FlightEnd
          readonly to: FlightEnd
          readonly share: number
      }

export interface FlightLeg {
    readonly to: FlightEnd
    readonly at: number
    readonly duration: number
    readonly arc?: boolean
    readonly turnTo?: FlightFace
    readonly fade?: boolean
    readonly squash?: boolean
    readonly clear?: boolean
}

export interface Flight {
    readonly id: string
    readonly row: FlightRow
    readonly face: FlightFace
    readonly from: FlightEnd
    readonly legs: readonly FlightLeg[]
    readonly flash?: { readonly at: number; readonly duration: number; readonly tone?: 'gold' }
    readonly standsOver?: true
    /** R-4.2.3 The crossing of its Move whose fare it is part of, from 0. */
    readonly crossing?: number
}

export interface FlightPlan {
    readonly flights: readonly Flight[]
    readonly seconds: number
    readonly tallies?: readonly PlateTally[]
    /** R-4.2.3 In seconds from the change's own start. */
    readonly fares?: readonly Flight[]
}

export interface FlightChange {
    readonly from: HydratedFeudumGameState
    readonly to: HydratedFeudumGameState
    readonly action?: GameAction
    readonly undone?: GameAction
    readonly viewerId?: string
    /** R-4.4-H5 On a shared screen, the seat whose writs lie open, faces up. */
    readonly openSeat?: string
    readonly apart?: GuildsApart
    readonly roll?: DieRoll
    readonly dealt?: DealtGoods
    readonly moving?: readonly WritId[]
    readonly collecting?: true
    /** R-4.10.1 The pawns whose meals flew as they were pressed. */
    readonly fedAhead?: readonly PawnNumber[]
    /** R-4.3.3 The tiles whose goods flew with those meals. */
    readonly tilesAhead?: readonly TileId[]
    readonly counted?: PlateChanges
    readonly reeveGrown?: boolean
    readonly standing?: StandingSteps
}

export interface DieRoll {
    readonly row: string
    readonly character: Character
}

const RollHops = [
    { share: 0.58, duration: 0.3 },
    { share: 0.88, duration: 0.22 },
    { share: 1, duration: 0.18 }
] as const
const SquashSeconds = 0.12
const PulseSeconds = 0.3

const CopySeconds = 0.45
const RowGap = 0.05
const FlashSeconds = 0.3
const PlayedHold = 0.6
const LiftSeconds = 0.3
const LiftHold = 0.3
const LiftRise = 24
const BeadSize = GuildSizes.bead * GuildScale
const RosaryBeadSize = BeadSize
const ScrollSealSize = ImmunitySealSize

const SlideSeconds = 0.25

const Deck: FlightEnd = { kind: 'board', point: SupplyCorner, size: SupplyToken }
const SealPile: FlightEnd = { kind: 'board', point: SupplyCorner, size: SupplyToken }

interface Piece {
    readonly row: FlightRow
    readonly face: FlightFace
    readonly from: FlightEnd
    readonly stops: readonly FlightEnd[]
    readonly standsOver?: true
}

class FlightBuilder {
    readonly flights: Flight[] = []

    add(
        row: FlightRow,
        face: FlightFace,
        from: FlightEnd,
        legs: readonly FlightLeg[],
        { flash, standsOver }: Pick<Flight, 'flash' | 'standsOver'> = {}
    ): number {
        this.flights.push({
            id: `${row}-${this.flights.length}`,
            row,
            face,
            from,
            legs,
            ...(flash ? { flash } : {}),
            ...(standsOver ? { standsOver } : {})
        })
        return Math.max(...legs.map(({ at, duration }) => at + duration))
    }

    fly(
        row: FlightRow,
        face: FlightFace,
        from: FlightEnd,
        to: FlightEnd,
        at: number,
        extra: Partial<FlightLeg> = {}
    ): number {
        return this.add(row, face, from, [{ to, at, duration: CopySeconds, arc: true, ...extra }])
    }

    flyPieces(pieces: readonly Piece[], at: number): number {
        const gap = pieceGap(pieces.length)
        let ends = at
        pieces.forEach(({ row, face, from, stops, standsOver }, index) => {
            const legs = stops.map((to, leg) => ({
                to,
                at: at + index * gap + leg * PieceFlight,
                duration: PieceFlight,
                arc: true
            }))
            ends = this.add(row, face, from, legs, { standsOver })
        })
        return ends
    }
}

function seatOf(playerId: string, part: SeatPart, hide = false): FlightEnd {
    return { kind: 'seat', playerId, part, ...(hide ? { hide } : {}) }
}

/** R-4.1, R-4.2 A space too full to show a pawn sends the copy to its middle. */
function pawnPlace(state: HydratedFeudumGameState, key: string, spaceId: string): Point {
    const placed = placedPieces(state).get(key)?.point
    const space = Spaces.find(({ id }) => id === spaceId)
    return placed ?? (space ? spaceGeometry(space.id).centre : SupplyCorner)
}

function rollLegs(
    face: Extract<FlightFace, { kind: 'pawn' }>,
    popup: FlightEnd,
    end: FlightEnd,
    at: number
) {
    const others = GuildIds.filter((character) => character !== face.character)
    let start = at
    const hops = RollHops.map(({ share, duration }, index): FlightLeg => {
        const last = index === RollHops.length - 1
        const leg: FlightLeg = {
            to: last ? end : { kind: 'between', from: popup, to: end, share },
            at: start,
            duration,
            arc: true,
            turnTo: last ? face : { ...face, character: others[index % others.length] }
        }
        start += duration
        return leg
    })
    return {
        legs: [...hops, { to: end, at: start, duration: SquashSeconds, squash: true }],
        flash: { at: start + SquashSeconds, duration: PulseSeconds, tone: 'gold' as const }
    }
}

function pawnsInSupply({ action, undone, viewerId }: FlightChange, playerId: string): FlightEnd {
    const own =
        playerId === viewerId &&
        [action, undone].some((one) => isMigrate(one) && one.playerId === playerId)
    return seatOf(playerId, { part: own ? 'discs' : 'pawns' })
}

function rollsFromPopup({ action, viewerId, roll }: FlightChange): boolean {
    return (
        roll !== undefined &&
        (isPlaceStartingPawn(action) || isMigrate(action)) &&
        action.playerId === viewerId
    )
}

function pawnsEntering(plan: FlightBuilder, change: FlightChange, at: number): number {
    const { from, to, viewerId, roll } = change
    const rolls = rollsFromPopup(change)
    let launch = at
    let ends = at
    for (const player of to.players) {
        const before = from.getPlayerState(player.playerId)
        for (const pawn of player.pawns) {
            const was = before.pawns.find(({ n }) => n === pawn.n)
            if (was?.spaceId || !pawn.spaceId || !pawn.character) {
                continue
            }
            const key = `pawn:${player.playerId}:${pawn.n}`
            const face = {
                kind: 'pawn',
                playerId: player.playerId,
                character: pawn.character
            } as const
            const end: FlightEnd = {
                kind: 'board',
                point: pawnPlace(to, key, pawn.spaceId),
                size: PawnSize,
                rests: key
            }
            if (
                roll &&
                rolls &&
                player.playerId === viewerId &&
                roll.character === pawn.character
            ) {
                const source: FlightEnd = { kind: 'popup', row: roll.row }
                const rolled = rollLegs(face, source, end, launch)
                ends = plan.add('pawns', face, source, rolled.legs, { flash: rolled.flash })
                launch += GoodGap
                continue
            }
            ends = plan.fly('pawns', face, pawnsInSupply(change, player.playerId), end, launch, {
                turnTo: face
            })
            launch += GoodGap
        }
    }
    return ends
}

function pawnsGoingHome(plan: FlightBuilder, change: FlightChange, at: number): number {
    const { from, to, action } = change
    // R-3.6 A pawn leaving by its own Migrate takes no flash; one conquered or unfed does.
    const flashes = action !== undefined && !isMigrate(action)
    let launch = at
    let ends = at
    for (const player of from.players) {
        const after = to.getPlayerState(player.playerId)
        for (const pawn of player.pawns) {
            const now = after.pawns.find(({ n }) => n === pawn.n)
            if (!pawn.spaceId || now?.spaceId || !pawn.character) {
                continue
            }
            const key = `pawn:${player.playerId}:${pawn.n}`
            const leaves = flashes ? launch + FlashSeconds : launch
            ends = plan.add(
                'pawns',
                { kind: 'pawn', playerId: player.playerId, character: pawn.character },
                {
                    kind: 'board',
                    point: pawnPlace(from, key, pawn.spaceId),
                    size: PawnSize,
                    piece: key,
                    hide: true
                },
                [
                    {
                        to: pawnsInSupply(change, player.playerId),
                        at: leaves,
                        duration: CopySeconds,
                        arc: true
                    }
                ],
                flashes
                    ? { flash: { at: launch, duration: FlashSeconds } }
                    : { standsOver: isMigrate(action) || undefined }
            )
            launch += GoodGap
        }
    }
    return ends
}

interface MarkerPlace {
    readonly piece: string
    readonly point: Point
    readonly size: number
    readonly slide?: string
    readonly rank?: { readonly stars: number; readonly down: boolean }
}

/** R-4.1.2, R-4.5, R-4.8 */
function markerPlaces(
    state: HydratedFeudumGameState,
    playerId: string
): ReadonlyMap<string, MarkerPlace> {
    const places = new Map<string, MarkerPlace>()
    const put = (place: MarkerPlace) => places.set(place.piece, place)
    for (const { id } of Spaces) {
        const { ruler, serf } = state.spaces[id]
        const geometry = spaceGeometry(id)
        const role = (name: 'ruler' | 'subject' | 'serf') =>
            put({
                piece: `marker:${id}:${name}`,
                point: geometry[name],
                size: MarkerSize,
                slide: id
            })
        if (ruler?.playerId === playerId) {
            role('ruler')
            if (ruler.subject) {
                role('subject')
            }
        }
        if (serf?.playerId === playerId) {
            role('serf')
        }
    }
    const scaled = GuildSizes.rank * GuildScale
    for (const space of GuildTrackSpaces) {
        if (state.guilds.tracks[space.guild][space.rank]?.playerId === playerId) {
            put({
                piece: `rank:${space.id}`,
                point: guildPoint(space.guild, rankMarkerAt(space.id)),
                size: scaled,
                slide: space.guild,
                rank: {
                    stars: state.statusStars(playerId, space.guild),
                    down: trackReadsDown(space.guild, 0)
                }
            })
        }
    }
    const own = seatKnightRow(state, playerId)
    if (own) {
        const lane = laneOfRow(state, own.rowId)
        for (let column = 1; column <= own.row.markers; column += 1) {
            put({
                piece: knightMarkerPiece(own.rowId, column),
                point: guildPoint('knight', knightCell(lane, column)),
                size: scaled
            })
        }
    }
    return places
}

/** R-3.7.5, R-4.9-H1 A disc that steps on slides on the board, by the board's plan. */
function flyTrackDiscs(
    plan: FlightBuilder,
    { from, to, reeveGrown = false }: FlightChange,
    at: number
): number {
    let launch = at
    let ends = at
    const fly = (disc: TrackDisc, source: FlightEnd, target: FlightEnd, duration: number) => {
        ends = plan.fly(
            'markers',
            { kind: 'disc', playerId: disc.playerId },
            source,
            target,
            launch,
            { duration }
        )
        launch += GoodGap
    }
    const tracks = [
        {
            of: voyageDiscs,
            table: VoyageSpaces,
            step: VoyageFanStep,
            duration: PieceFlight
        },
        {
            of: serviceDiscs,
            table: ServiceSpaces,
            step: ServiceFanStep,
            duration: CopySeconds
        }
    ]
    for (const { of, table, step, duration } of tracks) {
        const before = of(from)
        const after = of(to)
        const onTrack = (disc: TrackDisc, rests?: string): FlightEnd => ({
            kind: 'board',
            point: trackDiscPlace(table, disc, step),
            size: TrackDiscSize,
            ...(rests ? { rests } : {})
        })
        for (const disc of after) {
            if (!before.some(({ key }) => key === disc.key)) {
                const target = onTrack(disc, disc.key)
                fly(disc, seatOf(disc.playerId, { part: 'discs' }), target, duration)
            }
        }
        for (const disc of before) {
            if (!after.some(({ key }) => key === disc.key)) {
                const source = onTrack(disc)
                fly(disc, source, seatOf(disc.playerId, { part: 'discs' }), duration)
            }
        }
    }
    // R-4.7 One that follows its marker to another rank of the guild is the board's own slide.
    for (const space of placedReeves(from, to)) {
        const spot = reeveSpot(space.id, { rests: true, grown: reeveGrown })
        const slides = { to: spot, at: launch, duration: CopySeconds, arc: true }
        ends = launch + CopySeconds
        plan.add(
            'markers',
            { kind: 'disc', playerId: space.playerId, reeve: true },
            seatOf(space.playerId, { part: 'discs' }),
            [slides, ...(reeveGrown ? [{ to: spot, at: ends, duration: RideSeconds }] : [])]
        )
        launch += GoodGap
    }
    return ends
}

const ReeveSize = GuildSizes.reeve * GuildScale
const RideSeconds = CloseSeconds + 0.05

type BoardEnd = Extract<FlightEnd, { readonly kind: 'board' }>

function reeveSpot(
    id: string,
    { rests, grown }: { readonly rests: boolean; readonly grown: boolean }
): BoardEnd {
    const space = GuildTrackSpaces.find((each) => each.id === id)
    assertExists(space, `${id} is a guild track space`)
    return {
        kind: 'board',
        point: guildPoint(space.guild, rankReeveAt(id)),
        size: ReeveSize,
        ...(rests ? { rests: `reeve:${id}` } : {}),
        ...(grown ? { grown: id } : {})
    }
}

/** R-4.7 In seconds from the flights' start. */
export function reeveLandsAt({ flights }: Pick<FlightPlan, 'flights'>): number | undefined {
    const slides = flights.find(({ face }) => face.kind === 'disc' && face.reeve)?.legs[0]
    return slides && slides.at + slides.duration
}

/** R-4.7 Only where the seat had none in that guild before. */
function placedReeves(
    from: HydratedFeudumGameState,
    to: HydratedFeudumGameState
): { readonly id: string; readonly playerId: string }[] {
    return GuildTrackSpaces.flatMap(({ id, guild, rank }) => {
        const held = to.guilds.tracks[guild][rank]
        if (!held?.reeve) {
            return []
        }
        const before = from.guilds.tracks[guild]
        const had = Object.values(before).some(
            (each) => each?.playerId === held.playerId && each.reeve === true
        )
        return had ? [] : [{ id, playerId: held.playerId }]
    })
}

function reeveScoreSpot(
    { from, to, action, reeveGrown = false }: FlightChange,
    playerId: string
): FlightEnd | undefined {
    if (!isPlaceDisc(action) || !action.place || action.metadata?.disc !== 'reeve') {
        return undefined
    }
    const placed = placedReeves(from, to).find((space) => space.playerId === playerId)
    return (
        placed && {
            ...reeveSpot(placed.id, { rests: false, grown: reeveGrown }),
            size: ScoreCopySize
        }
    )
}

function flyMarkers(plan: FlightBuilder, { from, to }: FlightChange, at: number): number {
    const pieces: Piece[] = []
    const tames: { readonly playerId: string; readonly icon: MonsterIcon }[] = []
    const fly = (
        playerId: string,
        source: FlightEnd,
        target: FlightEnd,
        rank?: MarkerPlace['rank']
    ) => pieces.push(markerPiece(playerId, source, target, rank))
    for (const player of to.players) {
        const { playerId } = player
        const before = markerPlaces(from, playerId)
        const after = markerPlaces(to, playerId)
        const lost = [...before.values()].filter(({ piece }) => !after.has(piece))
        const gained = [...after.values()].filter(({ piece }) => !before.has(piece))
        const slidTo = new Set(lost.map(({ slide }) => slide).filter(Boolean))
        const slidFrom = new Set(gained.map(({ slide }) => slide).filter(Boolean))
        tames.push(...tamedBy({ from, to }, playerId).map((icon) => ({ playerId, icon })))
        const left = to.getPlayerState(playerId).influenceSupply === 0
        for (const place of gained) {
            if (place.piece.startsWith('knight:') || (place.slide && slidTo.has(place.slide))) {
                continue
            }
            fly(
                playerId,
                seatOf(playerId, { part: 'markers' }, left),
                {
                    kind: 'board',
                    point: place.point,
                    size: place.size,
                    rests: place.piece
                },
                place.rank
            )
        }
        for (const place of lost) {
            if (place.slide && slidFrom.has(place.slide)) {
                continue
            }
            fly(
                playerId,
                {
                    kind: 'board',
                    point: place.point,
                    size: place.size,
                    piece: place.piece,
                    hide: true
                },
                seatOf(playerId, { part: 'markers' }),
                place.rank
            )
        }
    }
    const ends = plan.flyPieces(pieces, at)
    const held = ends + MarkersHeld
    return tames.reduce(
        (latest, { playerId, icon }) =>
            Math.max(latest, tamePaid(plan, playerId, icon, held), deployed(plan, to, icon, held)),
        ends
    )
}

type MonsterIcon = (typeof KnightMonsterIcons)[number]

function markerPiece(
    playerId: string,
    from: FlightEnd,
    to: FlightEnd,
    rank?: MarkerPlace['rank']
): Piece {
    const face: FlightFace = rank
        ? { kind: 'marker', playerId, rank }
        : { kind: 'marker', playerId }
    return { row: 'markers', face, from, stops: [to] }
}

function tamedBy(
    { from, to }: Pick<FlightChange, 'from' | 'to'>,
    playerId: string
): readonly MonsterIcon[] {
    return KnightMonsterIcons.filter(
        ({ monster }) =>
            to.monsters[monster].playerId === playerId &&
            from.monsters[monster].playerId !== playerId
    )
}

/**
 * R-3.12.2, R-4.3.4 What the supply gained past the markers that came home to it from the board.
 */
function grantedMarkers(change: FlightChange): Piece[] {
    const { from, to } = change
    const { undone } = change
    const { marker } = supplyOf(change)
    return to.players.flatMap((player) => {
        const { playerId } = player
        const before = markerPlaces(from, playerId)
        const after = markerPlaces(to, playerId)
        const cameHome = [...before.keys()].filter((piece) => !after.has(piece)).length
        const wentOut = [...after.keys()].filter(
            (piece) => !before.has(piece) && !piece.startsWith('knight:')
        ).length
        const gained = player.influenceSupply - from.getPlayerState(playerId).influenceSupply
        const tamed = [change, ...(undone ? [{ from: to, to: from }] : [])].some(
            (way) => tamedBy(way, playerId).length > 0
        )
        const granted = tamed ? 0 : gained - cameHome + wentOut
        const seat = seatOf(playerId, { part: 'markers' })
        return Array.from({ length: undone ? Math.abs(granted) : Math.max(0, granted) }, () =>
            granted > 0 ? markerPiece(playerId, marker, seat) : markerPiece(playerId, seat, marker)
        )
    })
}

/** R-4.6.3 */
function deployed(
    plan: FlightBuilder,
    to: HydratedFeudumGameState,
    icon: MonsterIcon,
    at: number
): number {
    const { playerId } = to.monsters[icon.monster]
    const key = `monster:${icon.monster}`
    const placed = placedPieces(to).get(key)
    if (!playerId || !placed) {
        return at
    }
    return plan.fly(
        'markers',
        { kind: 'monster', monster: icon.monster, playerId },
        { kind: 'board', point: guildPoint('knight', guildSlot(icon.id)), size: MonsterSize },
        { kind: 'board', point: placed.point, size: MonsterSize, rests: key },
        at
    )
}

/** R-4.6.3 After the row's markers reach the seat: a tame's price goes back, one to its icon. */
const MarkersHeld = 0.15

/** R-4.6.3 One stays on the icon, the rest go back to the supply. */
function tamePaid(plan: FlightBuilder, playerId: string, icon: MonsterIcon, at: number): number {
    const seat = seatOf(playerId, { part: 'markers' })
    const paid = {
        kind: 'board',
        point: guildPoint('knight', monsterIconMarker(icon.id)),
        size: MarkerSize
    } as const
    return plan.flyPieces(
        Array.from({ length: icon.markers }, (_, index) =>
            markerPiece(
                playerId,
                seat,
                index === 0 ? { ...paid, rests: `monster-icon:${icon.monster}` } : paid
            )
        ),
        at
    )
}

interface GoodMove {
    readonly good: Good
    readonly end: FlightEnd
}

/** R-3.7.4 On the piece that took it. */
function pilferedGood({
    to,
    action
}: FlightChange): (GoodMove & { readonly fromSpace: boolean }) | undefined {
    if (!action || !isMove(action) || !action.pilfer) {
        return undefined
    }
    const { piece, resource, from: source } = action.pilfer
    const good = Goods.find((one) => one === resource)
    const landing = placedPieces(to).get(keyOfRef(piece))?.point
    return good && landing
        ? {
              good,
              fromSpace: source === 'space',
              end: { kind: 'board', point: landing, size: GoodSize }
          }
        : undefined
}

/** R-3.15.2 */
function dejaVuReplayed(
    before: readonly PlayedCard[],
    after: readonly PlayedCard[]
): ActionCardKind | undefined {
    const added = after.slice(before.length)
    return added.find(({ dejaVu }) => dejaVu)?.replayedKind
}

/** R-4.4.2 On the player's own screen, the half it pressed. */
function playedWrit({ action, viewerId }: FlightChange): FlightEnd | undefined {
    if (!isPlayMandate(action)) {
        return undefined
    }
    const { playerId, writId } = action
    return writFaceShown(viewerId, playerId)
        ? { kind: 'raised', playerId, writId, half: halfKey(action) }
        : seatOf(playerId, { part: 'writ', writId })
}

/** R-4.4.2 */
function writPutBack({ undone }: FlightChange): FlightEnd | undefined {
    return isPlayMandate(undone)
        ? seatOf(undone.playerId, { part: 'writ', writId: undone.writId })
        : undefined
}

/** R-4.4-H1 */
function tilesPaying(action: GameAction | undefined): readonly {
    readonly playerId: string
    readonly tileId: TileId
    readonly good: Good
    readonly poured?: true
}[] {
    const takesTiles =
        isMigrate(action) ||
        isImprove(action) ||
        isTendLandscape(action) ||
        isExplore(action) ||
        isHarvest(action) ||
        isTax(action) ||
        isFeast(action) ||
        isPlayMandate(action) ||
        isCommitAttack(action) ||
        isAnswerStarve(action) ||
        isKeepWrits(action) ||
        isNourish(action)
    if (!takesTiles) {
        return []
    }
    const { playerId, wildTiles = [] } = action
    return wildTiles.map(({ tileId, good, sulfurToBarrel }) => ({
        playerId,
        tileId,
        good,
        ...(sulfurToBarrel && isFeast(action) ? { poured: true } : {})
    }))
}

function goodPieces(change: FlightChange): Piece[] {
    const { from, to, action, apart, undone, viewerId, tilesAhead = [] } = change
    const board = goodsOffTheBoard({ from, to }, action, apart)
    const pilfered = pilferedGood(change)
    const writ = playedWrit(change)
    const writBack = writPutBack(change)
    const supply = supplyOf(change)
    const chosen = isChooseStartingGoods(action)
    // R-3.16, R-4.3-H3 A feast's tile pours its sulfur into the barrel, which the feast then
    // empties.
    const poured = [action, undone].flatMap(tilesPaying).find((paying) => paying.poured === true)
    // R-4.10.2
    const brings =
        change.collecting ||
        [action, undone].some(
            (one) => isSpendRegionTile(one) || isCollectLandscapes(one) || isStoreSulfur(one)
        ) ||
        poured !== undefined
    const feeds = [action, undone].some((one) => isNourish(one) || isNourishPawns(one))
    const barrelOf = (playerId: string): FlightEnd =>
        chosen || feeds || (brings && playerId === viewerId)
            ? { kind: 'barrel', playerId }
            : seatOf(playerId, { part: 'barrel' })
    const pieces: Piece[] = []
    for (const good of Goods) {
        let fed = 0
        const meal = () =>
            good === 'food' || good === 'sulfur' ? supply.meal(good, (fed += 1) - 1) : undefined
        const sources: (FlightEnd | undefined)[] = []
        const targets: (FlightEnd | undefined)[] = []
        let intoTheWrit = 0
        if (pilfered?.good === good) {
            sources.push(pilfered.end)
        }
        // R-4.4-H1 A good a tile brings goes from the tile to what it pays for, and back in an
        // Undo.
        const onTile = (one: GameAction | undefined, alone = false) =>
            tilesPaying(one)
                .filter((paying) => paying.good === good && !tilesAhead.includes(paying.tileId))
                .map(({ playerId, tileId }) => seatOf(playerId, { part: 'tile', tileId }, alone))
        const brought = onTile(action, true)
        sources.push(...brought)
        targets.push(...onTile(undone))
        if (writ) {
            targets.push(...brought.map(() => writ))
        }
        for (const player of to.players) {
            const { playerId } = player
            const before = from.getPlayerState(playerId)
            const held = player.goods[good] - before.goods[good]
            for (let times = held; times < 0; times += 1) {
                sources.push(seatOf(playerId, { part: 'good', good }, player.goods[good] === 0))
                // R-4.4.2 The goods a mandate turns in fly into its writ, and go under with it.
                if (writ && playerId === action?.playerId) {
                    targets.push(writ)
                    intoTheWrit += 1
                }
            }
            for (let times = held; times > 0; times -= 1) {
                targets.push(seatOf(playerId, { part: 'good', good }))
            }
            if (good === 'sulfur') {
                const barrel = player.barrel - before.barrel
                for (let times = barrel; times < 0; times += 1) {
                    sources.push(barrelOf(playerId))
                }
                for (let times = barrel; times > 0; times -= 1) {
                    targets.push(barrelOf(playerId))
                }
            }
            // R-3.15.2 Déjà Vu's saltpeter goes into the card it replays.
            const replayed = dejaVuReplayed(before.played, player.played)
            if (good === 'saltpeter' && replayed && (held < 0 || brought.length > 0)) {
                targets.push({ kind: 'played', playerId, card: replayed })
            }
            if (player.pouch === good && before.pouch !== good) {
                targets.push(seatOf(playerId, { part: 'pouch' }))
            }
            if (before.pouch === good && player.pouch !== good) {
                sources.push(seatOf(playerId, { part: 'pouch' }, true))
            }
        }
        const apartFromBoard = goodsHeldApart(change, good)
        const ofGood = (crossings: readonly GoodCrossing[]) =>
            crossings.filter((one) => one.good === good)
        const leaving = [
            ...apartFromBoard.leaving,
            ...ofGood(board.leaving).map(({ place }) => place && boardGood(place, true))
        ]
        sources.push(...leaving.slice(pilfered?.good === good && !pilfered.fromSpace ? 1 : 0))
        targets.push(
            ...apartFromBoard.arriving,
            ...ofGood(board.arriving)
                .slice(intoTheWrit)
                .map(({ place }) => place && boardGood(place, false))
        )
        const crossings = Math.max(sources.length, targets.length)
        for (let index = 0; index < crossings; index += 1) {
            const [source, target] = [sources.at(index), targets.at(index)]
            const eats = (end: FlightEnd | undefined) =>
                ((feeds || good === 'food') && end?.kind === 'seat') ||
                (feeds && end?.kind === 'barrel')
            const eaten = !target && eats(source) ? meal() : undefined
            const uneaten = undone && !source && eats(target) ? meal() : undefined
            const given =
                uneaten ??
                (target?.kind === 'seat' && writBack
                    ? writBack
                    : chosen
                      ? supply.chosen(good)
                      : supplyFor(supply, target))
            const onItsTile = [source, target].some(
                (end) =>
                    end?.kind === 'seat' &&
                    end.part.part === 'tile' &&
                    end.part.tileId === poured?.tileId
            )
            pieces.push({
                row: 'goods',
                face: { kind: 'good', good },
                from: source ?? given,
                stops: [
                    ...(poured && onItsTile ? [barrelOf(poured.playerId)] : []),
                    target ?? eaten ?? supplyFor(supply, source)
                ]
            })
        }
    }
    return pieces
}

/** R-3.11 */
function dealtPieces(pieces: readonly Piece[], dealt: DealtGoods): Piece[] {
    const left = [...pieces]
    const pieceOf = (good: Good, isIts: (piece: Piece) => boolean): Piece[] => {
        const at = left.findIndex(
            (piece) => piece.face.kind === 'good' && piece.face.good === good && isIts(piece)
        )
        return at < 0 ? [] : left.splice(at, 1)
    }
    const faceOf = (good: Good): FlightFace => ({ kind: 'good', good, dealt: true })
    if (dealt.kind === 'into') {
        return dealt.goods.flatMap(({ row, good }) =>
            pieceOf(good, () => true).map((piece) => ({
                ...piece,
                face: faceOf(good),
                stops: [{ kind: 'popup', row }]
            }))
        )
    }
    const outOf = (goods: readonly DealtGood[], isIts: (piece: Piece) => boolean) =>
        goods.flatMap(({ row, good }) =>
            pieceOf(good, isIts).map((piece) => ({
                ...piece,
                face: faceOf(good),
                from: { kind: 'popup' as const, row },
                standsOver: true as const
            }))
        )
    return [...outOf(dealt.seat, entersASeat), ...outOf(dealt.farm, (piece) => !entersASeat(piece))]
}

/** R-4.10.1 */
export interface PressedMeal extends PawnMeal {
    readonly n: PawnNumber
    readonly back: boolean
}

export function planMeal(
    state: HydratedFeudumGameState,
    playerId: string,
    { n, good, tileId, back }: PressedMeal
): FlightPlan {
    const plan = new FlightBuilder()
    const held: FlightEnd = tileId
        ? seatOf(playerId, { part: 'tile', tileId })
        : good === 'food'
          ? seatOf(playerId, { part: 'good', good })
          : { kind: 'barrel', playerId }
    const [pawn] = mealEnds(state, playerId, [n])
    if (pawn) {
        const [from, to] = back ? [pawn, held] : [held, pawn]
        plan.flyPieces([{ row: 'goods', face: { kind: 'good', good }, from, stops: [to] }], 0)
    }
    return { flights: plan.flights, seconds: secondsOf(plan.flights) }
}

/** R-1.1, R-3.3, R-4.10.2 Only counts are read, and the pouch's good only once finalised. */
function flyGoods(plan: FlightBuilder, change: FlightChange, at: number): number {
    const pieces = goodPieces(change)
    for (const { playerId, tileId } of tilesPaying(change.action)) {
        const source = seatOf(playerId, { part: 'tile', tileId }, true)
        fadeTile(plan, tileFace(tileId, true, change.from), source, at)
    }
    return plan.flyPieces(change.dealt ? dealtPieces(pieces, change.dealt) : pieces, at)
}

const entersASeat = ({ stops }: Piece): boolean => stops[stops.length - 1].kind === 'seat'

const leavesASeat = ({ from }: Piece): boolean => from.kind === 'seat'

/** R-3.9.3 */
function flyTendPayment(plan: FlightBuilder, change: FlightChange, at: number): number {
    return plan.flyPieces(goodPieces(change).filter(leavesASeat), at)
}

const LandscapePiece = { size: 0.36, step: 0.3, drop: 0.22 } as const
const FilledHold = 0.3

function pieceOnLandscape(spaceId: SpaceId, index: number, filled: number): FlightEnd {
    const { x, y } = spaceGeometry(spaceId).landscape
    const across = (index - (filled - 1) / 2) * LandscapePiece.step
    return {
        kind: 'board',
        point: {
            x: x + across * LandscapeSize,
            y: y + LandscapePiece.drop * LandscapeSize
        },
        size: LandscapePiece.size * LandscapeSize,
        rests: `landscape-piece:${spaceId}:${index}`
    }
}

function pieceOf(resource: Landscape['resource']): Pick<Piece, 'row' | 'face'> {
    switch (resource) {
        case 'food':
        case 'sulfur': {
            return { row: 'goods', face: { kind: 'good', good: resource } }
        }
        case 'shillings': {
            return { row: 'shillings', face: { kind: 'shilling' } }
        }
        case 'targets': {
            return { row: 'markers', face: { kind: 'target' } }
        }
    }
}

/**
 * R-3.9.3, R-4.3.4 A target goes to its seat as the marker it is worth; what no seat gains fades.
 */
function fillLandscape(plan: FlightBuilder, change: FlightChange, at: number): number {
    const { action } = change
    const details = isTendLandscape(action) ? action.metadata : undefined
    const landscape = Landscapes.find(({ kind }) => kind === details?.landscape)
    if (!isTendLandscape(action) || !details || !landscape || details.filled === 0) {
        return at
    }
    const { filled, collected } = details
    const { row, face } = pieceOf(landscape.resource)
    const { card } = supplyOf(change)
    const gains = [...goodPieces(change), ...grantedMarkers(change), ...coinPieces(change)].filter(
        ({ stops: [to] }) => to.kind === 'seat'
    )
    const gap = pieceGap(filled)
    const leaves = at + (filled - 1) * gap + PieceFlight + FilledHold
    let ends = at
    for (let index = 0; index < filled; index += 1) {
        const place = pieceOnLandscape(action.spaceId, index, filled)
        const fill = { to: place, at: at + index * gap, duration: PieceFlight, arc: true }
        const out = { at: leaves + index * gap, duration: PieceFlight }
        const gain = gains.at(index)
        const legs: FlightLeg[] = gain
            ? [
                  fill,
                  {
                      ...out,
                      to: gain.stops[0],
                      arc: true,
                      ...(gain.face.kind === face.kind ? {} : { turnTo: gain.face })
                  }
              ]
            : collected
              ? [fill, { ...out, to: place, duration: FlipSeconds, fade: true }]
              : [fill]
        ends = Math.max(ends, plan.add(row, face, card, legs))
    }
    return ends
}

function supplyOf({ from, to, action, undone, fedAhead }: FlightChange): SupplyEnds {
    return undone
        ? supplyEndsOf({ from: to, to: from, action: undone })
        : supplyEndsOf({
              from,
              to,
              ...(action ? { action } : {}),
              ...(fedAhead ? { fedAhead } : {})
          })
}

function supplyFor(supply: SupplyEnds, other: FlightEnd | undefined): FlightEnd {
    return other?.kind === 'board' ? supply.card : supply.place
}

function boardGood({ point, key, single }: GoodPlace, leaves: boolean): FlightEnd {
    const end = { kind: 'board', point, size: GoodSize } as const
    if (!key) {
        return end
    }
    return leaves ? { ...end, piece: key, hide: single === true } : { ...end, rests: key }
}

/**
 * R-3.11.3 Goods the board's plan does not count: a landscape's, and an inspected Harvest's by its
 * farm.
 */
function goodsHeldApart(
    change: FlightChange,
    good: Good
): { readonly leaving: readonly FlightEnd[]; readonly arriving: readonly FlightEnd[] } {
    const drawn = (state: HydratedFeudumGameState) => state.flow.harvest?.drawn[good] ?? 0
    const { harvest } = change.to.flow.harvest ? change.to.flow : change.from.flow
    const changes = [
        ...(good === 'food' || good === 'sulfur' ? landscapeChanges(change, good) : []),
        ...(harvest
            ? [
                  {
                      end: {
                          kind: 'board',
                          point: spaceGeometry(harvest.spaceId).centre,
                          size: GoodSize
                      } as const,
                      change: drawn(change.to) - drawn(change.from)
                  }
              ]
            : [])
    ]
    const repeated = (end: FlightEnd, times: number) =>
        Array.from({ length: Math.max(0, times) }, () => end)
    return {
        leaving: changes.flatMap(({ end, change: by }) => repeated(end, -by)),
        arriving: changes.flatMap(({ end, change: by }) => repeated(end, by))
    }
}

interface CoinHolder {
    readonly end: FlightEnd
    readonly change: number
    readonly seat?: string
}

interface OwnShare {
    readonly playerId: string
    readonly amount: number
    readonly index: number
    readonly marker: FlightEnd
}

/** R-4.6.2 */
function ownShare(from: HydratedFeudumGameState, action?: GameAction): OwnShare | undefined {
    if (!action || !isGuildAction(action)) {
        return undefined
    }
    const members = action.metadata?.payment?.members ?? []
    const index = members.findIndex(({ playerId }) => playerId === action.playerId)
    const amount = members[index]?.amount ?? 0
    const space = GuildTrackSpaces.find(
        ({ guild, rank }) =>
            guild === action.guildId &&
            from.guilds.tracks[guild][rank]?.playerId === action.playerId
    )
    if (amount <= 0 || !space) {
        return undefined
    }
    return {
        playerId: action.playerId,
        amount,
        index,
        marker: {
            kind: 'board',
            point: guildPoint(space.guild, rankMarkerAt(space.id)),
            size: GoodSize,
            piece: `rank:${space.id}`
        }
    }
}

/** R-4.6.2 Payer to master, journeyman and charity in order; the rest after. */
function coinPieces(change: FlightChange): Piece[] {
    const { from, to, action, undone } = change
    const supply = supplyOf(change)
    // R-4.2.3 The fares of a Move's crossings fly as its pieces cross (`fareFlights`).
    const fares = faresOf(action) - faresOf(undone)
    const mover = (action ?? undone)?.playerId
    // R-4.4.2
    const writ = undone ? writPutBack(change) : playedWrit(change)
    const seats: CoinHolder[] = to.players.map((player) => ({
        end: seatOf(player.playerId, { part: 'shillings' }, player.shillings === 0),
        change:
            player.shillings -
            from.getPlayerState(player.playerId).shillings +
            (player.playerId === mover ? fares : 0),
        seat: player.playerId
    }))
    const farmer = guildPoint('farmer', guildSlot(FarmerPurse.id))
    const monk = guildPoint('monk', guildSlot(MonkCoffer.id))
    const places: CoinHolder[] = [
        {
            end: { kind: 'board', point: farmer, size: GoodSize, piece: 'purse' },
            change: to.guilds.farmer.purse - from.guilds.farmer.purse
        },
        {
            end: { kind: 'board', point: monk, size: GoodSize, piece: 'coffer' },
            change: to.guilds.monk.coffer - from.guilds.monk.coffer
        },
        ...landscapeChanges(change, 'shillings')
    ]
    const payment = action && isGuildAction(action) ? action.metadata?.payment : undefined
    const inOrder = payment?.members.map(({ playerId }) => playerId) ?? []
    const rank = ({ seat }: CoinHolder) => {
        const index = seat === undefined ? -1 : inOrder.indexOf(seat)
        return index < 0 ? inOrder.length : index
    }
    const holders = [...seats.toSorted((a, b) => rank(a) - rank(b)), ...places]
    const own = ownShare(from, action)
    const pieces: Piece[] = []
    const fly = (source: FlightEnd, ...stops: readonly FlightEnd[]) =>
        pieces.push({ row: 'shillings', face: { kind: 'shilling' }, from: source, stops })
    // R-4.6.2 A payer holding a rank pays itself too: its share flies to its marker and back.
    const flyOwn = () => {
        const seat = own && seatOf(own.playerId, { part: 'shillings' })
        for (let coin = 0; own && seat && coin < own.amount; coin += 1) {
            fly(seat, own.marker, seat)
        }
    }
    const paid = holders.flatMap((payer) =>
        Array.from({ length: Math.max(0, -payer.change) }, () => payer.end)
    )
    const crossed = seats.find(({ seat }) => seat === mover)
    for (let coin = 0; crossed && coin < faresOf(undone); coin += 1) {
        fly(supply.coin(coin), crossed.end)
    }
    let ownFlown = false
    let granted = 0
    for (const payee of holders.filter(({ change: by }) => by > 0)) {
        if (!ownFlown && own && rank(payee) > own.index) {
            flyOwn()
            ownFlown = true
        }
        for (let coin = 0; coin < payee.change; coin += 1) {
            const grant = undone
                ? supplyFor(supply, payee.end)
                : payee.seat
                  ? (writ ?? supply.coin(granted))
                  : supply.card
            const source = paid.shift()
            granted += source ? 0 : 1
            fly(source ?? grant, payee.end)
        }
    }
    if (!ownFlown) {
        flyOwn()
    }
    for (const [index, payer] of paid.entries()) {
        const back = undone && payer.kind === 'seat' ? supply.coin(index) : undefined
        fly(payer, writ ?? back ?? supplyFor(supply, payer))
    }
    return pieces
}

/** R-4.2.3 */
function fareFlights(change: FlightChange): readonly Flight[] {
    const { action } = change
    if (!isMove(action)) {
        return []
    }
    return timedWays(action, change, change.standing)
        .filter(({ ferry }) => ferry)
        .flatMap(({ routeId, paysAt, fare }, crossing) => {
            const coins = new FlightBuilder()
            const paid = Array.from({ length: fare }, (): Piece => ({
                row: 'shillings',
                face: { kind: 'shilling' },
                from: seatOf(action.playerId, { part: 'shillings' }),
                stops: [crossingEnd(routeId)]
            }))
            coins.flyPieces(paid, paysAt)
            return coins.flights.map((coin) => ({
                ...coin,
                id: `fare-${crossing}-${coin.id}`,
                crossing
            }))
        })
}

export function withTheWalk(
    change: FlightChange,
    { fares = [], ...plan }: FlightPlan,
    startsAt: number
): FlightPlan {
    const vessels = tallyTheVessels(change, startsAt)
    if (fares.length === 0 && vessels.length === 0) {
        return plan
    }
    const flights = [
        ...fares.map((fare) => ({
            ...fare,
            legs: fare.legs.map((leg) => ({ ...leg, at: leg.at - startsAt }))
        })),
        ...plan.flights
    ]
    return { ...plan, flights, tallies: [...talliesOf(change, flights), ...vessels] }
}

/** R-3.12 */
function flyShillings(plan: FlightBuilder, change: FlightChange, at: number): number {
    return Math.max(
        plan.flyPieces(grantedMarkers(change), at),
        plan.flyPieces(coinPieces(change), at)
    )
}

function tileFace(tileId: TileId, shown: boolean, state: HydratedFeudumGameState): FlightFace {
    const { epoch, region } = tileById(tileId)
    const landscape = state.tileLandscapes[tileId]
    return {
        kind: 'tile',
        faceShown: shown,
        epoch,
        region,
        ...(shown && landscape ? { landscape } : {})
    }
}

function fadeTile(plan: FlightBuilder, face: FlightFace, source: FlightEnd, at: number): number {
    return plan.add('tiles', face, source, [{ to: source, at, duration: FlipSeconds, fade: true }])
}

/** R-4.3 A tile turns to its landscape as a seat gains it; a tile spent or removed fades. */
function flyTiles(plan: FlightBuilder, { from, to, action }: FlightChange, at: number): number {
    let launch = at
    let ends = at
    const spaceHolding = (state: HydratedFeudumGameState, tileId: TileId) =>
        Spaces.find(({ id }) => state.spaces[id].landscape?.tileId === tileId)?.id
    const paying = tilesPaying(action).map(({ tileId }) => tileId)
    for (const player of to.players) {
        const before = from.getPlayerState(player.playerId).regionTiles
        for (const tileId of player.regionTiles.filter((one) => !before.includes(one))) {
            const { region } = tileById(tileId)
            const space = spaceHolding(from, tileId)
            const landing = seatOf(player.playerId, { part: 'tile', tileId })
            const shown = tileFace(tileId, true, to)
            if (space) {
                ends = plan.fly(
                    'tiles',
                    tileFace(tileId, false, to),
                    {
                        kind: 'board',
                        point: spaceGeometry(space).landscape,
                        size: LandscapeSize,
                        piece: `landscape:${space}`,
                        hide: true
                    },
                    landing,
                    launch,
                    { turnTo: shown }
                )
            } else {
                ends = plan.fly(
                    'tiles',
                    tileFace(tileId, false, to),
                    {
                        kind: 'board',
                        point: StackCentres[region],
                        size: StackSize,
                        piece: `stack:${region}`,
                        hide: to.regionStacks[region].length === 0
                    },
                    landing,
                    launch,
                    { turnTo: shown }
                )
            }
            launch += GoodGap
        }
        for (const tileId of before.filter(
            (one) => !player.regionTiles.includes(one) && !paying.includes(one)
        )) {
            const source = seatOf(player.playerId, { part: 'tile', tileId }, true)
            const space = spaceHolding(to, tileId)
            if (space) {
                ends = plan.fly(
                    'tiles',
                    tileFace(tileId, true, from),
                    source,
                    {
                        kind: 'board',
                        point: spaceGeometry(space).landscape,
                        size: LandscapeSize,
                        rests: `landscape:${space}`
                    },
                    launch
                )
            } else {
                ends = fadeTile(plan, tileFace(tileId, true, from), source, launch)
            }
            launch += GoodGap
        }
    }
    for (const { id } of Spaces) {
        const tileId = from.spaces[id].landscape?.tileId
        if (!tileId || to.spaces[id].landscape?.tileId === tileId) {
            continue
        }
        const held = to.players.some((player) => player.regionTiles.includes(tileId))
        if (!held) {
            const place: FlightEnd = {
                kind: 'board',
                point: spaceGeometry(id).landscape,
                size: LandscapeSize,
                piece: `landscape:${id}`,
                hide: true
            }
            ends = fadeTile(plan, tileFace(tileId, false, from), place, launch)
            launch += GoodGap
        }
    }
    return ends
}

/** R-4.2.2 */
function flyVessel(
    plan: FlightBuilder,
    { to, action, undone, viewerId }: FlightChange,
    at: number
): number {
    const placed = [action, undone].find(isPlaceVessel)
    if (!placed || placed.playerId !== viewerId) {
        return at
    }
    const { playerId, vesselType: vessel, pawn } = placed
    const pawnStands = placedPieces(to).get(`pawn:${playerId}:${pawn}`)?.point
    if (!pawnStands) {
        return at
    }
    const seat = seatOf(playerId, { part: 'vessel', vessel }, true)
    const rides: FlightEnd = {
        kind: 'board',
        point: { x: pawnStands.x, y: pawnStands.y + RideDrop },
        size: Rider.vesselSize
    }
    const [source, target] = undone ? [rides, seat] : [seat, rides]
    return plan.fly('pawns', { kind: 'vessel', vessel }, source, target, at, {
        duration: PieceFlight
    })
}

/** R-3.10.1 Named to their drawer alone. */
export function drawnWritIdsOf(action?: GameAction): readonly WritId[] {
    if (
        isExplore(action) ||
        isGuildAction(action) ||
        isFeast(action) ||
        isPlaceDisc(action) ||
        isKeepWrits(action)
    ) {
        return action.metadata?.drawnWritIds ?? []
    }
    return []
}

function shownWrits(action?: GameAction): { playerId: string; writId: WritId }[] {
    const playerId = action?.playerId
    if (playerId === undefined) {
        return []
    }
    if (isPlayMandate(action)) {
        return [{ playerId, writId: action.writId }]
    }
    return isCommitAttack(action)
        ? (action.weapons ?? []).map(({ writId }) => ({ playerId, writId }))
        : []
}

const WritBack: FlightFace = { kind: 'writ', faceShown: false }

function underTheDeck(at: number, turnTo?: FlightFace): readonly FlightLeg[] {
    return [
        {
            to: { kind: 'deck', at: 'beside' },
            at,
            duration: CopySeconds,
            clear: true,
            ...(turnTo ? { turnTo } : {})
        },
        { to: { kind: 'deck', at: 'under' }, at: at + CopySeconds, duration: SlideSeconds }
    ]
}

/**
 * R-4.4.2, R-4.4.4 docs/hidden-information.md: only its own seat's screen names a writ that is
 * discarded.
 */
function ownWritSent({ action, viewerId, openSeat }: FlightChange) {
    if (!isPlayMandate(action) && !isDiscardWrit(action)) {
        return undefined
    }
    const { playerId, writId } = action
    const isShown = playerId === openSeat || writFaceShown(viewerId, playerId)
    return writId && isShown ? { playerId, writId } : undefined
}

const WritFlight = { duration: PieceFlight } as const

const playedCard = (playerId: string): FlightEnd => ({ kind: 'offer', playerId })

/** R-3.7.5 */
function voyageDrawAt(action: GameAction | undefined): FlightEnd | undefined {
    if (!action || !isPlaceDisc(action) || action.metadata?.disc !== 'voyage') {
        return undefined
    }
    const { space, drawnCount } = action.metadata
    return drawnCount && space
        ? { kind: 'board', point: trackPlace(VoyageSpaces, space), size: TrackDiscSize }
        : undefined
}

/** R-4.4.1, R-4.4-H2, R-4.4-H3, R-4.4-H6 Public counts alone decide what flies. */
function flyWrits(plan: FlightBuilder, change: FlightChange, at: number): number {
    const { from, to, action, viewerId, moving } = change
    const stands = (writId?: WritId) =>
        writId !== undefined && moving !== undefined && !moving.includes(writId)
    let launch = at
    let ends = at
    const accounted = new Map<string, number>()
    const account = (playerId: string, count: number) =>
        accounted.set(playerId, (accounted.get(playerId) ?? 0) + count)

    const own = ownWritSent(change)
    if (own) {
        account(own.playerId, -1)
        const raised = { kind: 'raised', ...own } as const
        ends = plan.add(
            'writs',
            { kind: 'writ', faceShown: true, writId: own.writId },
            { ...raised, hide: true },
            [
                { to: raised, at: launch, duration: FlipSeconds, turnTo: WritBack },
                ...underTheDeck(launch + FlipSeconds)
            ]
        )
        launch += GoodGap
    }

    for (const { playerId, writId } of own ? [] : shownWrits(action)) {
        const face: FlightFace = { kind: 'writ', faceShown: true, writId }
        account(playerId, -1)
        const toTable = launch + CopySeconds
        ends = plan.add('writs', face, seatOf(playerId, { part: 'writ', writId }, true), [
            { to: { kind: 'table' }, at: launch, duration: CopySeconds },
            ...underTheDeck(toTable + PlayedHold, WritBack)
        ])
        launch += GoodGap
    }

    if (action && isKeepWrits(action) && action.metadata) {
        const { playerId } = action
        const { keptCount, returnedCount } = action.metadata
        const known = writFaceShown(viewerId, playerId) ? (action.keep ?? []) : []
        account(playerId, keptCount)
        for (let index = 0; index < keptCount; index += 1) {
            const writId = known.at(index)
            if (stands(writId)) {
                continue
            }
            ends = plan.fly(
                'writs',
                writId ? { kind: 'writ', faceShown: true, writId } : WritBack,
                {
                    kind: 'offer',
                    playerId,
                    ...(writId ? { writId } : {}),
                    hide: true
                },
                seatOf(playerId, { part: 'writs' }),
                launch,
                WritFlight
            )
            launch += GoodGap
        }
        const drawn = writFaceShown(viewerId, playerId)
            ? (keepWritsOffer(from, playerId)?.drawn ?? [])
            : []
        const rest = drawn.filter((writId) => !known.includes(writId))
        for (let index = 0; index < returnedCount; index += 1) {
            const writId = rest.at(index)
            if (stands(writId)) {
                continue
            }
            ends = writId
                ? plan.fly(
                      'writs',
                      { kind: 'writ', faceShown: true, writId },
                      { kind: 'offer', playerId, writId, hide: true },
                      playedCard(playerId),
                      launch,
                      WritFlight
                  )
                : plan.add(
                      'writs',
                      WritBack,
                      { kind: 'offer', playerId, hide: true },
                      underTheDeck(launch)
                  )
            launch += GoodGap
        }
    }

    const drawing = to.flow.writDraw
    const redrew = action !== undefined && isKeepWrits(action) && action.metadata?.drawnCount
    if (drawing && (!from.flow.writDraw || redrew)) {
        const drawer = followUpSeat(to)
        const shown = writFaceShown(viewerId, drawer) ? drawnWritIdsOf(action) : []
        // R-3.7.5 A voyage's writs rise from its space; any other draw's deal out of the played
        // card.
        const voyage = voyageDrawAt(action)
        for (let index = 0; index < drawing.drawnCount; index += 1) {
            const writId = shown.at(index)
            ends = writId
                ? plan.fly(
                      'writs',
                      { kind: 'writ', faceShown: true, writId },
                      voyage ?? playedCard(drawer),
                      { kind: 'offer', playerId: drawer, writId, hide: true },
                      launch,
                      WritFlight
                  )
                : plan.fly(
                      'writs',
                      WritBack,
                      voyage ?? Deck,
                      seatOf(drawer, { part: 'writs' }),
                      launch,
                      WritFlight
                  )
            launch += GoodGap
        }
    }

    for (const player of to.players) {
        const before = from.getPlayerState(player.playerId).writCount
        const unaccounted = player.writCount - before - (accounted.get(player.playerId) ?? 0)
        for (let times = unaccounted; times > 0; times -= 1) {
            ends = plan.fly(
                'writs',
                WritBack,
                Deck,
                seatOf(player.playerId, { part: 'writs' }),
                launch
            )
            launch += GoodGap
        }
        for (let times = unaccounted; times < 0; times += 1) {
            ends = plan.add(
                'writs',
                WritBack,
                seatOf(player.playerId, { part: 'writs' }),
                underTheDeck(launch)
            )
            launch += GoodGap
        }
    }
    return ends
}

type BeadSpot =
    | { readonly at: 'seat'; readonly playerId: string }
    | { readonly at: 'rosary'; readonly index: number }
    | { readonly at: 'chicken'; readonly space: ChickenSpaceId }

function beadSpots(state: HydratedFeudumGameState): ReadonlyMap<SealId, BeadSpot> {
    const spots = new Map<SealId, BeadSpot>()
    state.guilds.monk.rosary.forEach((sealId, index) => {
        spots.set(sealId, { at: 'rosary', index })
    })
    for (const { id: space } of ChickenSpaces) {
        const sealId = state.guilds.farmer.chickens[space]
        if (sealId) {
            spots.set(sealId, { at: 'chicken', space })
        }
    }
    for (const { playerId, beads } of state.players) {
        for (const sealId of beads) {
            spots.set(sealId, { at: 'seat', playerId })
        }
    }
    return spots
}

function samePlace(a: BeadSpot, b: BeadSpot): boolean {
    if (a.at === 'seat' && b.at === 'seat') {
        return a.playerId === b.playerId
    }
    return a.at === b.at
}

function boardPointOfBead(spot: Exclude<BeadSpot, { at: 'seat' }>): Point {
    if (spot.at === 'rosary') {
        return guildPoint('monk', rosaryBead(spot.index))
    }
    return guildPoint('farmer', guildSlot(spot.space))
}

function beadEnd(sealId: SealId, spot: BeadSpot, source: boolean): FlightEnd {
    if (spot.at === 'seat') {
        return seatOf(spot.playerId, { part: 'bead', value: beadValue(sealId) }, source)
    }
    return {
        kind: 'board',
        point: boardPointOfBead(spot),
        size: spot.at === 'rosary' ? RosaryBeadSize : BeadSize,
        ...(source ? { piece: `bead:${sealId}`, hide: true } : { rests: `bead:${sealId}` })
    }
}

interface ConcealedPlace {
    readonly end: FlightEnd
    readonly seat?: string
    readonly silent?: boolean
}

/** R-5-H1 Red-side-up seals by places and counts alone, no ids. */
function concealedChanges({ from, to }: FlightChange) {
    const lost: ConcealedPlace[] = []
    const gained: ConcealedPlace[] = []
    const shift = (change: number, place: ConcealedPlace) => {
        for (let times = change; times < 0; times += 1) {
            lost.push(place)
        }
        for (let times = change; times > 0; times -= 1) {
            gained.push(place)
        }
    }
    for (const player of to.players) {
        const before = from.getPlayerState(player.playerId)
        const seat = player.playerId
        shift(player.sealCount - before.sealCount, {
            seat,
            end: seatOf(seat, { part: 'seals' }, player.sealCount === 0)
        })
        // R-4.4-H6 A seal under a charter lies with the writ: its sealing is the seat's count.
        shift(player.sealedCharterCount - before.sealedCharterCount, {
            seat,
            silent: true,
            end: seatOf(seat, { part: 'seals' })
        })
    }
    for (const space of ScrollSpaces) {
        const had = from.guilds.noble.scrolls[space.id] ? 1 : 0
        const has = to.guilds.noble.scrolls[space.id] ? 1 : 0
        shift(has - had, {
            end: {
                kind: 'board',
                point: guildPoint('noble', guildSlot(space.id)),
                size: ScrollSealSize,
                ...(had ? { piece: `seal:${space.id}`, hide: true } : { rests: `seal:${space.id}` })
            }
        })
    }
    shift(to.supply.sealPileCount - from.supply.sealPileCount, { end: SealPile })
    for (const { id } of Spaces) {
        // R-4.1-H1 A serf's marker that becomes the subject keeps its seal: no flight.
        const immunity = (state: HydratedFeudumGameState) =>
            (state.spaces[id].serf?.immune ? 1 : 0) +
            (state.spaces[id].ruler?.subjectImmune ? 1 : 0)
        const geometry = spaceGeometry(id)
        const change = immunity(to) - immunity(from)
        const serfHad = from.spaces[id].serf?.immune === true
        const serfLost = serfHad && !to.spaces[id].serf?.immune
        const role = (change < 0 ? serfLost : serfHad) ? 'serf' : 'subject'
        const under = geometry[role]
        shift(change, {
            silent: change > 0,
            end: {
                kind: 'board',
                point: { x: under.x + ImmunitySealShift, y: under.y + MarkerSize / 2 },
                size: ImmunitySealSize,
                ...(change < 0 ? { piece: immunityOf(id, role), hide: true } : {})
            }
        })
    }
    return { lost, gained }
}

function takeFor(places: ConcealedPlace[], playerId: string | undefined) {
    const index = places.findIndex(({ seat, silent }) => !silent && seat === playerId)
    const found = index >= 0 ? index : places.findIndex(({ silent }) => !silent)
    return found >= 0 ? places.splice(found, 1)[0] : undefined
}

/** R-4.6-H2 Both candidates lift alike whichever is drawn, so nothing shows before one settles. */
function liftCandidates(
    plan: FlightBuilder,
    candidates: { readonly high: SealId; readonly low: SealId },
    drawn: SealId,
    goesTo: BeadSpot,
    from: HydratedFeudumGameState,
    at: number
): number {
    const turned = at + LiftSeconds
    const swaps = turned + FlipSeconds
    const settles = swaps + SwapSeconds + LiftHold
    const liftedOf = (sealId: SealId): FlightEnd | undefined => {
        const spot = beadSpots(from).get(sealId)
        if (!spot || spot.at === 'seat') {
            return undefined
        }
        const place = boardPointOfBead(spot)
        return { kind: 'board', point: { x: place.x, y: place.y - LiftRise }, size: BeadSize }
    }
    let ends = at
    for (const [sealId, other] of [
        [candidates.low, candidates.high],
        [candidates.high, candidates.low]
    ] as const) {
        const spot = beadSpots(from).get(sealId)
        const lifted = liftedOf(sealId)
        if (!spot || spot.at === 'seat' || !lifted) {
            continue
        }
        const face: FlightFace = { kind: 'bead', value: beadValue(sealId) }
        // R-4.6-H2 Seal side up, the two change places: no one can follow which is drawn.
        ends = plan.add('seals', face, beadEnd(sealId, spot, true), [
            { to: lifted, at, duration: LiftSeconds },
            { to: lifted, at: turned, duration: FlipSeconds, turnTo: { kind: 'seal' } },
            { to: liftedOf(other) ?? lifted, at: swaps, duration: SwapSeconds },
            {
                to:
                    sealId === drawn
                        ? beadEnd(sealId, goesTo, false)
                        : beadEnd(sealId, spot, false),
                at: settles,
                duration: CopySeconds,
                turnTo: face
            }
        ])
    }
    return ends
}

const SwapSeconds = 0.4

/** R-5-H1 A seal flips where it lies, then moves; R-3.11.2 a bead sent back turns seal side up. */
function flySeals(plan: FlightBuilder, change: FlightChange, at: number): number {
    const { from, to } = change
    const was = beadSpots(from)
    const now = beadSpots(to)
    const { lost, gained } = concealedChanges(change)
    const candidates = hiddenBeadCandidates(from)
    let launch = at
    let ends = at
    let lifted = false
    for (const [sealId, spot] of now) {
        const earlier = was.get(sealId)
        const face: FlightFace = { kind: 'bead', value: beadValue(sealId) }
        if (earlier && samePlace(earlier, spot)) {
            continue
        }
        if (
            earlier?.at === 'rosary' &&
            candidates &&
            !lifted &&
            change.action &&
            (sealId === candidates.high || sealId === candidates.low)
        ) {
            lifted = true
            ends = liftCandidates(plan, candidates, sealId, spot, from, launch)
        } else if (earlier) {
            ends = plan.fly(
                'seals',
                face,
                beadEnd(sealId, earlier, true),
                beadEnd(sealId, spot, false),
                launch
            )
        } else {
            const place = spot.at === 'seat' ? spot.playerId : undefined
            const source = takeFor(lost, place)?.end ?? SealPile
            ends = plan.add('seals', { kind: 'seal' }, source, [
                { to: source, at: launch, duration: FlipSeconds, turnTo: face },
                {
                    to: beadEnd(sealId, spot, false),
                    at: launch + FlipSeconds,
                    duration: CopySeconds,
                    arc: true
                }
            ])
        }
        launch += GoodGap
    }
    for (const [sealId, spot] of was) {
        if (now.has(sealId)) {
            continue
        }
        const place = spot.at === 'seat' ? spot.playerId : undefined
        const target = takeFor(gained, place)?.end ?? SealPile
        ends = plan.fly(
            'seals',
            { kind: 'bead', value: beadValue(sealId) },
            beadEnd(sealId, spot, true),
            target,
            launch,
            { turnTo: { kind: 'seal' } }
        )
        launch += GoodGap
    }
    const movers = gained.filter(({ silent }) => !silent)
    const leavers = lost.filter(({ silent }) => !silent)
    for (let index = 0; index < Math.min(movers.length, leavers.length); index += 1) {
        ends = plan.fly('seals', { kind: 'seal' }, leavers[index].end, movers[index].end, launch)
        launch += GoodGap
    }
    return ends
}

function flyPurchase(plan: FlightBuilder, change: FlightChange, at: number): number {
    return Math.max(flyGoods(plan, change, at), flyShillings(plan, change, at))
}

/** R-3.6 The food a Migrate pays leaves with the pawn that rolls. */
function rollForFood(plan: FlightBuilder, change: FlightChange, at: number): number {
    return Math.max(pawnsEntering(plan, change, at), flyGoods(plan, change, at))
}

function paysATrade(action: GameAction | undefined): boolean {
    return isGuildAction(action) && action.fn === 'trade' && action.metadata?.payment !== undefined
}

function secondsOf(flights: readonly Flight[]): number {
    return flights.reduce(
        (longest, { legs }) => Math.max(longest, ...legs.map(({ at, duration }) => at + duration)),
        0
    )
}

export function planFlights(change: FlightChange): FlightPlan {
    const plan = new FlightBuilder()
    const paidFirst = paysGoodsFirst(change, change.action)
    const tends = isTendLandscape(change.action)
    const paidRolling = isMigrate(change.action) && rollsFromPopup(change)
    // R-3.6 The pawn pressed leaves before what its going changes.
    const leavesFirst = isMigrate(change.action)
    // R-4.12.4, R-4.12.5 What a dawn brings drops onto the board itself.
    const drops = change.action !== undefined && dropsOnTheBoard(change.action)
    // R-4.12.1 to R-4.12.3 The board shows a dawn's scores and fills itself.
    if (isBeginDawn(change.action)) {
        return { flights: [], seconds: 0 }
    }
    if (isScoreGame(change.action)) {
        return flyTheSums(plan, change, change.action)
    }
    const rows = [
        ...(leavesFirst ? [pawnsGoingHome] : []),
        ...(paidFirst ? [flyGoods] : []),
        ...(tends ? [flyTendPayment] : []),
        flyCards,
        paidRolling ? rollForFood : pawnsEntering,
        flyMarkers,
        flyTrackDiscs,
        flyTiles,
        flyVessel,
        ...(paysATrade(change.action)
            ? [flyPurchase]
            : tends
              ? [fillLandscape]
              : [...(paidFirst || paidRolling || drops ? [] : [flyGoods]), flyShillings]),
        ...(leavesFirst ? [] : [pawnsGoingHome]),
        flyWrits,
        ...(drops ? [] : [flySeals]),
        flyScores
    ]
    let cursor = 0
    for (const row of rows) {
        const ends = row(plan, change, cursor)
        cursor = ends > cursor ? ends + RowGap : cursor
    }
    const fares = fareFlights(change)
    return {
        flights: plan.flights,
        seconds: secondsOf(plan.flights),
        tallies: talliesOf(change, plan.flights),
        ...(fares.length > 0 ? { fares } : {})
    }
}

/** R-6.2 A charter sealed flies nothing (R-4.4.3). */
function flyTheSums(
    plan: FlightBuilder,
    change: FlightChange,
    { metadata }: ScoreGame
): FlightPlan {
    const stops = metadata ? planEndRun(metadata, 0).stops : []
    for (const { sums, fliesAt, landsAt } of stops) {
        for (const { playerId, vp } of sums) {
            plan.fly(
                'score',
                { kind: 'sum', playerId, vp },
                { kind: 'stage', playerId },
                seatOf(playerId, { part: 'score' }),
                fliesAt,
                { duration: landsAt - fliesAt, arc: false }
            )
        }
    }
    return {
        flights: plan.flights,
        seconds: secondsOf(plan.flights),
        tallies: tallyThePlate(change, plan.flights)
    }
}

function talliesOf(change: FlightChange, flights: readonly Flight[]): readonly PlateTally[] {
    return [...tallyThePlate(change, flights), ...tallyTheLandscape(change, flights)]
}

const ScoreCopySize = 40
const CardCopySize = 28

/** R-3.14.1, R-3.14.2 The play is public, so every seat plans the same. */
function flyCards(plan: FlightBuilder, { from, action }: FlightChange, at: number): number {
    const { combat, starve } = from.flow
    const fly = (playerId: string, to: FlightEnd) =>
        plan.fly(
            'cards',
            { kind: 'card', card: 'defend', playerId },
            { kind: 'hand', playerId, card: 'defend' },
            to,
            at,
            { duration: CardFlightSeconds }
        )
    if (action && isAnswerAttack(action) && action.flipDefend && combat?.defenderId) {
        return fly(combat.defenderId, {
            kind: 'board',
            point: spaceGeometry(combat.spaceId).centre,
            size: CardCopySize,
            piece: 'tally:shield'
        })
    }
    if (action && isAnswerStarve(action) && action.royalImmunity && starve) {
        return fly(starve.targetPlayerId, {
            kind: 'board',
            point: spaceGeometry(starve.spaceId)[starve.role],
            size: CardCopySize
        })
    }
    return at
}

/**
 * R-6 The table draws no score ring. R-3.14.1 Defend played in turn scores from the card itself.
 */
function flyScores(plan: FlightBuilder, change: FlightChange, at: number) {
    const { from, to, action } = change
    let launch = at
    let ends = at
    const defender = isPlayDefend(action) ? action.playerId : undefined
    for (const player of to.players) {
        const gained = player.score - from.getPlayerState(player.playerId).score
        if (gained !== 0) {
            ends = plan.fly(
                'score',
                { kind: 'score', playerId: player.playerId, change: gained },
                player.playerId === defender
                    ? { kind: 'played', playerId: player.playerId, card: 'defend' }
                    : (reeveScoreSpot(change, player.playerId) ?? {
                          kind: 'table',
                          size: ScoreCopySize
                      }),
                seatOf(player.playerId, { part: 'score' }),
                launch
            )
            launch += GoodGap
        }
    }
    return ends
}

/** With no Action no writ's face can be named, so every writ is a back. */
export function planDirectFlights(change: Omit<FlightChange, 'action'>): FlightPlan {
    const { flights } = planFlights({
        from: change.from,
        to: change.to,
        ...(change.viewerId ? { viewerId: change.viewerId } : {}),
        ...(change.undone ? { undone: change.undone } : {}),
        ...(change.apart ? { apart: change.apart } : {})
    })
    const direct = flights.map((flight): Flight => {
        const last = flight.legs[flight.legs.length - 1]
        const turned = flight.legs.flatMap(({ turnTo }) => (turnTo ? [turnTo] : [])).at(-1)
        return {
            id: flight.id,
            row: flight.row,
            face: turned ?? flight.face,
            from: flight.from,
            legs: [{ to: last.to, at: 0, duration: FastSeconds }]
        }
    })
    return {
        flights: direct,
        seconds: secondsOf(direct),
        ...(change.undone ? { tallies: tallyThePlate(change, direct) } : {})
    }
}
