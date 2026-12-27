import { assertExists, type GameAction } from '@tabletop/common'
import type { GameSession } from '@tabletop/frontend-components'
import {
    type ActionCardKind,
    ActionType,
    type CardPlayInput,
    type Character,
    type CombatStrength,
    Conquer,
    type ConquerOffer,
    conquerOffers,
    discChoices,
    type DiscId,
    Explore,
    exploreOffer,
    type FeudumProjectedState,
    Goods,
    goodsShort,
    GuildById,
    type GuildId,
    Harvest,
    type HarvestMode,
    harvestOffers,
    type HydratedFeudumGameState,
    Improve,
    type ImproveOffer,
    improveOffers,
    Influence,
    influenceOffers,
    type LocationKind,
    Migrate,
    MigrateFood,
    migrateOffers,
    nextMarkerRole,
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
    reinforcementsOffered,
    type SpaceId,
    StartingSpaceIds,
    type StarveOffer,
    starveOffers,
    StarveThePeople,
    Tax,
    TendLandscape,
    tendLandscapeOffers,
    tendLandscapePreview,
    type TileId,
    titled,
    type VesselType,
    writDeckCount
} from '@tabletop/feudum'
import {
    feudumTarget,
    markerTarget,
    monsterTarget,
    pawnTarget,
    spaceTarget,
    stackTarget,
    type BoardTarget,
    type ChipNote,
    type PickTarget
} from './boardOffer.js'
import type { CardAction, PrintedCost, TurnContext } from './cardModes.js'
import type { SendPreview } from './confirmingSend.js'
import { dieLabel, rankedDie, type DieArt } from './guildDie.js'
import { coverAfterPress, coverNeeds, coverSpends } from './tileCover.js'
import { tileArt, tileName, type TileArt } from './tileName.js'

export type TurnDraftValues = {
    card: ActionCardKind
    /** R-3.3 Declared with the first card, kept by every later press. */
    secondCard: true
    /** R-3.15 */
    replay: ActionCardKind
    mode: CardAction
    pawn: PawnNumber
    tile: TileId
    /** R-1.1 Markers short: the spaces picked, stacked. */
    spaces: readonly SpaceId[]
    space: SpaceId
    target: BoardTarget
    /** R-3.8.3 */
    money: SpaceId
    character: Character
    guild: GuildId
    disc: DiscId
    /** R-4.3-H1 The earlier stack an improvement takes from. */
    fallback: RegionId
    harvest: HarvestMode
    collect: boolean
    barrel: number
    /** R-4.4-H1 */
    cover: readonly TileId[]
}

