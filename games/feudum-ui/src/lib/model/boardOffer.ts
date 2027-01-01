import type { BoundingBox, Point } from '@tabletop/common'
import {
    ActionType,
    cardTurnSeat,
    GuildById,
    MachineState,
    Monsters,
    placeDiscOffer,
    printedSpaceNumber,
    reasonPlaceDiscRefused,
    setupSeat,
    StartingSpaceIds,
    type ActionCardKind,
    type Good,
    type GuildId,
    type HydratedFeudumGameState,
    type Landscape,
    type Character,
    type FlowState,
    type LandscapeKind,
    type LocationKind,
    type MonsterId,
    type PawnNumber,
    type PieceRef,
    type PilferResource,
    type PilferSource,
    type PlaceDiscOffer,
    type RegionId,
    type RouteMedium,
    type SpaceId,
    type MarkerRole,
    type RouteId,
    type TileId,
    type VesselType,
    type MilitarySpaceId,
    type VoyageSpaceId
} from '@tabletop/feudum'
import type { ChipSize } from './chipSize.js'
import type { FightArt, WeaponKind } from './fightTally.js'
import type { HaulGround } from './haulTabs.js'
import { reeveSpaceOf, type ReeveSpace } from './reeveSpot.js'

type Combat = Readonly<NonNullable<FlowState['combat']>>

export type BoardTarget =
    | `space:${SpaceId}`
    | `pawn:${string}:${PawnNumber}`
    | `monster:${MonsterId}`
    | `feudum:${SpaceId}`
    | `marker:${SpaceId}:${string}:${string}`
    | `stack:${RegionId}`
    | `pilfer:${SpaceId}:${PilferSource}:${PilferResource}`
    | `guild:${GuildId}`
    | `voyage:${number}`
    | `military:${number}`
    | `way:${RouteId}`
    | `seal:${SpaceId}:${string}`
    | `reeve:${ReeveSpace}`

export function isPiece(target: BoardTarget): boolean {
    return target.startsWith('pawn:') || target.startsWith('monster:')
}

/** R-3.16 */
export function guildTarget(guildId: GuildId): BoardTarget {
    return `guild:${guildId}`
}

/** R-4.7 */
export function reeveTarget(space: ReeveSpace): BoardTarget {
    return `reeve:${space}`
}

/** R-4.2 */
export function wayTarget(routeId: RouteId): BoardTarget {
    return `way:${routeId}`
}

/** R-3.7.5 */
export function voyageTarget(space: number): BoardTarget {
    return `voyage:${space}`
}

/** R-4.9.1 */
export function militaryTarget(space: number): BoardTarget {
    return `military:${space}`
}

export function voyageNote(space: VoyageSpaceId): ChipNote {
    return {
        kind: 'role',
        label: `Voyage space ${printedSpaceNumber(space)}`,
        art: [{ kind: 'seatDisc' }, { kind: 'word', word: 'Voyage' }]
    }
}

/** R-4.9-H1 */
export function serviceNote(space: MilitarySpaceId): ChipNote {
    return {
        kind: 'role',
        label: `Service space ${printedSpaceNumber(space)}`,
        art: [{ kind: 'seatDisc' }]
    }
}

/** R-4.7 */
export function reeveNote(guildId: GuildId, points: number): ChipNote {
    return {
        kind: 'role',
        label: `Reeve in ${GuildById[guildId].name}, +${points} vp`,
        art: [{ kind: 'reeve' }, { kind: 'seatDisc' }, { kind: 'bonus', count: points }],
        large: true
    }
}

/** R-3.7.5, R-4.9-H1, R-4.7 */
function discNote(offer: PlaceDiscOffer): ChipNote {
    switch (offer.disc) {
        case 'voyage': {
            return voyageNote(offer.space)
        }
        case 'military': {
            return serviceNote(offer.space)
        }
        case 'reeve': {
            return reeveNote(offer.guildId, offer.points)
        }
    }
}

/**
 * R-4.7, R-4.9.1, R-3.7.5 R-4.4-H1 A seat an at-will mandate left with no rank there is refused the
 * placement, and its guild stands for the place.
 */
