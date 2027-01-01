import { assertExists, type GameAction } from '@tabletop/common'
import type { GameSession } from '@tabletop/frontend-components'
import {
    type ActionCardKind,
    ActionType,
    attackerMayAdd,
    beadValue,
    type BeadValue,
    type CardPlayInput,
    cardTilesSpent,
    type Character,
    Conquer,
    conquerOffers,
    discChoices,
    type DiscId,
    Explore,
    exploreOffer,
    type FeudumProjectedState,
    type GoodPrice,
    goodsShort,
    GuildById,
    type GuildId,
    Harvest,
    type HarvestMode,
    harvestOffers,
    type HydratedFeudumGameState,
    Improve,
    type Landscape,
    type ImproveOffer,
    Influence,
    influenceOffers,
    influencePreview,
    type Good,
    type LocationKind,
    Migrate,
    MigrateFood,
    type PawnNumber,
    PlayDefend,
    reasonConquerRefused,
    reasonExploreRefused,
    reasonHarvestRefused,
    reasonImproveRefused,
    reasonInfluenceRefused,
    reasonMigrateRefused,
    reasonPlayDefendRefused,
    reasonStarveThePeopleRefused,
    reasonTaxRefused,
    reasonTendLandscapeRefused,
    type RegionId,
    regionOf,
    Spaces,
    reinforcementsOffered,
    type SpaceId,
    StartingSpaceIds,
    type StarveOffer,
    starveOffers,
    StarveThePeople,
    Tax,
    TendLandscape,
    tendLandscapePreview,
    type TileId,
    titled,
    type VesselType,
    writDeckCount
} from '@tabletop/feudum'
import { SpaceCentres } from '$lib/utils/spaceCentres.js'
import {
    combatTarget,
    markerTarget,
    pawnTarget,
    spaceTarget,
    stackTarget,
    type BoardTarget,
    type ChipArt,
    type ChipNote,
    type LandscapePlan,
    type MarkerPlan
} from './boardOffer.js'
import {
    cardModes,
    improvable,
    migratable,
    tendable,
    type CardAction,
    type PrintedCost,
    type TurnContext
} from './cardModes.js'
import type { SendPreview } from './confirmingSend.js'
import { costOfPrice, type CostPiece } from './costTab.js'
import { rankedDie, type DieArt } from './guildDie.js'
import { fightTallyOf, NoExtras, type FightTally } from './fightTally.js'
import { conquerTabs, StarveTab } from './fightTabs.js'
import type { HarvestSplit } from './harvestDeal.js'
import { coverNeeds, coverSpends, shortGoods, type CoveredPayment } from './tileCover.js'
import { tileArt, tileName, type TileArt } from './tileName.js'

/** R-3.8 Each press stacks the whole choice on one stage, as a stage set clears every later one. */
export interface InfluenceChoice {
    /** R-3.8-H1, R-1.1 */
    readonly spaces?: readonly SpaceId[]
    /** R-3.8.3 */
    readonly money?: SpaceId
    /** R-3.8.3 */
    readonly moneyOut?: true
}

export type TurnDraftValues = {
    /** R-3.3 */
    secondCard: true
    /** R-3.3 */
    raised: ActionCardKind
    card: ActionCardKind
    /** R-3.15 */
    replay: ActionCardKind
    /** R-3.15.2 */
    dejaVu: true
    /** R-4.3-H3 */
    dejaVuTile: TileId
    mode: CardAction
    pawn: PawnNumber
    tile: TileId
    /** R-3.8, R-3.8.3, R-1.1 */
    influence: InfluenceChoice
    space: SpaceId
    target: BoardTarget
    /** R-4.4-H1 */
    cover: readonly TileId[]
    character: Character
    guild: GuildId
    disc: DiscId
    /** R-4.3-H1 */
    fallback: RegionId
    harvest: HarvestMode
    collect: boolean
    barrel: number
    /** Last, so it clears no other stage. */
    sent: true
}