export const TurnStageOrder = [
    'card',
    'secondCard',
    'replay',
    'mode',
    'pawn',
    'tile',
    'spaces',
    'space',
    'target',
    'money',
    'character',
    'guild',
    'disc',
    'fallback',
    'harvest',
    'collect',
    'barrel',
    'cover'
] as const satisfies readonly (keyof TurnDraftValues)[]
type MissingStages = Exclude<keyof TurnDraftValues, (typeof TurnStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export type TurnStage = (typeof TurnStageOrder)[number]

export interface TurnPresser {
    pick<K extends TurnStage>(stage: K, value: TurnDraftValues[K]): void
    stack<K extends 'spaces' | 'cover'>(stage: K, value: TurnDraftValues[K]): void
}
export type TurnPress = (draft: TurnPresser) => void

export interface DiscArt {
    readonly kind: 'disc'
    readonly location: LocationKind
    readonly back?: LocationKind
}

export type PieceArt =
    | { readonly kind: 'writ-back' }
    | { readonly kind: 'seal' }
    | { readonly kind: 'vessel'; readonly vessel: VesselType }

export type ChoiceArt = TileArt | DieArt | DiscArt | PieceArt

export interface PanelChoice {
    readonly label: string
    readonly art?: ChoiceArt
    readonly shown?: string
    readonly note?: ChipNote
    /** R-3.4 A special's printed cost, drawn after its name. */
    readonly cost?: PrintedCost
    readonly picked: boolean
    readonly refusal?: string
    readonly spent?: boolean
    readonly press?: TurnPress
    /** Contract, Coexistence and precedence: what this row's press would light, read only while the row is pointed at. */
    readonly lights?: () => readonly BoardTarget[]
}

export interface FlowPick {
    readonly target: BoardTarget
    readonly notes?: readonly ChipNote[]
    readonly press: TurnPress
}

export interface FlowPopup {
    readonly anchor: BoardTarget
    readonly heading?: string
    readonly choices: readonly PanelChoice[]
}

type ActionMaker = Pick<
    GameSession<FeudumProjectedState, HydratedFeudumGameState>,
    'createPlayerAction'
>

export interface FlowPlay extends SendPreview {
    readonly build: (maker: ActionMaker) => GameAction
}

export interface TallyLine {
    readonly source: string
    readonly attack?: number
    readonly defence?: number
}

export interface FlowView {
    readonly picks: readonly FlowPick[]
    readonly picked: readonly BoardTarget[]
    /** R-X.1 */
    readonly marks: readonly PickTarget[]
    readonly rows: readonly PanelChoice[]
    readonly popup?: FlowPopup
    readonly line?: string
    readonly tally?: readonly TallyLine[]
    readonly tallyNote?: string
    /** R-X.2 */
    readonly primaryName?: string
    readonly primaryNamed?: string
    readonly confirms?: boolean
    readonly play?: FlowPlay
    readonly handedOff?: ActionType
}

/** Contract, Coexistence and precedence: a press outside an open popup does nothing. */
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

const Empty: FlowView = { picks: [], picked: [], marks: [], rows: [] }

/** Everything the flow draws on the map: its picks, then the send's own spaces. */
export function flowTargets(view: Pick<FlowView, 'picks' | 'marks'>): readonly PickTarget[] {
    return [
        ...view.picks.map(({ target, notes }) => ({ target, ...(notes ? { notes } : {}) })),
        ...view.marks
    ]
}

const Pick =
    <K extends TurnStage>(stage: K, value: TurnDraftValues[K]): TurnPress =>
    (draft) => {
        draft.pick(stage, value)
    }

export function spaceLabel(spaceId: SpaceId): string {
    return `${titled(regionOf(spaceId))} ${spaceId.split('.')[2]}`
}

const VesselNames: Readonly<Record<VesselType, string>> = {
    ship: 'a ship',
    submersible: 'a submersible',
    'flying-machine': 'a flying machine'
}

/** R-1.1 A seat's pawns are alike: one is told by place, character and vessel, never number. */
export function pawnPlace({
    character,
    spaceId,
    vessel
}: {
    readonly character: Character
    readonly spaceId: SpaceId
    readonly vessel?: VesselType
}): string {
    const place = `${GuildById[character].name} at ${spaceLabel(spaceId)}`
    return vessel ? `${place}, on ${VesselNames[vessel]}` : place
}

function placeOfPawn(state: HydratedFeudumGameState, playerId: string, n: PawnNumber): string {
    const pawn = state.getPlayerState(playerId).pawns.find((entry) => entry.n === n)
    assertExists(pawn?.spaceId, `R-3.6 Pawn ${n} stands on the board`)
    assertExists(pawn.character, `R-3.6 Pawn ${n} on the board has a character`)
    return pawnPlace({ ...pawn, character: pawn.character, spaceId: pawn.spaceId })
}

function playIf(
    reason: string | undefined,
    build: FlowPlay['build'],
    preview: SendPreview = {}
): FlowPlay | undefined {
    return reason === undefined ? { ...preview, build } : undefined
}

/** R-3.6.1 The food a pawn from supply costs. */
function priceNote(): ChipNote {
    const goods = Goods.flatMap((good) => {
        const count = MigrateFood[good]
        return count === undefined ? [] : [{ good, count }]
    })
    return {
        kind: 'cost',
        label: goods.map(({ good, count }) => `${count} ${good}`).join(', '),
        art: goods.map(({ good, count }) => ({ kind: 'good', good, count }))
    }
}

const MigrateLine = 'Pick a space.'
const HarvestLine = 'Pick a farm.'
const ConquerLine = 'Pick a place.'

/** R-3.6.1 With none in supply, any pawn asked for draws "no pawn in supply". */
function reasonNoneEnter(
    { state, playerId, input }: FlowInput,
    pawnsOff: readonly PawnNumber[]
): string | undefined {
    const [first = state.getPlayerState(playerId).pawns[0].n] = pawnsOff
    return reasonMigrateRefused(state, playerId, {
        ...input,
        pawn: first,
        onto: { character: 'farmer', spaceId: StartingSpaceIds[0] }
    })
}

/** R-3.6 */
function migrateFlow(flow: FlowInput): FlowView {
    const { state, playerId, input, read } = flow
    const offers = migrateOffers(state, playerId)
    const pawn = read('pawn')
    const spaceId = read('space')
    // R-1.1 Pawns in supply are alike; R-3.6.2 a space open only by Distant Kin declares it.
    const [entering] = offers.pawnsOff
    const picks: FlowPick[] = [
        ...offers.spaces.map((id) => ({
            target: spaceTarget(id),
            notes: [priceNote()],
            press: Pick('space', id)
        })),
        ...offers.distantKinSpaces.map((id) => ({
            target: spaceTarget(id),
            notes: [{ kind: 'role', label: 'Distant Kin' } as const],
            press: Pick('space', id)
        })),
        ...offers.pawnsOn.map((n) => ({
            target: pawnTarget(playerId, n),
            notes: [{ kind: 'role', label: 'off' } as const],
            press: Pick('pawn', n)
        }))
    ]
    if (spaceId === undefined || entering === undefined) {
        const data = pawn === undefined ? undefined : { ...input, pawn, onto: 'off' as const }
        const canEnter = offers.spaces.length + offers.distantKinSpaces.length > 0
        const line = canEnter ? MigrateLine : reasonNoneEnter(flow, offers.pawnsOff)
        return {
            ...Empty,
            picks,
            picked: pawn === undefined ? [] : [pawnTarget(playerId, pawn)],
            ...(line ? { line } : {}),
            ...(data
                ? {
                      primaryName: `Migrate the ${placeOfPawn(state, playerId, data.pawn)} off`,
                      play: playIf(reasonMigrateRefused(state, playerId, data), (maker) =>
                          maker.createPlayerAction(Migrate, data)
                      )
                  }
                : {})
        }
    }
    const distantKin = offers.distantKinSpaces.includes(spaceId)
    const picked = [spaceTarget(spaceId)]
    const character = read('character')
    if (!character) {
        return {
            ...Empty,
            picks,
            picked,
            popup: {
                anchor: spaceTarget(spaceId),
                choices: offers.characters.map(({ character: choice, rank }) => ({
                    ...rankedDie(choice, rank),
                    picked: false,
                    press: Pick('character', choice)
                }))
            }
        }
    }
    const needs = coverNeeds(goodsShort(state, playerId, MigrateFood))
    const cover = read('cover') ?? []
    const data = {
        ...input,
        pawn: entering,
        onto: { character, spaceId },
        ...(distantKin ? { distantKin: true as const } : {}),
        ...(needs.length > 0 ? { wildTiles: coverSpends(cover, needs) } : {})
    }
    const reason = reasonMigrateRefused(state, playerId, data)
    const play = playIf(cover.length === needs.length ? reason : 'A tile is still owed.', (maker) =>
        maker.createPlayerAction(Migrate, data)
    )
    if (needs.length === 0) {
        return {
            ...Empty,
            picks,
            picked,
            primaryName: `Migrate to ${spaceLabel(spaceId)}`,
            ...(play ? { play } : {})
        }
    }
    return {
        ...Empty,
        rows: state.getPlayerState(playerId).regionTiles.map((tileId) => {
            const next = coverAfterPress(cover, tileId, needs)
            return {
                label: `${tileName(tileId)} tile: ${needs.join(', ')}`,
                art: tileArt(state, tileId),
                shown: `for ${needs.join(', ')}`,
                picked: cover.includes(tileId),
                ...(next
                    ? {
                          press: (draft: TurnPresser) => {
                              draft.stack('cover', next)
                          }
                      }
                    : { spent: true })
            }
        }),
        picks,
        picked,
        primaryName: 'Cover with a tile',
        confirms: true,
        ...(play ? { play } : {})
    }
}

/** R-3.8, R-3.8.3, R-1.1 */
function influenceFlow({ state, playerId, input, read }: FlowInput): FlowView {
    const offers = influenceOffers(state, playerId)
    const money = read('money')
    const spaces = read('spaces') ?? []
    const moneyNote: ChipNote = { kind: 'cost', label: 'Money is Influence · 1s' }
    /** R-3.8.3, R-4.1.2 Money is Influence always puts the seat on top. */
    const roleNote = (spaceId: SpaceId): ChipNote => {
        const role = spaceId === money ? 'ruler' : nextMarkerRole(state.spaces[spaceId], playerId)
        assertExists(role, `R-3.8.1 ${spaceId} takes the seat's marker`)
        return { kind: 'role', label: role }
    }
    const data = {
        ...input,
        ...(offers.short ? { spaceIds: [...spaces] } : {}),
        ...(money ? { moneyIsInfluence: money } : {})
    }
    const ready = !offers.short || spaces.length === offers.markers
    const play = playIf(
        ready ? reasonInfluenceRefused(state, playerId, data) : 'Pick every marker.',
        (maker) => maker.createPlayerAction(Influence, data)
    )
    const primary = {
        primaryName: money ? `Influence at ${spaceLabel(money)}` : 'Influence',
        ...(money
            ? { primaryNamed: `Influence · Money is Influence at ${spaceLabel(money)}` }
            : {}),
        confirms: true,
        ...(play ? { play } : {})
    }
    if (offers.short) {
        return {
            ...Empty,
            ...primary,
            line: `Place ${spaces.length} of ${offers.markers}`,
            picks: offers.spaces.map((spaceId) => ({
                target: spaceTarget(spaceId),
                notes: [roleNote(spaceId)],
                press: (draft) => {
                    if (spaces.includes(spaceId)) {
                        draft.stack(
                            'spaces',
                            spaces.filter((id) => id !== spaceId)
                        )
                    } else if (spaces.length < offers.markers) {
                        draft.stack('spaces', [...spaces, spaceId])
                    }
                }
            })),
            picked: spaces.map(spaceTarget),
            rows: spaces
                .filter((spaceId) => offers.moneyIsInfluence.includes(spaceId))
                .map((spaceId) => ({
                    label: `Money is Influence at ${spaceLabel(spaceId)}`,
                    shown: spaceLabel(spaceId),
                    note: moneyNote,
                    picked: money === spaceId,
                    press: Pick('money', spaceId)
                }))
        }
    }
    return {
        ...Empty,
        ...primary,
        marks: offers.spaces
            .filter((spaceId) => !offers.moneyIsInfluence.includes(spaceId))
            .map((spaceId) => ({
                target: spaceTarget(spaceId),
                notes: [roleNote(spaceId)],
                fixed: true
            })),
        picks: offers.moneyIsInfluence.map((spaceId) => ({
            target: spaceTarget(spaceId),
            notes: [moneyNote],
            press: Pick('money', spaceId)
        })),
        picked: money ? [spaceTarget(money)] : []
    }
}

/** R-3.9.1 */
function improveStepNote({ from, to, cost }: ImproveOffer): ChipNote {
    return {
        kind: 'cost',
        label: `${from} to ${to} · 1 ${cost}`,
        art: [
            { kind: 'disc', location: from },
            { kind: 'step' },
            { kind: 'disc', location: to },
            cost === 'seal' ? { kind: 'seal', count: 1 } : { kind: 'good', good: cost, count: 1 }
        ]
    }
}

const ImproveLine = 'Pick a place.'

/** R-4.3-H1 What the chip says of the tile: said before the press, since a press may send. */
function improveTileNote({ tile }: ImproveOffer): ChipNote {
    if (tile.kind === 'legal') {
        return { kind: 'gain', label: `tile · +${tile.vp} vp` }
    }
    return {
        kind: 'gain',
        label:
            tile.kind === 'prohibited' && tile.candidates.length > 0
                ? 'earlier tile · no vp'
                : 'no tile'
    }
}

/** R-4.3-H1, R-4.3.2 A prohibited tile's step: an earlier stack, whose chips say "no vp". */
function improveTileLine({ tile }: ImproveOffer): string | undefined {
    return tile.kind === 'prohibited' && tile.candidates.length > 0
        ? 'Pick an earlier tile.'
        : undefined
}

/** R-3.9.1, R-3.9-H1, R-4.3-H1 */
function improveFlow({ state, playerId, input, read }: FlowInput): FlowView {
    const offers = improveOffers(state, playerId)
    const spaceId = read('space')
    const offer = offers.find((row) => row.spaceId === spaceId)
    const picks: FlowPick[] = offers.map((row) => ({
        target: spaceTarget(row.spaceId),
        notes: [improveStepNote(row), improveTileNote(row)],
        press: Pick('space', row.spaceId)
    }))
    if (!spaceId || !offer) {
        return { ...Empty, picks, line: ImproveLine }
    }
    const earlier = improveTileLine(offer)
    const tileLine = earlier ? { line: earlier } : {}
    const picked = [spaceTarget(spaceId)]
    const anchor = spaceTarget(spaceId)
    const guild = read('guild')
    if (offer.to === 'feudum' && !guild) {
        return {
            ...Empty,
            ...tileLine,
            picks,
            picked,
            popup: {
                anchor,
                choices: offer.feudumGuilds.map((id) => ({
                    label: dieLabel(id),
                    art: { kind: 'die', guild: id },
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
            ...tileLine,
            picks,
            picked,
            popup: discPopup(anchor, offer.to, discs)
        }
    }
    const candidates = offer.tile.kind === 'prohibited' ? offer.tile.candidates : []
    const fallback = read('fallback')
    const data = {
        ...input,
        spaceId,
        ...(guild ? { feudumGuild: guild } : {}),
        ...(disc ? { discId: disc } : {}),
        ...(fallback ? { fallbackRegion: fallback } : {})
    }
    const asksFallback = candidates.length > 0
    const view: FlowView = {
        ...Empty,
        primaryName: `Improve ${spaceLabel(spaceId)} to ${offer.to}`,
        ...tileLine,
        picks: asksFallback
            ? candidates.map(({ stack }) => ({
                  target: stackTarget(stack),
                  notes: [{ kind: 'gain', label: 'no vp' }],
                  press: Pick('fallback', stack)
              }))
            : picks,
        picked: fallback ? [stackTarget(fallback)] : picked
    }
    if (asksFallback && !fallback) {
        return view
    }
    const play = playIf(
        reasonImproveRefused(state, playerId, data),
        (maker) => maker.createPlayerAction(Improve, data),
        { revealsInfo: offer.revealsInfo }
    )
    return { ...view, ...(play ? { play } : {}) }
}

/** R-3.9-H1, R-3.9-H2 The back leaves the supply with the disc until it is replaced. */
function discPopup(
    anchor: BoardTarget,
    to: LocationKind,
    discs: readonly { readonly discId: DiscId; readonly other?: LocationKind }[]
): FlowPopup {
    const name = titled(to)
    return {
        anchor,
        heading: 'Which disc?',
        choices: discs.map(({ discId, other }) => {
            const back = other ?? 'plain'
            return {
                label: `${name} disc, back: ${back}`,
                shown: `back: ${back}`,
                art: { kind: 'disc', location: to, ...(other ? { back: other } : {}) },
                picked: false,
                press: Pick('disc', discId)
            }
        })
    }
}

/** R-3.9.3, R-4.3.4, R-4.10.2 */
function tendFlow({ state, playerId, input, read }: FlowInput): FlowView {
    const offers = tendLandscapeOffers(state, playerId)
    const tileId = read('tile')
    const rows: PanelChoice[] = offers.tiles.map((row) => ({
        label: `${titled(row.landscape)} tile`,
        picked: tileId === row.tileId,
        press: Pick('tile', row.tileId)
    }))
    if (!tileId) {
        return { ...Empty, rows }
    }
    const spaceId = read('space')
    const picks: FlowPick[] = offers.spaceIds.map((id) => ({
        target: spaceTarget(id),
        press: Pick('space', id)
    }))
    if (!spaceId) {
        return { ...Empty, rows, picks }
    }
    const picked = [spaceTarget(spaceId)]
    const anchor = spaceTarget(spaceId)
    const preview = tendLandscapePreview(state, tileId, spaceId)
    const collect = read('collect')
    if (collect === undefined) {
        const { kept, paid } = preview.collected
        const { resource } = offers.tiles.find((row) => row.tileId === tileId) ?? {}
        return {
            ...Empty,
            rows,
            picks,
            picked,
            popup: {
                anchor,
                choices: [
                    {
                        label: `Collect ${kept + paid} ${resource} · ${paid} to the ruler`,
                        picked: false,
                        press: Pick('collect', true)
                    },
                    {
                        label: 'Leave it',
                        shown: 'Leave',
                        picked: false,
                        press: Pick('collect', false)
                    }
                ]
            }
        }
    }
    const barrel = read('barrel')
    if (collect && preview.sulfurToBarrel > 0 && barrel === undefined) {
        return {
            ...Empty,
            rows,
            picks,
            picked,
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
        rows,
        picks,
        picked,
        primaryName: `Tend at ${spaceLabel(spaceId)}`,
        primaryNamed: `Tend Landscape at ${spaceLabel(spaceId)}`,
        ...(play ? { play } : {})
    }
}

/** R-3.10 */
function exploreFlow({ state, playerId, input }: FlowInput): FlowView {
    const offer = exploreOffer(state, playerId, input)
    const data = { ...input, revealsInfo: true as const }
    const play = playIf(
        reasonExploreRefused(state, playerId, input),
        (maker) => maker.createPlayerAction(Explore, data),
        { revealsInfo: true }
    )
    return {
        ...Empty,
        // Contract, Supply: the deck's count stands on the Supply card; the full words name the press.
        ...(offer
            ? {
                  primaryName: `Draw ${offer.drawCount}`,
                  primaryNamed: `Explore: draw ${offer.drawCount} of ${writDeckCount(state)} writs`
              }
            : { primaryName: 'Explore' }),
        confirms: true,
        ...(play ? { play } : {})
    }
}

const HarvestModeNames: Readonly<Record<HarvestMode, string>> = {
    plain: 'Harvest',
    favours: 'Favours',
    inspect: 'Inspect the harvest'
}

/** R-3.11 */
function harvestFlow({ state, playerId, input, read }: FlowInput): FlowView {
    const offers = harvestOffers(state, playerId)
    const spaceId = read('space')
    const picks: FlowPick[] = offers.farms.map((farm) => ({
        target: spaceTarget(farm.spaceId),
        notes: [{ kind: 'gain', label: `${farm.total} goods` }],
        press: Pick('space', farm.spaceId)
    }))
    const farm = offers.farms.find((row) => row.spaceId === spaceId)
    if (!spaceId || !farm) {
        return { ...Empty, picks, line: HarvestLine }
    }
    const picked = [spaceTarget(spaceId)]
    const harvest = read('harvest')
    if (!harvest) {
        return {
            ...Empty,
            picks,
            picked,
            popup: {
                anchor: spaceTarget(spaceId),
                choices: [
                    {
                        label: `Harvest ${farm.total}`,
                        picked: false,
                        press: Pick('harvest', 'plain')
                    },
                    {
                        label: `Favours: ${farm.partial} here, ${farm.favours} to you`,
                        shown: `${farm.partial} here · ${farm.favours} to you`,
                        ...(offers.beads > 0
                            ? {
                                  note: {
                                      kind: 'cost',
                                      label: `${offers.beads} beads turn to seals`
                                  }
                              }
                            : {}),
                        picked: false,
                        press: Pick('harvest', 'favours')
                    },
                    ...(offers.inspect
                        ? [
                              {
                                  label: 'Inspect the harvest',
                                  shown: 'Inspect',
                                  picked: false,
                                  press: Pick('harvest', 'inspect')
                              }
                          ]
                        : [])
                ]
            }
        }
    }
    const data = { ...input, revealsInfo: true as const, spaceId, mode: harvest }
    const play = playIf(
        reasonHarvestRefused(state, playerId, data),
        (maker) => maker.createPlayerAction(Harvest, data),
        { revealsInfo: true }
    )
    const name = harvest === 'plain' ? `Harvest ${farm.total}` : HarvestModeNames[harvest]
    return {
        ...Empty,
        picks,
        picked,
        primaryName: `${name} at ${spaceLabel(spaceId)}`,
        ...(play ? { play } : {})
    }
}

/** R-3.12, R-3.12-H1 With Reinforcements to collect, two rows ask whether to. */
function taxFlow({ state, playerId, input, read }: FlowInput, name: string): FlowView {
    if (!reinforcementsOffered(state, playerId)) {
        const play = playIf(reasonTaxRefused(state, playerId, input), (maker) =>
            maker.createPlayerAction(Tax, { ...input })
        )
        return { ...Empty, primaryName: name, confirms: true, ...(play ? { play } : {}) }
    }
    const collect = read('collect')
    const rows: PanelChoice[] = [
        {
            label: 'Collect Reinforcements · +1 marker',
            shown: 'Reinforcements +1 marker',
            picked: collect === true,
            press: Pick('collect', true)
        },
        {
            label: 'Decline Reinforcements',
            shown: 'Skip',
            picked: collect === false,
            press: Pick('collect', false)
        }
    ]
    const data = collect === undefined ? undefined : { ...input, collect }
    const play =
        data &&
        playIf(reasonTaxRefused(state, playerId, data), (maker) =>
            maker.createPlayerAction(Tax, data)
        )
    return {
        ...Empty,
        rows,
        primaryName: collect ? `${name} · Reinforcements +1 marker` : name,
        confirms: true,
        ...(play ? { play } : {})
    }
}

/** R-3.14.1 */
function defendFlow({ state, playerId, input }: FlowInput, name: string): FlowView {
    const play = playIf(reasonPlayDefendRefused(state, playerId, input), (maker) =>
        maker.createPlayerAction(PlayDefend, { ...input })
    )
    return { ...Empty, primaryName: name, confirms: true, ...(play ? { play } : {}) }
}

function conquerTarget({ spaceId, target }: ConquerOffer): BoardTarget {
    switch (target.kind) {
        case 'pawn': {
            return pawnTarget(target.playerId, target.n)
        }
        case 'monster': {
            return monsterTarget(target.monsterId)
        }
        case 'feudum': {
            return feudumTarget(spaceId)
        }
    }
}

function conquerName({ state, nameOf }: TurnContext, { target, defenderId }: ConquerOffer): string {
    const name = nameOf(defenderId)
    switch (target.kind) {
        case 'pawn': {
            const pawn = state.getPlayerState(target.playerId).pawns.find(({ n }) => n === target.n)
            return `${name}'s ${pawn?.character ?? 'pawn'}`
        }
        case 'monster': {
            return `${name}'s ${target.monsterId}`
        }
        case 'feudum': {
            return `${name}'s feudum`
        }
    }
}

/** R-4.8.1 The tally by source, as the logic package counts it now. */
export function tallyLines({ attack, defence }: CombatStrength): readonly TallyLine[] {
    return [
        { source: 'pawns', attack: attack.pawns, defence: defence.pawns },
        { source: 'monsters', attack: attack.monsters, defence: defence.monsters },
        { source: 'saltpeter', attack: attack.saltpeter },
        { source: 'weapons', attack: attack.weapons },
        { source: 'serf', attack: attack.serf },
        { source: 'feudum', defence: defence.feudum },
        { source: 'subject', defence: defence.subject },
        { source: 'defend', defence: defence.defend },
        { source: 'total', attack: attack.total, defence: defence.total }
    ]
}

/** R-3.13, R-4.8 */
function conquerFlow(flow: FlowInput): FlowView {
    const { state, playerId, input, read, nameOf } = flow
    const offers = conquerOffers(state, playerId, input)
    const target = read('target')
    const picks: FlowPick[] = offers.map((offer) => ({
        target: conquerTarget(offer),
        notes: [
            {
                kind: 'threat',
                label: `${offer.strength.attack.total} vs ${offer.strength.defence.total}`
            }
        ],
        press: Pick('target', conquerTarget(offer))
    }))
    const offer = offers.find((row) => conquerTarget(row) === target)
    if (!target || !offer) {
        return { ...Empty, picks, line: ConquerLine }
    }
    const data = { ...input, spaceId: offer.spaceId, target: offer.target }
    const name = conquerName(flow, offer)
    const play = playIf(
        reasonConquerRefused(state, playerId, data),
        (maker) => maker.createPlayerAction(Conquer, data),
        { revealsInfo: offer.revealsInfo }
    )
    return {
        ...Empty,
        picks,
        picked: [target],
        tally: tallyLines(offer.strength),
        primaryName: `Conquer ${name}`,
        ...(offer.revealsInfo
            ? { primaryNamed: `Conquer ${name} · ${nameOf(offer.defenderId)} may answer` }
            : {}),
        ...(play ? { play } : {})
    }
}

function starveTarget({ spaceId, targetPlayerId, role }: StarveOffer): BoardTarget {
    return markerTarget(spaceId, targetPlayerId, role)
}

/** R-3.13.2, R-3.14-H1 */
function starveFlow({ state, playerId, input, read, nameOf }: FlowInput): FlowView {
    const offers = starveOffers(state, playerId, input)
    const target = read('target')
    const picks: FlowPick[] = offers.map((offer) => ({
        target: starveTarget(offer),
        notes: [{ kind: 'threat', label: 'starve' }],
        press: Pick('target', starveTarget(offer))
    }))
    const offer = offers.find((row) => starveTarget(row) === target)
    if (!target || !offer) {
        return { ...Empty, picks }
    }
    const { spaceId, targetPlayerId, role, revealsInfo } = offer
    const data = { ...input, spaceId, targetPlayerId, role }
    const owner = nameOf(targetPlayerId)
    const play = playIf(
        reasonStarveThePeopleRefused(state, playerId, data),
        (maker) => maker.createPlayerAction(StarveThePeople, data),
        { revealsInfo }
    )
    return {
        ...Empty,
        picks,
        picked: [target],
        primaryName: `Starve ${owner}'s ${role}`,
        ...(revealsInfo ? { primaryNamed: `Starve ${owner}'s ${role} · ${owner} may answer` } : {}),
        ...(play ? { play } : {})
    }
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
    [ActionType.StarveThePeople]: starveFlow,
    [ActionType.PlayDefend]: defendFlow,
    [ActionType.GuildAction]: handedOff(ActionType.GuildAction),
    [ActionType.Feast]: handedOff(ActionType.Feast)
}

export function flowOf(action: CardAction, flow: FlowInput, modeLabel: string): FlowView {
    return Flows[action](flow, modeLabel)
}