export function discTarget(
    state: HydratedFeudumGameState,
    playerId: string,
    offer: PlaceDiscOffer
): BoardTarget {
    switch (offer.disc) {
        case 'reeve': {
            const space = reeveSpaceOf(state, playerId, offer.guildId)
            return space ? reeveTarget(space) : guildTarget(offer.guildId)
        }
        case 'military': {
            return militaryTarget(printedSpaceNumber(offer.space))
        }
        case 'voyage': {
            return voyageTarget(printedSpaceNumber(offer.space))
        }
    }
}

export function spaceTarget(spaceId: SpaceId): BoardTarget {
    return `space:${spaceId}`
}

export function pawnTarget(playerId: string, n: PawnNumber): BoardTarget {
    return `pawn:${playerId}:${n}`
}

export function monsterTarget(monsterId: MonsterId): BoardTarget {
    return `monster:${monsterId}`
}

export function feudumTarget(spaceId: SpaceId): BoardTarget {
    return `feudum:${spaceId}`
}

export function markerTarget(spaceId: SpaceId, playerId: string, role: string): BoardTarget {
    return `marker:${spaceId}:${playerId}:${role}`
}

/** R-3.14.2 */
export function sealTarget(spaceId: SpaceId, role: string): BoardTarget {
    return `seal:${spaceId}:${role}`
}

export function stackTarget(region: RegionId): BoardTarget {
    return `stack:${region}`
}

/** R-3.7.1 */
export function pieceTarget(piece: PieceRef): BoardTarget {
    return piece.kind === 'pawn'
        ? pawnTarget(piece.playerId, piece.n)
        : monsterTarget(piece.monsterId)
}

/** R-4.8.2, R-4.8-H1, R-4.10.2 A drunk pawn counts 0, so it is not drawn. */
export function piecesOf(state: HydratedFeudumGameState, playerId: string, spaceId: SpaceId) {
    return {
        pawns: state
            .getPlayerState(playerId)
            .pawns.filter((pawn) => pawn.spaceId === spaceId && pawn.wine !== 'drunk'),
        monsters: Monsters.filter(({ monster }) => {
            const held = state.monsters[monster]
            return held.playerId === playerId && held.spaceId === spaceId
        })
    }
}

/** R-4.8.2 */
export function fightersOf(
    state: HydratedFeudumGameState,
    playerId: string,
    spaceId: SpaceId
): BoardTarget[] {
    const { pawns, monsters } = piecesOf(state, playerId, spaceId)
    return [
        ...pawns.map(({ n }) => pieceTarget({ kind: 'pawn', playerId, n })),
        ...monsters.map(({ monster }) => pieceTarget({ kind: 'monster', monsterId: monster }))
    ]
}

/** R-3.13.1 */
export function combatTarget({ spaceId, target }: Pick<Combat, 'spaceId' | 'target'>): BoardTarget {
    return target.kind === 'feudum'
        ? feudumTarget(spaceId)
        : pieceTarget(
              target.kind === 'pawn'
                  ? { kind: 'pawn', playerId: target.playerId, n: target.n }
                  : { kind: 'monster', monsterId: target.monsterId }
          )
}

/** R-3.7.4 */
export function pilferTarget(
    spaceId: SpaceId,
    from: PilferSource,
    resource: PilferResource
): BoardTarget {
    return `pilfer:${spaceId}:${from}:${resource}`
}

/**
 * `leaving`: R-4.10-H3 a press asks again. `open`: R-4.6.3 its press takes the place of the pick
 * made.
 */
export type BoardRole = 'lit' | 'picked' | 'leaving' | 'being-decided' | 'open' | 'dimmed' | 'plain'

export type ChipKind = 'cost' | 'threat' | 'role' | 'gain'
export type ChipTone = 'rose' | 'amber' | 'tab' | 'cost-tab' | 'haul'