export const TurnStageOrder = [
    'secondCard',
    'raised',
    'card',
    'replay',
    'dejaVu',
    'dejaVuTile',
    'mode',
    'pawn',
    'influence',
    'space',
    'cover',
    'tile',
    'target',
    'character',
    'guild',
    'disc',
    'fallback',
    'harvest',
    'collect',
    'barrel',
    'sent'
] as const satisfies readonly (keyof TurnDraftValues)[]
type MissingStages = Exclude<keyof TurnDraftValues, (typeof TurnStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export type TurnStage = (typeof TurnStageOrder)[number]

export interface TurnPresser {
    pick<K extends TurnStage>(stage: K, value: TurnDraftValues[K]): void
    stack(stage: 'influence', value: TurnDraftValues['influence']): void
}
export type TurnPress = (draft: TurnPresser) => void

export interface DiscArt {
    readonly kind: 'disc'
    readonly location: LocationKind
    /** R-3.9.1 */
    readonly guild?: GuildId
    readonly back?: LocationKind
}

export type PieceArt =
    | { readonly kind: 'writ-back' }
    | { readonly kind: 'seal' }
    | {
          readonly kind: 'vessel'
          readonly vessel: VesselType
          /** R-4.2.2 */
          readonly cost?: readonly CostPiece[]
      }
    /** R-4.2 */
    | { readonly kind: 'road' }
    /** R-4.2.3 In shillings. */
    | { readonly kind: 'fare'; readonly count: number }

/** R-3.11.1, R-3.11.2 */
export interface HarvestArt {
    readonly kind: 'harvest'
    readonly farm: number
    readonly seat?: number
    readonly bead?: BeadValue
}

export type ChoiceArt =
    | TileArt
    | DieArt
    | DiscArt
    | PieceArt
    | HarvestArt
    | { readonly kind: 'good'; readonly good: Good }
    | BarrelArt
    | RewardArt

/** R-4.10.2 */
export interface BarrelArt {
    readonly kind: 'barrel'
}

/** R-4.6.3 */
export interface RewardArt {
    readonly kind: 'reward'
    readonly food: number
    readonly shillings: number
}

export interface PanelChoice {
    readonly label: string
    readonly art?: ChoiceArt
    readonly shown?: string
    readonly note?: ChipNote
    /** R-3.4 */
    readonly cost?: PrintedCost
    readonly picked: boolean
    readonly refusal?: string
    readonly spent?: boolean
    readonly waits?: true
    readonly press?: TurnPress
    /** Read only while the row is pointed at. */
    readonly lights?: () => readonly BoardTarget[]
}

export interface FlowPick {
    readonly target: BoardTarget
    readonly notes?: readonly ChipNote[]
    readonly press: TurnPress
    readonly decline?: TurnPress
    /** R-3.13.2 */
    readonly dashed?: true
}

/** R-4.8.2, R-4.8-H5 */
export interface FlowFight {
    readonly tally: FightTally
    readonly broken: boolean
    readonly press: TurnPress
}

/** R-3.13.2 */
export interface FlowStarveSend {
    readonly target: BoardTarget
    readonly press: TurnPress
}

export interface FlowPopup {
    readonly anchor: BoardTarget
    readonly heading?: string
    readonly choices: readonly PanelChoice[]
    readonly cost?: readonly CostPiece[]
    readonly close?: () => void
    /** R-4.4-H1 */
    readonly paidOnPlate?: true
    readonly pictures?: true
    /** R-3.11.3 */
    readonly goods?: true
    readonly unseen?: true
    /** R-3.11.1 */
    readonly rows?: true
    /** R-3.11.2 */
    readonly split?: HarvestSplit
    readonly pointed?: true
    readonly tailed?: true
    readonly joined?: 'ways' | 'farm'
    readonly byChip?: true
    readonly columns?: number
    readonly decline?: PopupPress
    readonly declineOutside?: true
    readonly send?: PopupPress
}

export interface PopupPress {
    readonly label: string
    readonly press: () => void | Promise<void>
}

type ActionMaker = Pick<
    GameSession<FeudumProjectedState, HydratedFeudumGameState>,
    'createPlayerAction'
>

export interface FlowPlay extends SendPreview {
    readonly build: (maker: ActionMaker) => GameAction
}

export interface FlowView {
    readonly picks: readonly FlowPick[]
    readonly picked: readonly BoardTarget[]
    readonly rows: readonly PanelChoice[]
    readonly popup?: FlowPopup
    /** R-4.4-H1 */
    readonly payment?: CoveredPayment
    readonly line?: string
    /** For a screen reader alone. */
    readonly spoken?: string
    /** R-4.8.2 */
    readonly fight?: FlowFight
    /** R-3.13.2 */
    readonly starveSend?: FlowStarveSend
    /** R-X.2 */
    readonly primaryName?: string
    readonly primaryNamed?: string
    readonly confirms?: boolean
    readonly play?: FlowPlay
    /** R-3.8-H1 What Done on the card sends while a pick is still open. */
    readonly donePlay?: FlowPlay
    readonly handedOff?: ActionType
    /** R-1.1 */
    readonly markersLeft?: number
    /** R-3.8 */
    readonly previews?: readonly MarkerPlan[]
    /** R-3.9.3, R-4.3.4 */
    readonly landscape?: LandscapePlan
}

export function pickIn(
    view: Pick<FlowView, 'picks' | 'popup'> | undefined,
    target: BoardTarget
): FlowPick | undefined {
    return view?.popup ? undefined : view?.picks.find((pick) => pick.target === target)
}

export interface FlowInput extends TurnContext {
    readonly input: CardPlayInput
    readonly read: <K extends TurnStage>(stage: K) => TurnDraftValues[K] | undefined
}

const Empty: FlowView = { picks: [], picked: [], rows: [] }

const Pick =
    <K extends TurnStage>(stage: K, value: TurnDraftValues[K]): TurnPress =>
    (draft) => {
        draft.pick(stage, value)
    }

const Ordinals = ['first', 'second', 'third', 'fourth', 'fifth'] as const

/** The board prints no number on a space, so it is told by where it stands in its region. */
export function spaceLabel(spaceId: SpaceId): string {
    const region = regionOf(spaceId)
    const further = Spaces.filter(
        (other) => other.region === region && SpaceCentres[other.id].x < SpaceCentres[spaceId].x
    )
    return `the ${Ordinals[further.length]} ${region} from the left`
}

const VesselNames: Readonly<Record<VesselType, string>> = {
    ship: 'a ship',
    submersible: 'a submersible',
    'flying-machine': 'a flying machine'
}

/** R-1.1 A seat's pawns are alike, so none is told by number. */
export function pawnPlace(
    {
        character,
        spaceId,
        vessel
    }: {
        readonly character: Character
        readonly spaceId: SpaceId
        readonly vessel?: VesselType
    },
    nameOf = spaceLabel
): string {
    const place = `${GuildById[character].name} at ${nameOf(spaceId)}`
    return vessel ? `${place}, on ${VesselNames[vessel]}` : place
}

function sendAt(
    say: (nameOf: (spaceId: SpaceId) => string) => string
): Pick<FlowView, 'primaryName' | 'primaryNamed'> {
    return { primaryName: say((id) => `the ${regionOf(id)}`), primaryNamed: say(spaceLabel) }
}

function placeOfPawn(
    state: HydratedFeudumGameState,
    playerId: string,
    n: PawnNumber,
    nameOf = spaceLabel
): string {
    const pawn = state.getPlayerState(playerId).pawns.find((entry) => entry.n === n)
    assertExists(pawn?.spaceId, `R-3.6 Pawn ${n} stands on the board`)
    assertExists(pawn.character, `R-3.6 Pawn ${n} on the board has a character`)
    return pawnPlace({ ...pawn, character: pawn.character, spaceId: pawn.spaceId }, nameOf)
}

function playIf(
    reason: string | undefined,
    build: FlowPlay['build'],
    preview: SendPreview = {}
): FlowPlay | undefined {
    return reason === undefined ? { ...preview, build } : undefined
}

/** R-3.6.1 */
function reasonNoneEnter({ state, playerId, input }: FlowInput): string | undefined {
    return reasonMigrateRefused(state, playerId, {
        ...input,
        pawn: state.getPlayerState(playerId).pawns[0].n,
        onto: { character: 'farmer', spaceId: StartingSpaceIds[0] }
    })
}

/** R-4.3-H3 */
interface CardPayment {
    readonly owed: readonly Good[]
    readonly shown: Pick<FlowView, 'payment'>
    /** R-3.15.2 */
    readonly carried: Pick<CardPlayInput, 'wildTiles'>
}

function cardPayment({ state, playerId, input, read }: FlowInput, price: GoodPrice): CardPayment {
    const table = cardTilesSpent(state, playerId, input)
    const needs = coverNeeds(goodsShort(table, playerId, price))
    const payment = { needs, cover: read('cover') ?? [] }
    const wildTiles = [...(input.wildTiles ?? []), ...coverSpends(payment.cover, needs)]
    return {
        owed: shortGoods(payment),
        shown: needs.length > 0 ? { payment } : {},
        carried: wildTiles.length > 0 ? { wildTiles } : {}
    }
}

/** R-3.6 */
function migrateFlow(flow: FlowInput): FlowView {
    const { state, playerId, input, read } = flow
    const offers = migratable(flow, input)
    const pawn = read('pawn')
    const spaceId = read('space')
    // R-1.1, R-3.6.2
    const [entering] = offers.pawnsOff
    const picks: FlowPick[] = [
        ...[...offers.spaces, ...offers.distantKinSpaces].map((id) => ({
            target: spaceTarget(id),
            press: Pick('space', id)
        })),
        ...offers.pawnsOn.map((n) => ({
            target: pawnTarget(playerId, n),
            press: Pick('pawn', n)
        }))
    ]
    if (spaceId === undefined || entering === undefined) {
        const data = pawn === undefined ? undefined : { ...input, pawn, onto: 'off' as const }
        // R-4.4-H1
        const line = offers.pawnsOff.length > 0 ? undefined : reasonNoneEnter(flow)
        return {
            ...Empty,
            picks,
            picked: pawn === undefined ? [] : [pawnTarget(playerId, pawn)],
            ...(line ? { line } : {}),
            ...(data
                ? {
                      ...sendAt(
                          (nameOf) =>
                              `Migrate the ${placeOfPawn(state, playerId, data.pawn, nameOf)} off`
                      ),
                      play: playIf(reasonMigrateRefused(state, playerId, data), (maker) =>
                          maker.createPlayerAction(Migrate, data)
                      )
                  }
                : {})
        }
    }
    const distantKin = offers.distantKinSpaces.includes(spaceId)
    const picked = [spaceTarget(spaceId)]
    const { owed, shown, carried } = cardPayment(flow, MigrateFood)
    const character = owed.length > 0 ? undefined : read('character')
    if (!character) {
        return {
            ...Empty,
            picks,
            picked,
            ...shown,
            popup: {
                anchor: spaceTarget(spaceId),
                cost: costOfPrice(MigrateFood, owed),
                tailed: true,
                choices: offers.characters.map(({ character: choice, rank }) => ({
                    ...rankedDie(choice, rank),
                    picked: false,
                    ...(owed.length > 0
                        ? { waits: true as const }
                        : { press: Pick('character', choice) })
                }))
            }
        }
    }
    const data = {
        ...input,
        pawn: entering,
        onto: { character, spaceId },
        ...(distantKin ? { distantKin: true as const } : {}),
        ...carried
    }
    const play = playIf(reasonMigrateRefused(state, playerId, data), (maker) =>
        maker.createPlayerAction(Migrate, data)
    )
    return {
        ...Empty,
        picks,
        picked,
        ...shown,
        ...sendAt((nameOf) => `Migrate to ${nameOf(spaceId)}`),
        ...(play ? { play } : {})
    }
}

/** R-3.8.3 */
function merchantAt(
    state: HydratedFeudumGameState,
    playerId: string,
    spaceId: SpaceId
): BoardTarget | undefined {
    const merchant = state
        .getPlayerState(playerId)
        .pawns.find((pawn) => pawn.spaceId === spaceId && pawn.character === 'merchant')
    return merchant && pawnTarget(playerId, merchant.n)
}

/** R-3.8, R-3.8.3, R-1.1 */
function influenceFlow({ state, playerId, input, read }: FlowInput): FlowView {
    const offers = influenceOffers(state, playerId)
    const choice = read('influence') ?? {}
    const named = choice.spaces
    // R-3.8-H1
    const spaces = named ?? (offers.short ? [] : offers.spaces)
    const money = choice.money && spaces.includes(choice.money) ? choice.money : undefined
    const choose =
        (next: InfluenceChoice): TurnPress =>
        (draft) => {
            draft.stack('influence', { ...choice, ...next })
        }
    const data = {
        ...input,
        ...(offers.short || named ? { spaceIds: [...spaces] } : {}),
        ...(money ? { moneyIsInfluence: money } : {})
    }
    const pressed = offers.short
        ? spaces.length === offers.markers
        : read('sent') !== undefined && spaces.length > 0
    const play = playIf(
        pressed ? reasonInfluenceRefused(state, playerId, data) : 'A space is still to press.',
        (maker) => maker.createPlayerAction(Influence, data)
    )
    const donePlay =
        offers.short && !pressed && spaces.length > 0
            ? playIf(reasonInfluenceRefused(state, playerId, data), (maker) =>
                  maker.createPlayerAction(Influence, data)
              )
            : undefined
    const previews = influencePreview(state, playerId, {
        spaceIds: [...spaces],
        ...(money ? { moneyIsInfluence: money } : {})
    }).placements.map(({ spaceId, role }) => ({ spaceId, role }))
    const moneyNote: ChipNote = {
        kind: 'cost',
        label: 'Money is Influence · 1 shilling',
        art: [{ kind: 'shilling', count: 1 }]
    }
    const moneyPicks: FlowPick[] =
        money || choice.moneyOut
            ? []
            : offers.moneyIsInfluence
                  .filter((spaceId) => offers.short || spaces.includes(spaceId))
                  .flatMap((spaceId) => {
                      const merchant = merchantAt(state, playerId, spaceId)
                      return merchant
                          ? [
                                {
                                    target: merchant,
                                    notes: [moneyNote],
                                    press: choose({
                                        money: spaceId,
                                        ...(spaces.includes(spaceId)
                                            ? {}
                                            : { spaces: [...spaces, spaceId] })
                                    }),
                                    decline: choose({ moneyOut: true })
                                }
                            ]
                          : []
                  })
    const spacePicks: FlowPick[] = offers.short
        ? offers.spaces.map((spaceId) => ({
              target: spaceTarget(spaceId),
              press: (draft) => {
                  if (spaces.includes(spaceId)) {
                      const { money: paid, ...rest } = choice
                      draft.stack('influence', {
                          ...rest,
                          ...(paid && paid !== spaceId ? { money: paid } : {}),
                          spaces: spaces.filter((id) => id !== spaceId)
                      })
                  } else if (spaces.length < offers.markers) {
                      choose({ spaces: [...spaces, spaceId] })(draft)
                  }
              }
          }))
        : spaces.map((spaceId) => ({
              target: spaceTarget(spaceId),
              press: Pick('sent', true),
              // R-3.8-H1
              ...(spaces.length > 1
                  ? { decline: choose({ spaces: spaces.filter((id) => id !== spaceId) }) }
                  : {})
          }))
    return {
        ...Empty,
        picks: [...moneyPicks, ...spacePicks],
        picked: offers.short ? spaces.map(spaceTarget) : [],
        previews,
        ...(offers.short ? { markersLeft: offers.markers - spaces.length } : {}),
        ...(donePlay ? { donePlay } : {}),
        ...(play
            ? {
                  ...(money
                      ? {
                            primaryName: `Influence at the ${regionOf(money)}`,
                            primaryNamed: `Influence · Money is Influence at ${spaceLabel(money)}`
                        }
                      : { primaryName: 'Influence' }),
                  play
              }
            : {})
    }
}

/** R-3.9.1 */
function improveStepNote({ from, to, cost }: ImproveOffer): ChipNote {
    return {
        kind: 'cost',
        label: `${from} to ${to} · 1 ${cost}`,
        art: [
            cost === 'seal' ? { kind: 'seal' } : { kind: 'good', good: cost },
            { kind: 'step' },
            { kind: 'disc', location: to }
        ],
        costTab: true
    }
}

/** R-4.3-H3 */
function owedNotes(owed: readonly Good[]): ChipNote[] {
    return owed.length > 0
        ? [
              {
                  kind: 'cost',
                  label: owed.map((good) => `1 ${good}, short`).join(', '),
                  art: owed.map((good) => ({ kind: 'good', good, short: true })),
                  costTab: true,
                  apart: true
              }
          ]
        : []
}

/** R-3.9.1 */
function improveCost({ cost }: ImproveOffer): readonly CostPiece[] {
    return cost === 'seal' ? [{ kind: 'seal', count: 1 }] : [{ kind: 'good', good: cost, count: 1 }]
}

/** R-3.9.3 */
const TendCost = { kind: 'good', good: 'wood', count: 1 } as const satisfies CostPiece

/** R-4.3-H1 */
const EarlierTileNote: ChipNote = {
    kind: 'gain',
    label: 'no vp',
    art: [{ kind: 'badge', count: 0 }],
    costTab: true
}

/** R-3.9.1, R-3.9.3 The spaces to improve and the spaces to tend never overlap. */
export function improveCardMode(
    context: TurnContext,
    open: readonly CardAction[],
    spaceId: SpaceId | undefined,
    input: CardPlayInput
): CardAction | undefined {
    if (!open.includes(ActionType.Improve) || !open.includes(ActionType.TendLandscape)) {
        return open.length === 1 ? open[0] : undefined
    }
    return spaceId && tendable(context, input).spaceIds.includes(spaceId)
        ? ActionType.TendLandscape
        : ActionType.Improve
}

/** R-3.16, R-3.16.3 */
export function guildCardMode(open: readonly CardAction[]): CardAction | undefined {
    return open.find((action) => action === ActionType.GuildAction) ?? open[0]
}

/** R-3.9.3 */
function tendPicks(flow: FlowInput, owedAt?: SpaceId): FlowPick[] {
    return tendable(flow, flow.input).spaceIds.map((id) => {
        const short = id === owedAt
        return {
            target: spaceTarget(id),
            notes: [
                {
                    kind: 'cost',
                    label: `Tend Landscape · 1 wood${short ? ', short' : ''}`,
                    art: [{ kind: 'good', good: 'wood', ...(short ? { short } : {}) }],
                    costTab: true
                }
            ],
            press: Pick('space', id)
        }
    })
}

/** R-3.9.1, R-3.9-H1, R-4.3-H1, R-4.3-H3 */
function improveFlow(flow: FlowInput): FlowView {
    const { state, playerId, input, read } = flow
    const offers = improvable(flow, input)
    const spaceId = read('space')
    const offer = offers.find((row) => row.spaceId === spaceId)
    const price = offer && offer.cost !== 'seal' ? { [offer.cost]: 1 } : {}
    const { owed, shown, carried } = cardPayment(flow, price)
    const picks: FlowPick[] = offers.map((row) => ({
        target: spaceTarget(row.spaceId),
        notes: [improveStepNote(row), ...(row === offer ? owedNotes(owed) : [])],
        press: Pick('space', row.spaceId)
    }))
    if (!spaceId || !offer) {
        const tends = improveCardOpen(flow).includes(ActionType.TendLandscape)
            ? tendPicks(flow)
            : []
        return { ...Empty, picks: [...picks, ...tends] }
    }
    const picked = [spaceTarget(spaceId)]
    const anchor = spaceTarget(spaceId)
    if (owed.length > 0) {
        return { ...Empty, picks, picked, ...shown }
    }
    const guild = read('guild')
    if (offer.to === 'feudum' && !guild) {
        return {
            ...Empty,
            picks,
            picked,
            popup: {
                anchor,
                pictures: true,
                columns: 3,
                cost: improveCost(offer),
                choices: offer.feudumGuilds.map((id) => ({
                    label: `${GuildById[id].name} feudum`,
                    art: { kind: 'disc', location: 'feudum', guild: id },
                    picked: false,
                    press: Pick('guild', id)
                }))
            }
        }
    }
    const discs = guild ? discChoices(state, 'feudum', guild) : offer.discs
    const disc = read('disc')
    if (discs.length > 1 && !disc) {
        return {
            ...Empty,
            picks,
            picked,
            ...shown,
            popup: discPopup(anchor, offer.to, discs, improveCost(offer), guild)
        }
    }
    const candidates = offer.tile.kind === 'prohibited' ? offer.tile.candidates : []
    const fallback = read('fallback')
    const data = {
        ...input,
        ...carried,
        spaceId,
        ...(guild ? { feudumGuild: guild } : {}),
        ...(disc ? { discId: disc } : {}),
        ...(fallback ? { fallbackRegion: fallback } : {})
    }
    const asksFallback = candidates.length > 0
    const view: FlowView = {
        ...Empty,
        ...shown,
        ...sendAt((nameOf) => `Improve ${nameOf(spaceId)} to ${offer.to}`),
        picks: asksFallback
            ? candidates.map(({ stack }) => ({
                  target: stackTarget(stack),
                  notes: [EarlierTileNote],
                  press: Pick('fallback', stack)
              }))
            : picks,
        picked: fallback ? [stackTarget(fallback)] : picked
    }
    if (asksFallback && !fallback) {
        return view
    }
    const play = playIf(reasonImproveRefused(state, playerId, data), (maker) =>
        maker.createPlayerAction(Improve, data)
    )
    return { ...view, ...(play ? { play } : {}) }
}

/** R-3.9.1, R-3.9.3 */
function improveCardOpen(flow: FlowInput): readonly CardAction[] {
    return cardModes(flow, 'improve', flow.input)
        .filter(({ refusal }) => !refusal)
        .map(({ action }) => action)
}

/** R-3.9-H1, R-3.9-H2 */
function discPopup(
    anchor: BoardTarget,
    to: LocationKind,
    discs: readonly { readonly discId: DiscId; readonly other?: LocationKind }[],
    cost: readonly CostPiece[],
    guild: GuildId | undefined
): FlowPopup {
    const name = guild ? `${GuildById[guild].name} feudum` : titled(to)
    return {
        anchor,
        pictures: true,
        columns: 2,
        cost,
        choices: discs.map(({ discId, other }) => ({
            label: `${name} disc, back: ${other ?? 'plain'}`,
            art: {
                kind: 'disc',
                location: to,
                ...(guild ? { guild } : {}),
                ...(other ? { back: other } : {})
            },
            picked: false,
            press: Pick('disc', discId)
        }))
    }
}

/** R-4.3.4 */
function collectArt(resource: Landscape['resource'], count: number): ChipArt {
    switch (resource) {
        case 'food':
        case 'sulfur': {
            return { kind: 'good', good: resource, count }
        }
        case 'shillings': {
            return { kind: 'shilling', count }
        }
        case 'targets': {
            return { kind: 'marker', count }
        }
    }
}

export const ResourceWords: Readonly<Record<Landscape['resource'], string>> = {
    food: 'food',
    sulfur: 'sulfur',
    shillings: 'shillings',
    targets: 'archery targets'
}

/** R-3.9.3, R-4.3.4, R-4.10.2 */
function tendFlow(flow: FlowInput): FlowView {
    const { state, playerId, input, read } = flow
    const offers = tendable(flow, input)
    const spaceId = read('space')
    if (!spaceId || !offers.spaceIds.includes(spaceId)) {
        return { ...Empty, picks: tendPicks(flow) }
    }
    const { owed, shown, carried } = cardPayment(flow, { wood: TendCost.count })
    const picks = tendPicks(flow, owed.length > 0 ? spaceId : undefined)
    const anchor = spaceTarget(spaceId)
    if (owed.length > 0) {
        return { ...Empty, picks, picked: [anchor], ...shown }
    }
    // R-4.3-H3
    const spent = read('cover') ?? []
    const tiles = offers.tiles.filter((row) => !spent.includes(row.tileId))
    const tileId = read('tile')
    const tile = tiles.find((row) => row.tileId === tileId)
    if (!tileId || !tile) {
        return {
            ...Empty,
            picks,
            picked: [anchor],
            ...shown,
            popup: {
                anchor,
                pictures: true,
                columns: 2,
                cost: [TendCost],
                choices: tiles.map((row) => ({
                    label: `${titled(row.landscape)}, ${tileName(row.tileId)} tile`,
                    art: tileArt(state, row.tileId),
                    picked: false,
                    press: Pick('tile', row.tileId)
                }))
            }
        }
    }
    const preview = tendLandscapePreview(state, tileId, spaceId)
    const landscape: LandscapePlan = {
        spaceId,
        tileId,
        landscape: tile.landscape,
        resource: tile.resource,
        filled: preview.filled
    }
    const collect = read('collect')
    if (collect === undefined) {
        const { kept, paid } = preview.collected
        const words = ResourceWords[tile.resource]
        return {
            ...Empty,
            picks: [
                {
                    target: anchor,
                    notes: [
                        {
                            kind: 'gain',
                            label: `Collect ${kept + paid} ${words} · ${paid} to the ruler`,
                            art: [collectArt(tile.resource, kept)]
                        }
                    ],
                    press: Pick('collect', true),
                    decline: Pick('collect', false)
                }
            ],
            ...shown,
            landscape
        }
    }
    const barrel = read('barrel')
    if (collect && preview.sulfurToBarrel > 0 && barrel === undefined) {
        return {
            ...Empty,
            picks: [{ target: anchor, press: Pick('collect', collect) }],
            picked: [anchor],
            ...shown,
            landscape,
            popup: {
                anchor,
                choices: Array.from({ length: preview.sulfurToBarrel + 1 }, (_, count) => ({
                    label: count === 0 ? 'Keep it all' : `${count} into the barrel`,
                    picked: false,
                    press: Pick('barrel', count)
                }))
            }
        }
    }
    const data = {
        ...input,
        ...carried,
        tileId,
        spaceId,
        collect,
        ...(collect && barrel ? { sulfurToBarrel: barrel } : {})
    }
    const play = playIf(reasonTendLandscapeRefused(state, playerId, data), (maker) =>
        maker.createPlayerAction(TendLandscape, data)
    )
    return {
        ...Empty,
        picked: [anchor],
        ...shown,
        landscape,
        primaryName: `Tend at the ${regionOf(spaceId)}`,
        primaryNamed: `Tend Landscape at ${spaceLabel(spaceId)}`,
        ...(play ? { play } : {})
    }
}

/** R-3.10 */
function exploreFlow({ state, playerId, input }: FlowInput): FlowView {
    const offer = exploreOffer(state, playerId, input)
    const data = { ...input, revealsInfo: true as const }
    const play = playIf(reasonExploreRefused(state, playerId, input), (maker) =>
        maker.createPlayerAction(Explore, data)
    )
    return {
        ...Empty,
        ...(offer
            ? {
                  primaryName: `Draw ${offer.drawCount}`,
                  primaryNamed: `Explore: draw ${offer.drawCount} of ${writDeckCount(state)} writs`
              }
            : { primaryName: 'Explore' }),
        ...(play ? { play } : {})
    }
}

/** R-3.11 */
const HaulGoods: readonly ChipArt[] = [
    { kind: 'good', good: 'food' },
    { kind: 'good', good: 'wood' },
    { kind: 'good', good: 'iron' }
]

/** R-3.11, R-3.11.3 A Farmer's inspect applies by itself: it leaves every choice open. */
function harvestFlow({ state, playerId, input, read }: FlowInput): FlowView {
    const offers = harvestOffers(state, playerId)
    const spaceId = read('space')
    const picks: FlowPick[] = offers.farms.map((farm) => ({
        target: spaceTarget(farm.spaceId),
        notes: [
            {
                kind: 'gain',
                label: `Harvest ${farm.total}`,
                art: [...HaulGoods, { kind: 'total', count: farm.total }],
                haul: 'farm'
            }
        ],
        press: Pick('space', farm.spaceId)
    }))
    const farmer = offers.inspect ? farmerOf(state, playerId) : undefined
    const inspector: FlowPick[] = farmer
        ? [
              {
                  target: farmer,
                  notes: [
                      {
                          kind: 'gain',
                          label: 'Inspect the Harvest',
                          art: HaulGoods,
                          haul: 'farmer'
                      }
                  ],
                  press: () => undefined
              }
          ]
        : []
    const glowing = farmer ? [farmer] : []
    const farm = offers.farms.find((row) => row.spaceId === spaceId)
    if (!spaceId || !farm) {
        return { ...Empty, picks: [...picks, ...inspector], picked: glowing }
    }
    const anchor = spaceTarget(spaceId)
    const [bead] = state.getPlayerState(playerId).beads
    const harvest: HarvestMode | undefined = farmer ? 'inspect' : read('harvest')
    if (!harvest) {
        return {
            ...Empty,
            picks,
            picked: [anchor],
            popup: {
                anchor,
                rows: true,
                choices: [
                    {
                        label: `Harvest ${farm.total} onto the farm`,
                        art: { kind: 'harvest', farm: farm.total },
                        picked: false,
                        press: Pick('harvest', 'plain')
                    },
                    ...(farm.favours > 0
                        ? [
                              {
                                  label: `Favours: ${farm.partial} onto the farm, ${farm.favours} to you${offers.beads > 0 ? ', beads turn to seals' : ''}`,
                                  art: {
                                      kind: 'harvest' as const,
                                      farm: farm.partial,
                                      seat: farm.favours,
                                      ...(bead === undefined ? {} : { bead: beadValue(bead) })
                                  },
                                  picked: false,
                                  press: Pick('harvest', 'favours')
                              }
                          ]
                        : [])
                ]
            }
        }
    }
    const data = { ...input, revealsInfo: true as const, spaceId, mode: harvest }
    const play = playIf(reasonHarvestRefused(state, playerId, data), (maker) =>
        maker.createPlayerAction(Harvest, data)
    )
    return {
        ...Empty,
        picks: [...picks, ...inspector],
        picked: [anchor, ...glowing],
        ...sendAt((nameOf) => `Harvest ${farm.total} at ${nameOf(spaceId)}`),
        ...(play ? { play } : {})
    }
}

/** R-3.11.3 */
function farmerOf(state: HydratedFeudumGameState, playerId: string): BoardTarget | undefined {
    const pawn = state
        .getPlayerState(playerId)
        .pawns.find(({ character, spaceId }) => character === 'farmer' && spaceId !== undefined)
    return pawn ? pawnTarget(playerId, pawn.n) : undefined
}

/** R-3.12, R-3.12-H1 */
function taxFlow({ state, playerId, input, read }: FlowInput, name: string): FlowView {
    if (!reinforcementsOffered(state, playerId)) {
        const play = playIf(reasonTaxRefused(state, playerId, input), (maker) =>
            maker.createPlayerAction(Tax, { ...input })
        )
        return { ...Empty, primaryName: name, ...(play ? { play } : {}) }
    }
    const knight = state
        .getPlayerState(playerId)
        .pawns.find(({ character, spaceId }) => character === 'knight' && spaceId !== undefined)
    const collect = read('collect')
    const data = collect === undefined ? undefined : { ...input, collect }
    const play =
        data &&
        playIf(reasonTaxRefused(state, playerId, data), (maker) =>
            maker.createPlayerAction(Tax, data)
        )
    return {
        ...Empty,
        picks: knight
            ? [
                  {
                      target: pawnTarget(playerId, knight.n),
                      notes: [
                          {
                              kind: 'gain',
                              label: 'Reinforcements · +1 marker',
                              art: [{ kind: 'marker', count: 1 }]
                          }
                      ],
                      press: Pick('collect', true),
                      decline: Pick('collect', false)
                  }
              ]
            : [],
        primaryName: collect ? `${name} · Reinforcements +1 marker` : name,
        ...(play ? { play } : {})
    }
}

/** R-3.14.1, R-3.3 */
function defendFlow({ state, playerId, input }: FlowInput, name: string): FlowView {
    const play = playIf(reasonPlayDefendRefused(state, playerId, input), (maker) =>
        maker.createPlayerAction(PlayDefend, { ...input })
    )
    return { ...Empty, primaryName: name, ...(play ? { play } : {}) }
}

function starveTarget({ spaceId, targetPlayerId, role }: StarveOffer): BoardTarget {
    return markerTarget(spaceId, targetPlayerId, role)
}

const ConquerLine = 'Choose a place.'

/** R-3.13, R-3.13.2, R-4.8, R-X.2 */
function conquerFlow({ state, playerId, input, read, nameOf }: FlowInput): FlowView {
    const conquers = conquerOffers(state, playerId, input)
    const starves = starveOffers(state, playerId, input)
    const target = read('target')
    const sent = read('sent') !== undefined
    const send = Pick('sent', true)
    const picks: FlowPick[] = [
        ...conquerTabs(state, conquers, nameOf).map(({ target: lit, note }): FlowPick => ({
            target: lit,
            ...(lit === target ? {} : { notes: [note] }),
            press: Pick('target', lit)
        })),
        ...starves.map((offer): FlowPick => {
            const lit = starveTarget(offer)
            return {
                target: lit,
                ...(lit === target ? {} : { notes: [StarveTab] }),
                press: Pick('target', lit),
                dashed: true
            }
        })
    ]
    const conquer = conquers.find((row) => combatTarget(row) === target)
    if (target && conquer) {
        const { spaceId, defenderId, strength } = conquer
        const data = { ...input, spaceId, target: conquer.target }
        const play = sent
            ? playIf(reasonConquerRefused(state, playerId, data), (maker) =>
                  maker.createPlayerAction(Conquer, data)
              )
            : undefined
        const combat = { defenderId, spaceId, target: conquer.target, defendFlipped: false }
        return {
            ...Empty,
            picks,
            picked: [target],
            fight: {
                tally: fightTallyOf(state, playerId, combat, NoExtras, nameOf),
                broken: !strength.attackerWins && !attackerMayAdd(state, playerId),
                press: send
            },
            ...(play ? { play } : {})
        }
    }
    const starve = starves.find((row) => starveTarget(row) === target)
    if (target && starve) {
        const { spaceId, targetPlayerId, role } = starve
        const data = { ...input, spaceId, targetPlayerId, role }
        const play = sent
            ? playIf(reasonStarveThePeopleRefused(state, playerId, data), (maker) =>
                  maker.createPlayerAction(StarveThePeople, data)
              )
            : undefined
        return {
            ...Empty,
            picks,
            picked: [target],
            starveSend: { target, press: send },
            ...(play ? { play } : {})
        }
    }
    return { ...Empty, picks, spoken: ConquerLine }
}

const handedOff = (action: ActionType) => (): FlowView => ({ ...Empty, handedOff: action })

const Flows: Readonly<Record<CardAction, (flow: FlowInput, modeLabel: string) => FlowView>> = {
    [ActionType.Migrate]: migrateFlow,
    [ActionType.Move]: handedOff(ActionType.Move),
    [ActionType.Influence]: influenceFlow,
    [ActionType.Improve]: improveFlow,
    [ActionType.TendLandscape]: tendFlow,
    [ActionType.Explore]: exploreFlow,
    [ActionType.Harvest]: harvestFlow,
    [ActionType.Tax]: taxFlow,
    [ActionType.Conquer]: conquerFlow,
    [ActionType.PlayDefend]: defendFlow,
    [ActionType.GuildAction]: handedOff(ActionType.GuildAction),
    [ActionType.Feast]: handedOff(ActionType.Feast)
}

export function flowOf(action: CardAction, flow: FlowInput, modeLabel: string): FlowView {
    return Flows[action](flow, modeLabel)
}