export type ChipArt =
    | {
          readonly kind: 'good'
          readonly good: Good
          readonly count?: number
          /** R-4.3-H3 */
          readonly short?: true
      }
    | { readonly kind: 'seal'; readonly count?: number }
    | { readonly kind: 'disc'; readonly location: LocationKind }
    | { readonly kind: 'step' }
    /** R-3.16.3 */
    | { readonly kind: 'marker'; readonly count?: number; readonly playerId?: string }
    /** R-3.7.5, R-4.8.2 */
    | { readonly kind: 'seatDisc'; readonly count?: number }
    /** R-4.7 */
    | { readonly kind: 'reeve' }
    /** R-4.8 */
    | { readonly kind: 'swords' }
    /** R-4.8.2 */
    | { readonly kind: 'shield'; readonly playerId: string; readonly count?: number }
    /** R-3.13.2 */
    | { readonly kind: 'starved' }
    /** R-4.4.2 */
    | { readonly kind: 'weapon'; readonly weapon: WeaponKind }
    /** R-4.8.2 */
    | { readonly kind: 'bonus'; readonly count: number }
    | { readonly kind: 'shilling'; readonly count?: number }
    /** R-3.7.3 */
    | { readonly kind: 'pawn'; readonly character: Character }
    /** R-4.2.2 */
    | { readonly kind: 'vessel'; readonly vessel: VesselType }
    | { readonly kind: 'word'; readonly word: string }
    /** R-4.3-H1 0 for an earlier tile. */
    | { readonly kind: 'badge'; readonly count: number }
    | { readonly kind: 'total'; readonly count: number }
    /** R-3.14.1, R-3.14.2 */
    | { readonly kind: 'card'; readonly card: ActionCardKind }
    /** R-4.10.2, R-3.16.3, R-4.3-H3 */
    | { readonly kind: 'barrel'; readonly holds?: 'sulfur'; readonly short?: true }
    /** R-4.10.2 */
    | { readonly kind: 'sack' }
    /** R-4.6.3, R-4.2.4 */
    | { readonly kind: 'monster'; readonly monster: MonsterId }
    /** R-4.2.4 */
    | { readonly kind: 'lock' }
    /** R-4.6.1 */
    | { readonly kind: 'line'; readonly across: boolean; readonly count: number }
    /** R-3.13.1 */
    | { readonly kind: 'target'; readonly piece: FightArt }

export interface ChipNote {
    readonly kind: ChipKind
    readonly label: string
    readonly art?: readonly ChipArt[]
    readonly large?: true
    readonly tab?: true
    readonly costTab?: true
    readonly haul?: 'farm' | 'farmer'
    /** R-4.3-H3 */
    readonly apart?: true
}

export interface BoardChip extends ChipNote {
    readonly tone: ChipTone
    readonly size?: ChipSize
}

const ChipPrecedence: readonly ChipKind[] = ['cost', 'threat', 'role', 'gain']
const RoseChips: readonly ChipKind[] = ['cost', 'threat']

export function strongestChip(notes: readonly ChipNote[]): BoardChip | undefined {
    const note = notes.toSorted(
        (a, b) => ChipPrecedence.indexOf(a.kind) - ChipPrecedence.indexOf(b.kind)
    )[0]
    if (!note) {
        return undefined
    }
    if (note.tab) {
        return { ...note, tone: 'tab' }
    }
    if (note.costTab) {
        return { ...note, tone: 'cost-tab' }
    }
    if (note.haul) {
        return { ...note, tone: 'haul' }
    }
    return { ...note, tone: RoseChips.includes(note.kind) ? 'rose' : 'amber' }
}

export interface PickTarget {
    readonly target: BoardTarget
    readonly notes?: readonly ChipNote[]
    /** R-4.2.4 */
    readonly unlit?: boolean
    /** R-4.6.3 */
    readonly open?: true
    readonly declines?: true
    /** R-3.7.1 */
    readonly reach?: number
    /** R-4.2 One per way. */
    readonly ways?: readonly RouteMedium[]
    /** R-3.13.2 */
    readonly dashed?: true
    /** R-3.14.1, R-3.14.2, R-4.10.1 */
    readonly still?: true
    /** R-4.10-H3 */
    readonly leaves?: true
    /** R-4.10.1 */
    readonly asksAgain?: true
    readonly seatId?: string
}

/** R-4.2, R-4.2.3 */
export interface WayPicture {
    readonly target: BoardTarget
    readonly art:
        | { readonly kind: 'vessel'; readonly vessel: VesselType }
        | { readonly kind: 'fare'; readonly count: number }
    readonly label: string
    readonly ring: boolean
}

/** R-3.7.1 */
export interface ReachRoute {
    readonly routeId: RouteId
    readonly from: SpaceId
    readonly to: SpaceId
    readonly medium: RouteMedium
    readonly far: boolean
    readonly picture?: WayPicture
}

/** R-3.7.1 */
export interface StagedPiece {
    readonly target: BoardTarget
    readonly from: SpaceId
    readonly to: SpaceId
    /** R-4.2.2 */
    readonly vessel?: VesselType
}

/** R-3.7.1, R-3.7.3 */
export interface TrailStep {
    readonly n: number
    readonly piece: PieceRef
    readonly from: SpaceId
    readonly to: SpaceId
    readonly medium: RouteMedium
    readonly godspeed?: boolean
    /** R-4.2.2 */
    readonly rides?: VesselType
    /** R-4.2.2 */
    readonly boards?: true
    /** R-4.2.2 */
    readonly leaves?: VesselType
}

/** R-4.2.2 */
export interface VesselMoved {
    readonly spaceId: SpaceId
    readonly vessel: VesselType
    readonly by: 1 | -1
}

/** R-4.2.2 */
export function vesselsMovedBy(steps: readonly TrailStep[]): readonly VesselMoved[] {
    return steps.flatMap(({ from: spaceId, rides, boards, leaves }): VesselMoved[] => [
        ...(leaves ? [{ spaceId, vessel: leaves, by: 1 as const }] : []),
        ...(boards && rides ? [{ spaceId, vessel: rides, by: -1 as const }] : [])
    ])
}

export interface MapPick {
    readonly action: ActionType
    /** R-3.7 */
    readonly stuck?: true
    readonly deciderId: string
    readonly targets: readonly PickTarget[]
    readonly picked: readonly BoardTarget[]
    readonly isPublic: boolean
    readonly trail?: readonly TrailStep[]
    readonly reachRoutes?: readonly ReachRoute[]
    readonly staged?: readonly StagedPiece[]
    readonly vesselsMoved?: readonly VesselMoved[]
    readonly previews?: readonly MarkerPlan[]
    readonly landscape?: LandscapePlan
}

/** R-3.9.3, R-4.3.4 */
export interface LandscapePlan {
    readonly spaceId: SpaceId
    readonly tileId: TileId
    readonly landscape: LandscapeKind
    readonly resource: Landscape['resource']
    readonly filled: number
}

/** R-3.8 */
export interface MarkerPlan {
    readonly spaceId: SpaceId
    readonly role: MarkerRole
}

export interface MarkerPreview extends MarkerPlan {
    readonly target: BoardTarget
    readonly playerId: string
    readonly declines: boolean
    readonly size?: ChipSize
}

export interface StagePick {
    readonly targets: readonly PickTarget[]
    /** R-3.7 */
    readonly stuck?: true
    readonly picked: readonly BoardTarget[]
    readonly trail?: readonly TrailStep[]
    readonly reachRoutes?: readonly ReachRoute[]
    readonly staged?: readonly StagedPiece[]
    readonly vesselsMoved?: readonly VesselMoved[]
    readonly previews?: readonly MarkerPlan[]
    readonly landscape?: LandscapePlan
}

export interface BoardStages {
    readonly startingPawnSpace?: SpaceId
    /** R-3.2 */
    readonly cardPick?: StagePick
    /** R-3.7 */
    readonly movePick?: StagePick
    readonly guildPick?: StagePick
    /** R-4.4-H1 */
    readonly atWillPick?: StagePick & { readonly action: ActionType; readonly deciderId: string }
    /** R-4.10-H4 Several seats decide at once. */
    readonly nourishPick?: StagePick & { readonly deciderId: string }
    /** R-4.3.4 */
    readonly landscapesPick?: StagePick & { readonly deciderId: string }
    /** R-3.14.2 */
    readonly sealPick?: { readonly deciderId: string; readonly targets: readonly BoardTarget[] }
}

/** R-1.4.9 */
function startingPawnPick(
    state: HydratedFeudumGameState,
    stages: BoardStages
): MapPick | undefined {
    const deciderId = setupSeat(state)
    if (!deciderId) {
        return undefined
    }
    return {
        action: ActionType.PlaceStartingPawn,
        deciderId,
        targets: StartingSpaceIds.map((spaceId) => ({ target: spaceTarget(spaceId) })),
        picked: stages.startingPawnSpace ? [spaceTarget(stages.startingPawnSpace)] : [],
        isPublic: true
    }
}

/** R-3.2 */
function cardPlayPick(state: HydratedFeudumGameState, stages: BoardStages): MapPick | undefined {
    const deciderId = cardTurnSeat(state)
    const pick = stages.guildPick ?? stages.movePick ?? stages.cardPick
    return deciderId && pick
        ? {
              action: ActionType.ForfeitCard,
              deciderId,
              ...pick,
              isPublic: false
          }
        : undefined
}

/** R-4.4-H1 */
function atWillMapPick(stages: BoardStages): MapPick | undefined {
    return stages.atWillPick && { ...stages.atWillPick, isPublic: false }
}

/** R-3.14.1 */
function defencePick(state: HydratedFeudumGameState): MapPick | undefined {
    const { combat } = state.flow
    if (!combat?.defenderId) {
        return undefined
    }
    const asked = combatTarget(combat)
    return {
        action: ActionType.AnswerAttack,
        deciderId: combat.defenderId,
        targets: [{ target: asked, still: true }],
        picked: [asked],
        isPublic: true
    }
}

/** R-4.8.2 */
function attackPick(state: HydratedFeudumGameState): MapPick | undefined {
    const { combat } = state.flow
    const attackerId = cardTurnSeat(state)
    if (!combat || attackerId === undefined) {
        return undefined
    }
    const attacked = combatTarget(combat)
    return {
        action: ActionType.CommitAttack,
        deciderId: attackerId,
        targets: [attacked, ...fightersOf(state, attackerId, combat.spaceId)].map((target) => ({
            target,
            still: true
        })),
        picked: [attacked],
        isPublic: false
    }
}

/** R-3.14.2 */
function immunityPick(state: HydratedFeudumGameState): MapPick | undefined {
    const { starve } = state.flow
    if (!starve) {
        return undefined
    }
    const asked = markerTarget(starve.spaceId, starve.targetPlayerId, starve.role)
    const starverId = cardTurnSeat(state)
    return {
        action: ActionType.AnswerStarve,
        deciderId: starve.targetPlayerId,
        targets: [{ target: asked, still: true, ...(starverId ? { seatId: starverId } : {}) }],
        picked: [asked],
        isPublic: true
    }
}

/** R-4.7, R-4.9.1, R-3.7.5 */
function discPick(state: HydratedFeudumGameState): MapPick | undefined {
    const [deciderId] = state.activePlayerIds
    const offer = deciderId ? placeDiscOffer(state, deciderId) : undefined
    if (!offer) {
        return undefined
    }
    const refused = reasonPlaceDiscRefused(state, deciderId, true) !== undefined
    const note = refused ? undefined : discNote(offer)
    return {
        action: ActionType.PlaceDisc,
        deciderId,
        targets: [
            {
                target: discTarget(state, deciderId, offer),
                ...(refused ? { unlit: true } : {}),
                ...(note ? { notes: [note], declines: true } : {})
            }
        ],
        picked: [],
        isPublic: true
    }
}

/** R-3.11 */
export function harvestPick(spaceId: SpaceId, deciderId: string, isPublic: boolean): MapPick {
    const farm = spaceTarget(spaceId)
    return {
        action: ActionType.ChooseFavours,
        deciderId,
        targets: [{ target: farm, still: true }],
        picked: [farm],
        isPublic
    }
}

/** docs/hidden-information.md: another seat's map says nothing of the choice (R-3.11.3). */
function favoursPick(state: HydratedFeudumGameState): MapPick | undefined {
    const [deciderId] = state.activePlayerIds
    const { harvest } = state.flow
    return harvest && deciderId ? harvestPick(harvest.spaceId, deciderId, false) : undefined
}

const MapPicks: Partial<
    Record<
        MachineState,
        (state: HydratedFeudumGameState, stages: BoardStages) => MapPick | undefined
    >
> = {
    [MachineState.PlacingStartingPawn]: startingPawnPick,
    [MachineState.PlayingCards]: (state, stages) =>
        atWillMapPick(stages) ?? cardPlayPick(state, stages),
    [MachineState.SelectingHands]: (_state, stages) => atWillMapPick(stages),
    [MachineState.DiscardingWrits]: (_state, stages) => atWillMapPick(stages),
    [MachineState.Nourishing]: (_state, stages) =>
        atWillMapPick(stages) ??
        (stages.nourishPick
            ? { action: ActionType.Nourish, ...stages.nourishPick, isPublic: false }
            : undefined),
    [MachineState.CollectingLandscapes]: (_state, stages) =>
        stages.landscapesPick
            ? { action: ActionType.CollectLandscapes, ...stages.landscapesPick, isPublic: false }
            : undefined,
    [MachineState.InspectingHarvest]: favoursPick,
    [MachineState.PlacingDisc]: discPick,
    [MachineState.AwaitingDefence]: defencePick,
    [MachineState.CommittingAttack]: (state, stages) => atWillMapPick(stages) ?? attackPick(state),
    [MachineState.AwaitingImmunity]: immunityPick
}

export function openMapPick(
    state: HydratedFeudumGameState,
    stages: BoardStages
): MapPick | undefined {
    return MapPicks[state.machineState]?.(state, stages)
}

export interface BoardTargetOffer {
    readonly role: BoardRole
    readonly chip?: BoardChip
    /** R-4.3-H3 */
    readonly owed?: BoardChip
    readonly declines?: true
    readonly reach?: number
    readonly ways?: readonly RouteMedium[]
    readonly dashed?: true
    /** R-3.14.1, R-3.14.2 */
    readonly still?: true
    readonly asksAgain?: true
    /** R-3.14.2 */
    readonly standing?: true
    readonly seatId?: string
    /** R-4.7 */
    readonly grown?: true
}

export interface BoardOffer {
    readonly targets: ReadonlyMap<BoardTarget, BoardTargetOffer>
    readonly dimsRest: boolean
    readonly deciderId?: string
    /** This seat's alone (R-X.1). */
    readonly trail?: readonly TrailStep[]
    /** R-X.1 */
    readonly reachRoutes?: readonly ReachRoute[]
    /** In board units. */
    readonly wayPictureSize?: number
    /** R-X.1 */
    readonly staged?: readonly StagedPiece[]
    /** R-4.2.2, R-X.1 */
    readonly vesselsMoved?: readonly VesselMoved[]
    /** R-3.7.4 */
    readonly undimmed?: ReadonlySet<BoardTarget>
    readonly first?: ReadonlySet<BoardTarget>
    /** R-X.1 */
    readonly previews?: readonly MarkerPreview[]
    readonly marks?: readonly BoundingBox[]
    /** R-X.1 */
    readonly landscape?: LandscapePlan
    readonly packed?: {
        readonly window?: BoundingBox
        readonly alone?: true
        readonly places: ReadonlyMap<BoardTarget, Point>
    }
    readonly haul?: HaulGround
}

export const NoBoardOffer: BoardOffer = { targets: new Map(), dimsRest: false }

export function roleOf(offer: BoardOffer, target: BoardTarget): BoardRole {
    const dims = offer.dimsRest && offer.undimmed?.has(target) !== true
    return offer.targets.get(target)?.role ?? (dims ? 'dimmed' : 'plain')
}

export function chipOf(offer: BoardOffer, target: BoardTarget): BoardChip | undefined {
    return offer.targets.get(target)?.chip
}

export function declinesOf(offer: BoardOffer, target: BoardTarget): boolean {
    const offered = offer.targets.get(target)
    return offered?.declines === true && offered.role === 'lit'
}

export interface BoardViewer {
    readonly viewerId?: string
    readonly validActions: readonly string[]
    readonly viewingHistory: boolean
    readonly updatingVisibleState: boolean
}

function deciderRole(
    pick: MapPick,
    { target, unlit, open, leaves }: Pick<PickTarget, 'target' | 'unlit' | 'open' | 'leaves'>
): BoardRole {
    if (unlit) {
        return 'dimmed'
    }
    if (open) {
        return 'open'
    }
    if (leaves) {
        return 'leaving'
    }
    return pick.picked.includes(target) ? 'picked' : 'lit'
}

function previewsOf(pick: MapPick, plans: readonly MarkerPlan[]): readonly MarkerPreview[] {
    return plans.map((plan) => {
        const target = spaceTarget(plan.spaceId)
        const declines = pick.targets.some((each) => each.target === target && each.declines)
        return { ...plan, target, playerId: pick.deciderId, declines }
    })
}

export function walkingOffer(
    offer: BoardOffer,
    steps: number,
    left: 'steps' | 'pilfer'
): BoardOffer {
    const { staged, trail = [] } = offer
    const dark = left === 'steps'
    const coming = [...offer.targets].flatMap(([target, { role }]) =>
        (role === 'lit' || role === 'picked') && !target.startsWith('pilfer:') ? [target] : []
    )
    return {
        targets: new Map(
            coming.map((target) => [
                target,
                { role: dark && !isPiece(target) ? 'dimmed' : 'plain' }
            ])
        ),
        // R-4.1 Each piece keeps the slot it then has.
        first: new Set(coming.filter(isPiece)),
        dimsRest: dark && offer.dimsRest,
        ...(staged ? { staged } : {}),
        trail: trail.slice(0, trail.length - steps)
    }
}

/** R-4.2.2 */
export function offerAtStep(
    offer: BoardOffer,
    trail: readonly TrailStep[],
    { n, piece, rides }: TrailStep
): BoardOffer {
    const target = pieceTarget(piece)
    return {
        ...offer,
        staged: (offer.staged ?? []).map((one) => {
            const { vessel: _last, ...stands } = one
            return one.target === target ? { ...stands, ...(rides ? { vessel: rides } : {}) } : one
        }),
        vesselsMoved: vesselsMovedBy(trail.filter((step) => step.n <= n))
    }
}

/** R-4.3.4, R-4.10.1 */
export function litAlone(targets: readonly BoardTarget[]): BoardOffer {
    return {
        targets: new Map(targets.map((target) => [target, { role: 'lit' }])),
        dimsRest: true
    }
}

export function offerOfPick(pick: MapPick | undefined, viewer: BoardViewer): BoardOffer {
    if (viewer.updatingVisibleState || !pick) {
        return NoBoardOffer
    }
    const isDecider = pick.deciderId === viewer.viewerId
    if (!viewer.viewingHistory && isDecider && viewer.validActions.includes(pick.action)) {
        return {
            targets: new Map(
                pick.targets.map(
                    ({
                        target,
                        notes,
                        unlit,
                        open,
                        leaves,
                        declines,
                        reach,
                        ways,
                        dashed,
                        still,
                        asksAgain
                    }) => {
                        const chip = strongestChip(notes?.filter(({ apart }) => !apart) ?? [])
                        const owed = strongestChip(notes?.filter(({ apart }) => apart) ?? [])
                        const role = deciderRole(pick, { target, unlit, open, leaves })
                        return [
                            target,
                            {
                                role,
                                ...(chip ? { chip } : {}),
                                ...(owed ? { owed } : {}),
                                ...(declines ? { declines } : {}),
                                ...(reach ? { reach } : {}),
                                ...(ways ? { ways } : {}),
                                ...(dashed ? { dashed } : {}),
                                ...(still ? { still } : {}),
                                ...(asksAgain ? { asksAgain } : {})
                            }
                        ]
                    }
                )
            ),
            dimsRest: pick.targets.some(({ open }) => !open) || pick.stuck === true,
            ...(pick.trail ? { trail: pick.trail } : {}),
            ...(pick.reachRoutes ? { reachRoutes: pick.reachRoutes } : {}),
            ...(pick.staged ? { staged: pick.staged } : {}),
            ...(pick.vesselsMoved ? { vesselsMoved: pick.vesselsMoved } : {}),
            ...(pick.targets.some(({ target }) => target.startsWith('pilfer:'))
                ? { undimmed: new Set(pick.staged?.map(({ target }) => target)) }
                : {}),
            ...(pick.previews ? { previews: previewsOf(pick, pick.previews) } : {}),
            ...(pick.landscape ? { landscape: pick.landscape } : {})
        }
    }
    if (!pick.isPublic || (isDecider && !viewer.viewingHistory)) {
        return NoBoardOffer
    }
    return {
        targets: new Map(
            pick.targets.flatMap(({ target, unlit, seatId }) =>
                unlit ? [] : [[target, { role: 'being-decided', ...(seatId ? { seatId } : {}) }]]
            )
        ),
        dimsRest: false,
        deciderId: pick.deciderId
    }
}

export function deriveBoardOffer(
    state: HydratedFeudumGameState,
    stages: BoardStages,
    viewer: BoardViewer
): BoardOffer {
    return withSeals(offerOfPick(openMapPick(state, stages), viewer), stages.sealPick, viewer)
}

/** R-3.14.2, R-X.1 */
function withSeals(
    offer: BoardOffer,
    seals: BoardStages['sealPick'],
    viewer: BoardViewer
): BoardOffer {
    if (
        !seals ||
        seals.targets.length === 0 ||
        viewer.updatingVisibleState ||
        viewer.viewingHistory ||
        seals.deciderId !== viewer.viewerId ||
        !viewer.validActions.includes(ActionType.ReclaimImmunitySeal)
    ) {
        return offer
    }
    const targets = new Map(offer.targets)
    for (const target of seals.targets) {
        targets.set(target, { role: 'lit', standing: true })
    }
    return { ...offer, targets }
}
