import { GameSession, type TitlePreferences } from '@tabletop/frontend-components'
import {
    assert,
    assertExists,
    gameCallDescription,
    gameCallOf,
    type Color,
    type GameAction,
    type Point
} from '@tabletop/common'
import {
    ActionType,
    Advance,
    AssignLosses,
    Attach,
    ChooseSide,
    CounterAttack,
    DeclareAttack,
    DeclareDefense,
    LeadDefense,
    DeclareFeint,
    DeployArmy,
    isDeployArmy,
    AcknowledgeReveal,
    StayInReserve,
    EndTurn,
    MachineState,
    Move,
    NapoleonsTriumphPreferenceDefinition,
    Occupy,
    PassBid,
    PlaceBid,
    PressAttack,
    Regroup,
    Retreat,
    ThreatenAttack,
    canStillMove,
    isLegal,
    objectiveHolds,
    type StarHold,
    standingGroupKey,
    validateAttach,
    type CommandKind,
    type Commander,
    type EndedAttack,
    type Face,
    type FeintEnd,
    type HistoryOrder,
    type HydratedNapoleonsTriumphGameState,
    type MoveOrder,
    type NapoleonsTriumphPreferences,
    type NapoleonsTriumphProjectedState,
    type Position,
    type ProjectedUnit,
    type RoadHalt,
    SIDE_COLORS,
    Side
} from '@tabletop/napoleons-triumph'
import {
    CAPACITY_BOXES,
    ENTRY_GEOMETRY,
    LOCALE_GEOMETRY,
    PRINTED_STARS
} from '$lib/map/boardGeometry.js'
import { shadeOf, type ArmyColors } from '$lib/utils/armyColors.js'
import { BoardView, viewRotation } from '$lib/utils/boardView.js'
import { commandDiscs, fallenCommanderEmblems, type CommandDisc } from '$lib/utils/commandTrack.js'
import { describeAction, fightsOf, type Fight } from '$lib/utils/describeAction.js'
import { sameIds } from '$lib/utils/ids.js'
import { moraleMarkers, type MoraleMarker } from '$lib/utils/moraleTrack.js'
import { timeMarker } from '$lib/utils/timeTrack.js'
import { seenFacesFirst } from '$lib/utils/unitTypeOrder.js'
import { numberOfTrail, trailNumberOutline } from '$lib/utils/trailNumber.js'
import { drawnArrowOutlines, lineSamples } from '$lib/utils/wayArrow.js'
import {
    curvedShaft,
    roadSignArrow,
    roadSignOutlines,
    straightShaft,
    waySignArrow,
    waySignOutline
} from '$lib/utils/waySign.js'
import { retreatArrowOutlines, retreatArrows, type RetreatArrow } from '$lib/utils/retreatArrows.js'
import {
    arrowsToKeepClear,
    flagMarks,
    flagOutlines,
    flagScale,
    type FlagBearer,
    type FlagMark,
    type FlagView,
    type PlantedFlag
} from '$lib/utils/flagLayout.js'
import { blockOutline, blockSamples, type BlockFootprint } from '$lib/utils/blockShape.js'
import {
    approachPlates,
    plateOutlines,
    plateSamples,
    type ApproachPlate
} from '$lib/utils/approachPlates.js'
import { capacityTags, type CapacityTag } from '$lib/utils/capacityTags.js'
import { printedStarSquare, starTags, type StarTag } from '$lib/utils/starTags.js'
import { gunTags, type GunTag } from '$lib/utils/gunTags.js'
import { approachSymbolScale, type PlacedSymbolTag } from '$lib/utils/approachSymbols.js'
import { shownSymbolTags } from '$lib/utils/shownSymbolTags.js'
import {
    THREAT_ARROW,
    arrowOutlines,
    arrowSlide,
    attackMarkerScale,
    underTheArrows,
    type ArrowOnApproach,
    type UnderTheArrows
} from '$lib/utils/attackMarker.js'
import type { ConvexOutline } from '$lib/utils/convexOutline.js'
import { boxSamples, cornersOf } from '$lib/utils/orientedBox.js'
import { TURN_TITLES } from '$lib/utils/turnTitles.js'
import {
    heldApproaches,
    layoutGroups,
    pieceGroups,
    type BlockSprite,
    type GroupSprite,
    type HeldApproach,
    type LayoutOptions,
    type PieceGroup,
    type PlacedGroup
} from '$lib/utils/pieceLayout.js'
import { showsArmyOf } from './armyInView.js'
import {
    AttackWidth,
    StageKind,
    chooseFeint,
    chooseRetreat,
    takeRetreatLosses,
    emptyBattleSelections,
    hasManualBattleSelection,
    setAttackCommand,
    setAttackRide,
    setAttackWidth,
    undoBattleSelection,
    type BattleSelections
} from './battleSelection.js'
import {
    battleLocalesOf,
    battleStageOf,
    commandersGoing,
    committedUnits,
    foldsAway,
    knownToTheEnemy,
    liftRetreatingCommander,
    keptByCommander,
    moveLossOnto,
    pickUnit,
    committedRoles,
    rolesShown,
    sendCommander,
    CommanderStatus,
    namedCommanderIds,
    nameDefendingCommander,
    sendRetreatTo,
    type BattleRole,
    type BattleStage,
    type DefenceDeclaration
} from './battleStage.js'
import {
    blockMarkOf,
    shownMovedInUnitStrip,
    type BlockMark,
    type BlockMarkContext,
    type UnitLook
} from './blockMark.js'
import {
    chooseCorpsUnit,
    addWayStep,
    aimOf,
    chooseDetachedUnit,
    chosenCommandOf,
    chosenUnitsOf,
    destinationOf,
    hasManualCommandSelection,
    noCommandSelection,
    pickedUpOf,
    rideOf,
    setCommand,
    setDestination,
    setRide,
    setAim,
    withoutAim,
    setPickedUp,
    guardUnitOf,
    setGuardUnit,
    setThreat,
    threatOf,
    withoutGuardUnit,
    undoCommandSelection,
    unitsPickedUpWith,
    wayStepsOf,
    type CommandSelection
} from './commandSelection.js'
import {
    arrayedArmy,
    deploymentOf,
    emptySetup,
    setupOfDeployment,
    fits,
    seatedInACorps,
    withCorpsOnMap,
    withUnitReturned,
    type ArmySetup
} from './armySetup.js'
import { guardUnitsToAnnounce } from './guardAttack.js'
import { historyChapters, type HistoryChapter, type HistoryLine } from './historyChapters.js'
import { lossesOfAttack, type AttackLosses } from './attackLosses.js'
import { arrowDrawingOf, attackMarkOf, type AttackMark } from './attackMark.js'
import { fightOf, recordedAccounts, verdictOf, type ResultAccounts } from './resultAccount.js'
import { turnTrails, type Trail } from './turnTrails.js'
import { inGameOrder, ordersInGameOrder } from './gameOrder.js'
import {
    ATTACH,
    RideChoice,
    moveCommandOptions,
    moveOrder,
    reinforcementsOf,
    resolveCommand,
    rideOnOrder,
    type CommandChoice,
    type Reinforcement
} from './moveCommands.js'
import {
    moveReplayOf,
    moveReplayScene,
    type MoveReplay,
    type MoveReplayScene
} from './moveReplay.js'
import {
    DestinationKind,
    hasManualSetupSelection,
    latestArrangement,
    noSetupSelection,
    recordArrangement,
    sameDestination,
    undoSetupSelection,
    type SetupDestination,
    type SetupFocus,
    type SetupSelection,
    type SetupStep
} from './setupSelection.js'
import {
    firstDestination,
    placedStraightFromPool,
    seatOfUnitApart,
    setupLocales,
    setupTable,
    setupTargets,
    unitsOfOpenSeat,
    withTargetChosen,
    type PoolStack,
    type SetupLocale,
    type SetupTable
} from './setupTable.js'
import { arrangedFromPreset, presetsFor, type SetupPreset } from './setupPresets.js'
import {
    TargetKind,
    attackableLocales,
    corpsRoadHalts,
    moveTargets,
    placeReachedSeveralWays,
    retreatTargets,
    stayTarget,
    threatenedApproaches,
    threatsOn,
    wayTargets,
    type AttackTarget,
    type MarchTarget,
    type MoveTarget,
    type StayTarget,
    type WaySign,
    type WayTarget
} from './targets.js'
import { WayStepKind, traceWays, type Way, type WayChoice, type WayStep } from './ways.js'
import { unitsAsTheyEnteredTheAttack } from './attackForces.js'
import { concludedBattleOf, type ConcludedBattle } from './concludedBattle.js'
import {
    ghostLinks,
    ghostedLosses,
    lossesSingledOut,
    partGhosts,
    withGhosts,
    type BattleGhost,
    type GhostLink
} from './battleGhosts.js'
import { battleLossesOf, type BattleLosses } from './battleLosses.js'

type ZoomSource = () => number | undefined

interface PointedLoss {
    openedBy: string
    unitId: string
}

const ZOOM_BEFORE_THE_TABLE_IS_DRAWN = 0.3

export class NapoleonsTriumphGameSession extends GameSession<
    NapoleonsTriumphProjectedState,
    HydratedNapoleonsTriumphGameState
> {
    private selection: CommandSelection = $state(noCommandSelection())
    private setup: SetupSelection = $state.raw(noSetupSelection())
    private setupFocus: SetupFocus | undefined = $state.raw()
    // Deliberate: a player deploys once, so being asked to again means the Deploy was taken back,
    // and the set-up starts from the army as that Deploy had it. Kept by player for a shared screen.
    private setupsTakenBack: Record<string, ArmySetup> = $state.raw({})
    private battle: BattleSelections = $state(emptyBattleSelections())
    private readonly pickUpListeners = new Set<() => void>()
    private readonly seatOpenedListeners = new Set<() => void>()

    private zoomSource: ZoomSource | undefined = $state.raw()

    zoom = $derived(this.zoomSource?.() ?? ZOOM_BEFORE_THE_TABLE_IS_DRAWN)

    boardView: BoardView = $state(BoardView.North)

    readonly preferences: TitlePreferences<typeof NapoleonsTriumphPreferences> =
        this.createPreferences(NapoleonsTriumphPreferenceDefinition)

    darkBorders = $derived(this.preferences.values.darkBorders)

    approachSymbolsShown = $state(false)

    localeNumbersShown = $state(false)

    unitsHidden = $state(false)

    locatedLocale: { locale: number; press: number } | undefined = $state()

    private locatePresses = 0

    placeNames: ReadonlyMap<string, number> = $derived.by(() => {
        const map = this.gameState.map
        return new Map(map.localeIds.map((locale) => [map.label(locale), locale]))
    })

    private readonly localeLocatedListeners = new Set<(locale: number) => void>()

    movementTrailsShown = $derived(this.preferences.values.movementTrails)

    capacitiesShown = $derived(this.preferences.values.localeCapacities)

    pictureShowsUnitTypes = $state(true)

    private facesCoveredForPicture = $state(false)

    boardRotation = $derived(viewRotation(this.boardView))

    attack = $derived(this.gameState.attack)

    concludedBattle: ConcludedBattle | undefined = $derived(
        this.isViewingHistory ? undefined : concludedBattleOf(this.history.visibleContext)
    )

    private concludedBattleSetAside = $state(false)

    setConcludedBattleAside() {
        this.concludedBattleSetAside = true
    }

    shownAttack: EndedAttack | undefined = $derived(this.attack ?? this.concludedBattle?.attack)

    myPlayerId = $derived(this.myPlayer?.id)

    mySide: Side | undefined = $derived(
        this.myPlayerId ? this.gameState.findPlayerState(this.myPlayerId)?.side : undefined
    )

    // Workaround: Admin mode names the acting player at once and fetches the full state afterwards, so for a moment the state on hand is one that hides that player's army, and the rules cannot be asked anything on their behalf.
    private readonly armyInView = $derived(
        this.myPlayerId === undefined || showsArmyOf(this.gameState, this.myPlayerId)
    )

    canAct = $derived(
        this.isMyTurn &&
            !this.isViewingHistory &&
            this.armyInView &&
            this.gameState.result === undefined
    )

    isCommanding = $derived(this.canAct && this.gameState.machineState === MachineState.Commanding)

    /** Rule 10: the cavalry at the end of its ride ends its move in reserve or blocking an approach its road crosses, chosen before any other command. */
    isEndingRide = $derived(this.canAct && this.gameState.machineState === MachineState.EndingRide)

    showsOrders = $derived(this.isCommanding || this.isEndingRide)

    /** The turn opens on the enemy cavalry still riding when the last one ended, face-up until this player has seen it. */
    isSeeingRide = $derived(
        this.canAct && this.gameState.machineState === MachineState.RideRevealed
    )

    isChoosingArmies = $derived(
        this.gameState.machineState === MachineState.Bidding ||
            this.gameState.machineState === MachineState.ChoosingSide
    )

    isDeploying = $derived(this.canAct && this.validActionTypes.includes(ActionType.DeployArmy))

    private setupStep: SetupStep | undefined = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.isDeploying || !playerId) {
            return undefined
        }
        const untouched = emptySetup(this.gameState, playerId)
        const setup = latestArrangement(this.setup) ?? this.setupsTakenBack[playerId] ?? untouched
        const { open, heldUnitId } = this.setupFocus ?? { open: firstDestination(untouched) }
        const stillInHand = heldUnitId !== undefined && !seatedInACorps(setup, heldUnitId)
        return { setup, open, heldUnitId: stillInHand ? heldUnitId : undefined }
    })

    setupTable: SetupTable | undefined = $derived.by(() => {
        const playerId = this.myPlayerId
        const step = this.setupStep
        return step && playerId ? setupTable(this.gameState, playerId, step) : undefined
    })

    private ownSetupPresets: SetupPreset[] = $derived(
        this.setupStep && this.myPlayerId ? presetsFor(this.gameState.sideOf(this.myPlayerId)) : []
    )

    setupPresetChoices: { id: string; name: string }[] = $derived(
        this.ownSetupPresets.map(({ id, name }) => ({ id, name }))
    )

    setupLocales: SetupLocale[] = $derived(
        this.setupStep ? setupLocales(this.gameState, this.setupStep) : []
    )

    private arrayedArmy: HydratedNapoleonsTriumphGameState | undefined = $derived.by(() => {
        const playerId = this.myPlayerId
        const step = this.setupStep
        return step && playerId ? arrayedArmy(this.gameState, playerId, step.setup) : undefined
    })

    battleLocales: number[] = $derived(battleLocalesOf(this.gameState))

    closedReserves: number[] = $derived(this.gameState.limits.marchedLocales)

    settingUp = $derived(this.gameState.rounds.series.length === 0)

    spreadLocale: number | undefined = $state()

    wayUnderPointer: string | undefined = $state()

    private aimedThreats: AttackTarget[] = $derived.by(() => {
        const locale = aimOf(this.selection)
        const playerId = this.myPlayerId
        if (!this.isCommanding || locale === undefined || !playerId) {
            return []
        }
        return threatsOn(this.gameState, playerId, locale)
    })

    aimableLocales: number[] = $derived(
        this.isCommanding && this.myPlayerId
            ? attackableLocales(this.gameState, this.myPlayerId)
            : []
    )

    aimedLocale: number | undefined = $derived(
        this.aimedThreats.length > 0 ? aimOf(this.selection) : undefined
    )

    private threatLocale: number | undefined = $derived.by(() => {
        const approach = threatOf(this.selection)
        return approach === undefined ? undefined : this.gameState.map.approach(approach).locale
    })

    private pickedUpLocale: number | undefined = $derived.by(() => {
        const groupKey = pickedUpOf(this.selection)?.groupKey
        return this.gameState.units.find(
            (unit) => groupKey !== undefined && standingGroupKey(unit) === groupKey
        )?.position?.locale
    })

    private layoutOptions: LayoutOptions = $derived.by(() => ({
        rotation: this.boardRotation,
        readBy: this.myPlayerId,
        singledOut: [
            ...committedUnits(this.attack),
            ...lossesSingledOut(this.lossesTaken, this.shownAttack?.attackApproach),
            ...knownToTheEnemy(this.gameState.units)
        ],
        looseLocales: [
            ...this.battleLocales,
            ...[this.spreadLocale, this.pickedUpLocale, this.aimedLocale, this.threatLocale].filter(
                (locale) => locale !== undefined
            )
        ]
    }))

    private standingGroups: PlacedGroup[] = $derived(
        pieceGroups(this.arrayedArmy ?? this.gameState, this.layoutOptions)
    )

    private offeredApproaches: number[] = $derived.by(() =>
        this.targets.flatMap((target) =>
            target.kind === TargetKind.Approach ? [target.position.approach] : []
        )
    )

    private shownLosses: BattleLosses | undefined = $derived.by(() => {
        if (this.arrayedArmy) {
            return undefined
        }
        return this.attack || this.showsConcludedBattle
            ? battleLossesOf(this.history.visibleContext)
            : undefined
    })

    private lossesTaken = $derived(this.shownLosses?.taken ?? [])

    private ghostedLosses = $derived(
        ghostedLosses(this.lossesTaken, (unitId) => this.gameState.findUnit(unitId))
    )

    private laidOut = $derived.by(() =>
        partGhosts(
            layoutGroups(
                this.ghostedLosses.length === 0
                    ? this.standingGroups
                    : pieceGroups(
                          withGhosts(this.gameState, this.ghostedLosses),
                          this.layoutOptions
                      ),
                { ...this.layoutOptions, offeredApproaches: this.offeredApproaches }
            ),
            this.ghostedLosses
        )
    )

    sprites: GroupSprite[] = $derived(this.laidOut.sprites)

    battleGhosts: BattleGhost[] = $derived(this.laidOut.ghosts)

    ghostLinks: GhostLink[] = $derived(ghostLinks(this.battleGhosts, this.sprites))

    private hoveredLoss: PointedLoss | undefined = $state()

    private pinnedLoss: PointedLoss | undefined = $state()

    pointedLossId: string | undefined = $derived.by(() => {
        const shown = (pointed: PointedLoss | undefined) =>
            pointed?.openedBy === this.shownLosses?.openedBy && this.marksLoss(pointed?.unitId)
                ? pointed?.unitId
                : undefined
        return shown(this.hoveredLoss) ?? shown(this.pinnedLoss)
    })

    marksLoss(unitId: string | undefined): boolean {
        return this.lossesTaken.some((taken) => taken.unit.id === unitId)
    }

    hoverLoss(unitId: string | undefined) {
        this.hoveredLoss = this.pointedAt(unitId)
    }

    toggleLoss(unitId: string) {
        this.pinnedLoss =
            this.pinnedLoss?.unitId === unitId && this.pointedLossId === unitId
                ? undefined
                : this.pointedAt(unitId)
    }

    private pointedAt(unitId: string | undefined): PointedLoss | undefined {
        const openedBy = this.shownLosses?.openedBy
        return unitId === undefined || openedBy === undefined ? undefined : { openedBy, unitId }
    }

    pointedLossBlocks: BlockFootprint[] = $derived.by(() => {
        const unitId = this.pointedLossId
        return unitId === undefined
            ? []
            : [
                  ...this.battleGhosts.map((ghost) => ghost.block),
                  ...this.sprites.flatMap((sprite) => sprite.blocks)
              ].filter((block) => block.unit.id === unitId)
    })

    private stepsLost: Record<string, number> = $derived(
        Object.fromEntries(this.lossesTaken.map(({ unit, loss }) => [unit.id, loss.steps]))
    )

    movementTrails: Trail[] = $derived(
        this.movementTrailsShown
            ? turnTrails(
                  this.history.visibleContext,
                  this.sprites.flatMap((sprite) => sprite.blocks),
                  { rotation: this.boardRotation, readBy: this.myPlayerId }
              )
            : []
    )

    commandDiscs: CommandDisc[] = $derived(commandDiscs(this.gameState))

    fallenCommanderEmblems: Point[] = $derived(fallenCommanderEmblems(this.gameState))

    timeMarker: Point = $derived(timeMarker(this.gameState))

    moraleMarkers: MoraleMarker[] = $derived(moraleMarkers(this.gameState, this.boardRotation))

    heldApproaches: HeldApproach[] = $derived(heldApproaches(this.sprites))

    approachPlates: ApproachPlate[] = $derived(approachPlates(this.heldApproaches))

    approachSymbolTags: PlacedSymbolTag[] = $derived.by(() =>
        shownSymbolTags({
            switchedOn: this.approachSymbolsShown,
            scale: approachSymbolScale(this.zoom),
            arrows: this.arrowOutlines,
            plates: this.unitsHidden ? [] : this.approachPlates
        })
    )

    private threatArrowApproaches: number[] = $derived.by(() => [
        ...threatenedApproaches(this.targets),
        ...(this.threatBeingDeclared ? [this.threatBeingDeclared.position.approach] : [])
    ])

    private facedBlocks(blocks: readonly BlockSprite[]): { block: BlockSprite; face?: Face }[] {
        return blocks.map((block) => ({ block, face: this.visibleFace(block.unit) }))
    }

    // Deliberate: with the units hidden no face is drawn, so the arrows go back to the middle of their bars.
    private boardUnderTheArrows: UnderTheArrows = $derived.by(() => {
        if (this.unitsHidden) {
            return { faces: [], others: [] }
        }
        return underTheArrows(
            [
                ...this.facedBlocks(this.sprites.flatMap((sprite) => sprite.blocks)),
                ...this.battleGhosts.map((ghost) => ({ block: ghost.block, face: ghost.loss.face }))
            ],
            plateOutlines(this.approachPlates)
        )
    })

    private arrows: ArrowOnApproach[] = $derived.by(() => {
        const scale = attackMarkerScale(this.zoom)
        const mark = this.attackMark
        return [
            ...(mark ? [{ approach: mark.approach, drawing: arrowDrawingOf(mark) }] : []),
            ...this.threatArrowApproaches.map((approach) => ({ approach, drawing: THREAT_ARROW }))
        ].map((arrow) => ({
            ...arrow,
            slide: arrowSlide(arrow.approach, scale, arrow.drawing, this.boardUnderTheArrows)
        }))
    })

    arrowSlideOf(approach: number): number {
        const arrow = this.arrows.find((candidate) => candidate.approach === approach)
        assertExists(arrow, `An arrow is drawn on approach ${approach}`)
        return arrow.slide
    }

    moveReplayArrowSlide(zoom: number): number {
        const scene = this.moveReplayScene
        assertExists(scene, 'A move replay is open')
        const { attackMark: mark, sprites, left } = scene
        assertExists(mark, 'The move replay draws an attack arrow')
        return arrowSlide(
            mark.approach,
            attackMarkerScale(zoom),
            arrowDrawingOf(mark),
            underTheArrows(
                this.facedBlocks([...sprites.flatMap((sprite) => sprite.blocks), ...left])
            )
        )
    }

    private arrowOutlines: ConvexOutline[] = $derived.by(() => {
        const scale = attackMarkerScale(this.zoom)
        return this.arrows.flatMap(({ approach, drawing, slide }) =>
            arrowOutlines(approach, scale, drawing, slide)
        )
    })

    gunTags: GunTag[] = $derived(gunTags(this.gameState, this.boardRotation, this.arrowOutlines))

    // A number, not the view object, so what is sized by it is worked out again only when the scale changes.
    private flagSize: number = $derived(flagScale(this.zoom))

    flagView: FlagView = $derived({ rotation: this.boardRotation, scale: this.flagSize })

    private plantedFlags: PlantedFlag[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId
            ? this.setupLocales
                  .filter((entry) => entry.empty)
                  .map(({ commanderId, locale }) => ({
                      commanderId,
                      at: LOCALE_GEOMETRY[locale].anchor,
                      colors: this.armyColors(playerId)
                  }))
            : []
    })

    flags: FlagMark[] = $derived.by(() => {
        return flagMarks(
            this.sprites,
            this.flagView,
            [
                ...arrowsToKeepClear(this.arrows, this.zoom),
                ...plateSamples(this.approachPlates),
                ...this.battleGhosts.flatMap((ghost) => blockSamples(ghost.block)),
                ...this.ghostLinks.flatMap((link) => lineSamples(link.line)),
                ...this.gunTags.flatMap((tag) => boxSamples(tag.box)),
                ...this.approachSymbolTags.flatMap((tag) =>
                    tag.slid ? boxSamples(tag.cover) : []
                ),
                ...this.movementTrails.flatMap((trail) => [
                    ...lineSamples(trail.line),
                    numberOfTrail(trail, this.flagView.scale).at
                ])
            ],
            (group) => this.flagBearer(group, this.hasCommanded(group)),
            this.plantedFlags,
            [
                ...Object.values(CAPACITY_BOXES).map((box) => [box]),
                ...Object.values(PRINTED_STARS)
                    .flat()
                    .map((star) => boxSamples(printedStarSquare(star)))
            ]
        )
    })

    waySigns: WaySign[] = $derived.by(() => {
        const scale = this.flagSize
        return this.targets.flatMap((target) =>
            target.kind === TargetKind.Way ? [this.waySignOf(target, scale)] : []
        )
    })

    private waySignOf(target: WayTarget, scale: number): WaySign {
        const { step } = target
        if (step.kind === WayStepKind.Entry) {
            const { road } = ENTRY_GEOMETRY[step.entryId]
            const [at] = road
            const arrow = roadSignArrow(road, scale)
            return {
                target,
                at,
                shaft: straightShaft(arrow),
                tip: arrow.tip,
                angle: arrow.angle,
                outlines: roadSignOutlines(at, arrow, scale)
            }
        }
        const anchorOf = (locale: number | undefined): Point | undefined =>
            locale === undefined ? undefined : LOCALE_GEOMETRY[locale].anchor
        const at = LOCALE_GEOMETRY[step.locale].anchor
        const comesFrom = anchorOf(step.before) ?? this.selectedSprite?.centre
        const arrow = waySignArrow(at, comesFrom, anchorOf(step.after))
        return {
            target,
            at,
            shaft: curvedShaft(arrow),
            tip: arrow.tip,
            angle: arrow.angle,
            outlines: [waySignOutline(at, scale)]
        }
    }

    retreatArrows: RetreatArrow[] = $derived.by(() => {
        const stage = this.battleStage
        const [, from] = this.battleLocales
        return stage?.kind === StageKind.Retreat && from !== undefined
            ? retreatArrows(from, stage.plan.destinations)
            : []
    })

    private unitOutlines: ConvexOutline[] = $derived(
        this.unitsHidden
            ? []
            : [
                  ...this.sprites.flatMap((sprite) => sprite.blocks.map(blockOutline)),
                  ...this.battleGhosts.map((ghost) => blockOutline(ghost.block)),
                  ...plateOutlines(this.approachPlates),
                  ...this.gunTags.map((tag) => cornersOf(tag.box)),
                  ...this.flags.flatMap((flag) => flagOutlines(flag, this.flagView))
              ]
    )

    private drawnOverTheMap: ConvexOutline[] = $derived([
        ...this.unitOutlines,
        ...this.arrowOutlines,
        ...this.approachSymbolTags.map((tag) => cornersOf(tag.cover)),
        ...this.movementTrails.flatMap((trail) => [
            ...drawnArrowOutlines(trail.arrow),
            trailNumberOutline(numberOfTrail(trail, this.flagSize))
        ]),
        ...this.retreatArrows.flatMap(retreatArrowOutlines),
        ...this.waySigns.flatMap(({ outlines }) => outlines)
    ])

    // Placed after the flags and kept off them, so no flag hides a capacity; the flags keep off the printed boxes instead.
    capacityTags: CapacityTag[] = $derived.by(() => {
        const map = this.gameState.map
        return capacityTags((locale) => map.locale(locale).capacity, {
            allShown: this.capacitiesShown,
            scale: this.flagSize,
            obstacles: this.drawnOverTheMap
        })
    })

    starHolds: StarHold[] = $derived(
        this.gameState.players.flatMap((player) =>
            player.side
                ? objectiveHolds(this.gameState, player.playerId, (unit) => this.visibleFace(unit))
                : []
        )
    )

    starTags: StarTag[] = $derived.by(() => {
        const map = this.gameState.map
        return starTags((locale) => map.locale(locale).stars, this.starHolds, {
            scale: this.flagSize,
            obstacles: this.drawnOverTheMap,
            capacityTags: this.capacityTags.map((tag) => cornersOf(tag.cover))
        })
    })

    private fights: Map<string, Fight> = $derived(fightsOf(this.actions))

    describe(action: GameAction): string {
        const call = gameCallOf(action)
        return call
            ? `${gameCallDescription(call, (playerId) => this.getPlayerName(playerId))}.`
            : describeAction(action, this.gameState, this.fights.get(action.id))
    }

    chapters: HistoryChapter[] = $derived(
        historyChapters(this.actions, {
            rounds: this.gameState.rounds.series,
            turns: this.gameState.turnManager.series,
            scenario: this.gameState.scenario,
            describe: (action) => this.describe(action),
            turnTitle: (playerId) => TURN_TITLES[this.gameState.sideOf(playerId)]
        })
    )

    private picturedLines: { line: HistoryLine; time: string }[] = $derived(
        this.chapters.flatMap((chapter) =>
            chapter.turns
                .flatMap((turn) => turn.entries)
                .flatMap((entry) => [entry, ...entry.steps])
                .filter((line) => line.pictured)
                .map((line) => ({ line, time: chapter.title }))
        )
    )

    private openedReplay: MoveReplay | undefined = $state.raw()

    moveReplay: MoveReplay | undefined = $derived.by(() => {
        const opened = this.openedReplay
        const stillRecorded = this.actions.some((action) => action.id === opened?.actionId)
        return stillRecorded ? opened : undefined
    })

    earlierReplay: MoveReplay | undefined = $derived(this.replayBeside(-1))

    laterReplay: MoveReplay | undefined = $derived(this.replayBeside(1))

    moveReplayScene: MoveReplayScene | undefined = $derived(
        this.moveReplay
            ? moveReplayScene(this.moveReplay, this.boardRotation, this.myPlayerId)
            : undefined
    )

    battleStage: BattleStage | undefined = $derived.by(() => {
        const attack = this.attack
        return attack && this.canAct
            ? battleStageOf(this.gameState, attack, this.battle)
            : undefined
    })

    actionPanelFolded = $derived(this.preferences.values.actionPanelFolded)

    historyOrder: HistoryOrder = $derived(this.preferences.values.historyOrder)

    battlePanelFoldable: boolean = $derived(foldsAway(this.battleStage))

    battlePanelShownFolded: boolean = $derived(this.actionPanelFolded && this.battlePanelFoldable)

    battleRoles: Record<string, BattleRole> = $derived(rolesShown(this.attack, this.battleStage))
    /** The roles the units of the fight were named to, whatever is being picked in the step now open. */
    foughtRoles: Record<string, BattleRole> = $derived(
        this.shownAttack ? committedRoles(this.shownAttack) : {}
    )

    /** Which way the settled result of the attack in progress decides it, and why. */
    attackVerdict: string | undefined = $derived.by(() => {
        const attack = this.shownAttack
        if (!attack || attack.finalResult === undefined || attack.attackerWon === undefined) {
            return undefined
        }
        const attackerIsFrench = this.gameState.sideOf(attack.attackerId) === Side.French
        return verdictOf(attack.finalResult, fightOf(attack, attackerIsFrench))
    })

    attackLosses: AttackLosses | undefined = $derived(
        this.shownAttack
            ? lossesOfAttack(
                  this.history.visibleContext.actions,
                  this.shownAttack,
                  this.attack?.pending ?? []
              )
            : undefined
    )

    unitsAsTheyEnteredTheShownAttack: ReadonlyMap<string, ProjectedUnit> = $derived(
        this.attackLosses
            ? unitsAsTheyEnteredTheAttack(this.history.visibleContext, this.attackLosses)
            : new Map()
    )

    attackMark: AttackMark | undefined = $derived(
        this.attack ? attackMarkOf(this.attack) : undefined
    )

    /** What the results of the attack in progress are made of: as the pieces named so far would make them while a step is being decided, and as the game kept them once it is. */
    resultAccounts: ResultAccounts = $derived.by(() => {
        const stage = this.battleStage
        const recorded = recordedAccounts(this.history.visibleContext.actions)
        return {
            initial:
                stage?.kind === StageKind.Declaration ? stage.initialAccount : recorded.initial,
            counter: stage?.kind === StageKind.Counter ? stage.counterAccount : recorded.counter
        }
    })

    // Rule 11: cavalry that has taken a locale by road may ride on.
    private openRoadMarch = $derived(this.showsOrders ? this.gameState.roadMarch : undefined)

    private turnedToOrders = $derived(
        this.concludedBattleSetAside ||
            hasManualCommandSelection(this.selection) ||
            this.openRoadMarch !== undefined
    )

    showsConcludedBattle = $derived(
        this.concludedBattle !== undefined && !(this.showsOrders && this.turnedToOrders)
    )

    private riderIds: string[] = $derived(this.openRoadMarch?.unitIds ?? [])

    private marchGroupKey: string | undefined = $derived(
        this.standingGroups.find((group) =>
            group.units.some((unit) => this.riderIds.includes(unit.id))
        )?.key
    )

    private rideEndTarget: StayTarget | undefined = $derived.by(() => {
        const locale = this.isEndingRide ? this.openRoadMarch?.path.at(-1) : undefined
        return locale === undefined ? undefined : stayTarget(locale)
    })

    selectedGroupKey = $derived.by(() => {
        if (this.isEndingRide) {
            return this.marchGroupKey
        }
        return this.isCommanding
            ? (pickedUpOf(this.selection)?.groupKey ?? this.marchGroupKey)
            : undefined
    })

    reinforcements: Reinforcement[] = $derived(
        this.mySide && this.isCommanding ? reinforcementsOf(this.gameState, this.mySide) : []
    )

    selectedSprite: GroupSprite | undefined = $derived(
        this.sprites.find((sprite) => sprite.group.key === this.selectedGroupKey)
    )

    ringedSprites: GroupSprite[] = $derived.by(() => {
        const step = this.setupStep
        if (!step) {
            return this.selectedSprite && !this.rideEndSprite ? [this.selectedSprite] : []
        }
        const ofOpenSeat = unitsOfOpenSeat(step)
        return this.sprites.filter(({ group }) =>
            group.units.some((unit) => ofOpenSeat.includes(unit.id))
        )
    })

    selectedGroup: PieceGroup | undefined = $derived(
        this.standingGroups.find((group) => group.key === this.selectedGroupKey) ??
            this.reinforcements.find((candidate) => candidate.key === this.selectedGroupKey)
    )

    pickedUnitIds: string[] = $derived.by(() => {
        const group = this.selectedGroup
        if (!group) {
            return []
        }
        const chosen = chosenUnitsOf(this.selection)
        return chosen
            ? chosen.filter((id) => group.units.some((unit) => unit.id === id))
            : this.startingUnits(group)
    })

    private ridersInHand = $derived(
        this.riderIds.length > 0 && sameIds(this.pickedUnitIds, this.riderIds)
    )

    private corpsTakenWhole = $derived(
        this.selectedGroup?.commander !== undefined && chosenUnitsOf(this.selection) === undefined
    )

    private commandsForUnitsInHand: CommandKind[] = $derived.by(() => {
        const group = this.selectedGroup
        const playerId = this.myPlayerId
        const picked = this.pickedUnitIds
        const stillToMove = group?.units
            .filter((unit) => picked.includes(unit.id))
            .every((unit) => canStillMove(this.gameState, unit))
        return group && playerId && stillToMove
            ? moveCommandOptions(this.gameState, playerId, group, picked)
            : []
    })

    private ridersMayTakeNewCommand = $derived(
        this.isCommanding && this.ridersInHand && this.commandsForUnitsInHand.length > 0
    )

    ridingOn = $derived(
        this.ridersInHand &&
            !(this.ridersMayTakeNewCommand && rideOf(this.selection) === RideChoice.NewCommand)
    )

    rideChoice: RideChoice | undefined = $derived.by(() => {
        if (!this.ridersMayTakeNewCommand) {
            return undefined
        }
        return this.ridingOn ? RideChoice.RidingOn : RideChoice.NewCommand
    })

    wholeCorpsChosen = $derived(this.corpsTakenWhole && !this.ridingOn)

    commandOptions: CommandKind[] = $derived(this.ridingOn ? [] : this.commandsForUnitsInHand)

    /** The one unit in hand on its own, which Attach may take into another corps. */
    unitAlone: ProjectedUnit | undefined = $derived.by(() => {
        const [unitId, ...others] = this.wholeCorpsChosen ? [] : this.pickedUnitIds
        return unitId !== undefined && others.length === 0
            ? this.selectedGroup?.units.find((unit) => unit.id === unitId)
            : undefined
    })

    attachTo: Commander[] = $derived(this.unitAlone ? this.attachOptions(this.unitAlone) : [])

    commandChoices: CommandChoice[] = $derived.by(() => {
        const attach: CommandChoice[] = this.attachTo.length > 0 ? [ATTACH] : []
        return [...this.commandOptions, ...attach]
    })

    commandChoice: CommandChoice | undefined = $derived.by(() => {
        const chosen = chosenCommandOf(this.selection)
        const resolved = resolveCommand(chosen, this.commandChoices)
        // Riding on takes no command unless one is chosen, though the rider may be offered Attach.
        return this.ridingOn && resolved !== chosen ? undefined : resolved
    })

    attaching = $derived(this.commandChoice === ATTACH)

    commandKind: CommandKind | undefined = $derived(
        this.commandChoice === ATTACH ? undefined : this.commandChoice
    )

    order: MoveOrder | undefined = $derived.by(() => {
        const group = this.selectedGroup
        const kind = this.commandKind
        const march = this.openRoadMarch
        if (this.ridingOn && march) {
            return rideOnOrder(march)
        }
        return group && kind !== undefined ? moveOrder(kind, group, this.pickedUnitIds) : undefined
    })

    /** The command the switch shows: Attach, or the kind of the order, which riding on sets. */
    commandInForce: CommandChoice | undefined = $derived(this.attaching ? ATTACH : this.order?.kind)

    private myEntryIds: string[] = $derived(
        this.mySide ? this.gameState.map.entries(this.mySide).map((entry) => entry.id) : []
    )

    private orderTargets: MoveTarget[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.order || !playerId) {
            return []
        }
        return moveTargets(this.gameState, playerId, this.order, this.myEntryIds)
    })

    roadHalts: RoadHalt[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.order || !playerId || this.attaching || this.ridingOn) {
            return []
        }
        return corpsRoadHalts(
            this.gameState,
            playerId,
            this.order,
            this.orderTargets,
            this.myEntryIds
        )
    })

    destination: MarchTarget | undefined = $derived(
        placeReachedSeveralWays(this.orderTargets, destinationOf(this.selection))
    )

    private wayChoice: WayChoice | undefined = $derived(
        this.destination?.ways
            ? traceWays(this.destination.ways, wayStepsOf(this.selection))
            : undefined
    )

    stepsOfTheWay: WayStep[] = $derived(this.wayChoice?.next ?? [])

    private setupTargets: MoveTarget[] = $derived.by(() => {
        const playerId = this.myPlayerId
        const step = this.setupStep
        return step && playerId ? setupTargets(this.gameState, playerId, step) : []
    })

    private placesOnOffer: MoveTarget[] = $derived.by(() => {
        const stage = this.battleStage
        if (this.isDeploying) {
            return this.setupTargets
        }
        if (stage?.kind === StageKind.Retreat) {
            const sending = !stage.choosingLosses && stage.movingCommander === undefined
            return sending ? retreatTargets(stage.plan.room.keys()) : []
        }
        if (this.wayChoice) {
            return wayTargets(this.stepsOfTheWay)
        }
        if (this.rideEndTarget) {
            return [this.rideEndTarget, ...this.orderTargets]
        }
        return this.aimedLocale !== undefined ? this.aimedThreats : this.orderTargets
    })

    rideEndSprite: GroupSprite | undefined = $derived(
        this.rideEndTarget ? this.selectedSprite : undefined
    )

    threatBeingDeclared: AttackTarget | undefined = $derived.by(() => {
        const approach = threatOf(this.selection)
        return this.placesOnOffer.find(
            (target): target is AttackTarget =>
                target.kind === TargetKind.Attack && target.position.approach === approach
        )
    })

    guardUnitsToShow: string[] = $derived(
        this.threatBeingDeclared && this.myPlayerId
            ? guardUnitsToAnnounce(this.gameState, this.myPlayerId, this.threatBeingDeclared)
            : []
    )

    guardUnitChosen: string | undefined = $derived.by(() => {
        const chosen = guardUnitOf(this.selection)
        return chosen !== undefined && this.guardUnitsToShow.includes(chosen) ? chosen : undefined
    })

    guardSprite: GroupSprite | undefined = $derived(
        this.sprites.find((sprite) =>
            sprite.group.units.some((unit) => unit.id === this.guardUnitChosen)
        )
    )

    targets: MoveTarget[] = $derived(this.threatBeingDeclared ? [] : this.placesOnOffer)

    private blockMarkContext: BlockMarkContext = $derived({
        viewerId: this.myPlayerId,
        viewingHistory: this.isViewingHistory,
        settling: this.busy,
        fighting: this.attack !== undefined,
        pickableIds: this.battleStage?.pickableIds ?? [],
        roles: this.battleRoles,
        selectedGroupKey: this.selectedGroupKey,
        pickedUnitIds: this.pickedUnitIds,
        riderIds: this.riderIds,
        stepsLost: this.stepsLost
    })

    armyColors(playerId: string): ArmyColors {
        return this.colorsOf(this.colors.getPlayerColor(playerId))
    }

    sideColors(side: Side): ArmyColors {
        return this.colorsOf(SIDE_COLORS[side])
    }

    private colorsOf(color: Color): ArmyColors {
        const block = this.colors.getUiColor(color)
        return { block, shade: shadeOf(block), ink: this.colors.getTextColorValue(color) }
    }

    /** Units whose faces the viewer sees come first in reading order, which is all of the viewer's own. */
    asRead(units: readonly ProjectedUnit[]): ProjectedUnit[] {
        return seenFacesFirst(units, (unit) => this.visibleFace(unit))
    }

    /** A picture without unit types is taken of the board as it stands while this is on, and it is on for no longer than that. */
    coverFacesOnTheMap(covered: boolean) {
        this.facesCoveredForPicture = covered
    }

    /** The viewer's own unit standing face-up to the enemy, as it does until the end-of-turn shuffle hides it again (rule 7). */
    seenByTheEnemy(unit: ProjectedUnit): boolean {
        return unit.playerId === this.myPlayerId && unit.shown !== undefined
    }

    /** How a unit is drawn for the viewer. The fixed battery stands face-up all game, so its own mark says the enemy sees it. */
    lookOf(unit: ProjectedUnit): UnitLook {
        const fixed = unit.fixed === true
        return {
            face: this.visibleFace(unit),
            seen: !fixed && this.seenByTheEnemy(unit),
            fixed
        }
    }

    /** Neither face nor mark while faces are covered for a picture saved without unit types. */
    lookOnTheMap(unit: ProjectedUnit): UnitLook {
        return this.facesCoveredForPicture
            ? { face: undefined, seen: false, fixed: false }
            : this.lookOf(unit)
    }

    knownFaceOnTheMap(face: Face): Face | undefined {
        return this.facesCoveredForPicture ? undefined : face
    }

    visibleFace(unit: ProjectedUnit): Face | undefined {
        return unit.playerId === this.myPlayerId ? (unit.face ?? unit.shown) : unit.shown
    }

    flagBearer(group: PieceGroup, hasCommanded: boolean): FlagBearer {
        return {
            colors: this.armyColors(group.playerId),
            hasCommanded
        }
    }

    blockMark(unit: ProjectedUnit, groupKey: string): BlockMark {
        return blockMarkOf(unit, groupKey, this.blockMarkContext)
    }

    movedInUnitStrip(unit: ProjectedUnit): boolean {
        return shownMovedInUnitStrip(unit, this.blockMarkContext)
    }

    private attachOptions(unit: ProjectedUnit): Commander[] {
        const playerId = this.myPlayerId
        if (!this.isCommanding || !playerId) {
            return []
        }
        return this.gameState
            .commandersOf(unit.playerId)
            .filter((commander) =>
                isLegal(() => validateAttach(this.gameState, playerId, commander.id, unit.id))
            )
    }

    canSelect(group: PieceGroup): boolean {
        const own = !this.busy && group.playerId === this.myPlayerId
        return own && (this.isDeploying || this.isCommanding || this.endsTheRide(group))
    }

    endsTheRide(group: PieceGroup): boolean {
        return this.rideEndTarget !== undefined && group.key === this.marchGroupKey
    }

    maySpread(sprite: GroupSprite): boolean {
        const taken = this.canSelect(sprite.group)
        return !taken && (sprite.closedUp || sprite.group.position.locale === this.spreadLocale)
    }

    toggleSpread(sprite: GroupSprite) {
        if (!this.maySpread(sprite)) {
            return
        }
        const { locale } = sprite.group.position
        this.spreadLocale = this.spreadLocale === locale ? undefined : locale
    }

    selectGroup(group: PieceGroup) {
        if (!this.canSelect(group)) {
            return
        }
        if (this.isDeploying) {
            const [first] = group.units
            this.openOnMap(group, first.id)
            return
        }
        if (this.endsTheRide(group)) {
            void this.stayInReserve()
            return
        }
        this.stageCommand(
            pickedUpOf(this.selection)?.groupKey === group.key
                ? noCommandSelection()
                : setPickedUp({ groupKey: group.key })
        )
        this.announcePickUp()
    }

    tapBlock(group: PieceGroup, unitId: string) {
        if (!this.canSelect(group)) {
            return
        }
        if (this.isDeploying) {
            this.openOnMap(group, unitId)
            return
        }
        if (this.endsTheRide(group)) {
            void this.stayInReserve()
            return
        }
        if (this.selectedGroupKey === group.key) {
            this.togglePickedUnit(unitId)
        } else {
            this.stageCommand(
                setPickedUp(
                    group.commander
                        ? { groupKey: group.key }
                        : { groupKey: group.key, tappedUnitId: unitId }
                )
            )
            this.announcePickUp()
        }
    }

    mayChooseUnit(unit: ProjectedUnit): boolean {
        if (this.isEndingRide) {
            return false
        }
        return this.ridesAlone(unit) ? !this.ridingOn : this.mayStillCommand(unit)
    }

    // Rule 9: Attach moves nothing, so a unit that has already moved may still be attached.
    private mayStillCommand(unit: ProjectedUnit): boolean {
        return canStillMove(this.gameState, unit) || this.attachOptions(unit).length > 0
    }

    selectReinforcement(reinforcement: Reinforcement) {
        if (this.reinforcements.some((candidate) => candidate.key === reinforcement.key)) {
            this.stageCommand(setPickedUp({ groupKey: reinforcement.key }))
            this.announcePickUp()
        }
    }

    /** The table moves the view for pieces just picked up; it is told when, rather than watching the selection. */
    onPickUp(listener: () => void): () => void {
        this.pickUpListeners.add(listener)
        return () => {
            this.pickUpListeners.delete(listener)
        }
    }

    onLocaleLocated(listener: (locale: number) => void): () => void {
        this.localeLocatedListeners.add(listener)
        return () => {
            this.localeLocatedListeners.delete(listener)
        }
    }

    locateLocale(locale: number) {
        this.locatedLocale = { locale, press: ++this.locatePresses }
        for (const listener of this.localeLocatedListeners) {
            listener(locale)
        }
    }

    locatedLocaleFaded(press: number) {
        if (this.locatedLocale?.press === press) {
            this.locatedLocale = undefined
        }
    }

    /** As with pieces picked up, the table is told when a set-up seat is opened, from the panel or by tapping a corps on the map. Taking a unit standing on its own in hand on the map is not announced: the view stays where the tap was. */
    onSeatOpened(listener: () => void): () => void {
        this.seatOpenedListeners.add(listener)
        return () => {
            this.seatOpenedListeners.delete(listener)
        }
    }

    /** The zoom is the scaling wrapper's own state; the table says where to read it, so the session keeps no copy. */
    readZoomFrom(source: ZoomSource): () => void {
        this.zoomSource = source
        return () => {
            if (this.zoomSource === source) {
                this.zoomSource = undefined
            }
        }
    }

    togglePickedUnit(unitId: string) {
        const group = this.selectedGroup
        const unit = group?.units.find((candidate) => candidate.id === unitId)
        if (!group || !unit || !this.mayChooseUnit(unit)) {
            return
        }
        if (this.ridesAlone(unit)) {
            this.stageCommand(
                this.ridingOn ? noCommandSelection() : setPickedUp({ groupKey: group.key })
            )
        } else if (group.commander) {
            this.stageCommand(chooseCorpsUnit(this.selection, unitId, this.commandableIds(group)))
        } else {
            const chosen = this.ridingOn ? [] : this.pickedUnitIds
            this.stageCommand(chooseDetachedUnit(this.selection, unitId, chosen))
        }
    }

    chooseRide(ride: RideChoice) {
        if (this.rideChoice !== undefined && ride !== this.rideChoice) {
            this.stageCommand(setRide(this.selection, ride))
        }
    }

    chooseCommand(choice: CommandChoice) {
        if (choice !== this.commandChoice && this.commandChoices.includes(choice)) {
            this.stageCommand(setCommand(this.selection, choice))
        }
    }

    clearSelection() {
        this.spreadLocale = undefined
        this.stageCommand(noCommandSelection())
    }

    mayAimAt(locale: number): boolean {
        return !this.busy && this.aimableLocales.includes(locale)
    }

    aimTask(locale: number): string {
        const place = this.gameState.map.label(locale)
        return locale === this.aimedLocale ? `Stop aiming at ${place}` : `Aim an attack at ${place}`
    }

    aimAt(locale: number) {
        if (!this.mayAimAt(locale)) {
            return
        }
        this.stageCommand(
            locale === this.aimedLocale
                ? withoutAim(this.selection)
                : setAim(this.selection, locale)
        )
    }

    async chooseTarget(target: MoveTarget) {
        if (this.busy || !this.targets.some((offered) => offered.key === target.key)) {
            return
        }
        if (this.isDeploying) {
            assert(
                target.kind === TargetKind.Reserve || target.kind === TargetKind.Approach,
                'Set-up offers positions only'
            )
            const step = this.setupStep
            assertExists(step, 'A place is chosen for a set-up in hand')
            this.arrange(withTargetChosen(step, target), step.heldUnitId)
            return
        }
        if (target.kind === TargetKind.Retreat) {
            const stage = this.battleStage
            assert(
                stage?.kind === StageKind.Retreat,
                'Retreat targets are offered only while a retreat is arranged'
            )
            this.stageBattle(sendRetreatTo(stage, this.battle, target.position.locale))
            return
        }
        if (target.kind === TargetKind.Way) {
            await this.takeStepOfTheWay(target)
            return
        }
        if (target.kind === TargetKind.Attack) {
            await this.chooseThreat(target)
            return
        }
        if (target.kind === TargetKind.Stay) {
            await this.stayInReserve()
            return
        }
        const order = this.order
        assertExists(order, 'Move targets are offered for an order')
        const [way, ...otherWays] = target.ways ?? []
        if (otherWays.length > 0) {
            this.stageCommand(setDestination(this.selection, target.key))
            return
        }
        await this.move(order, target.position, way)
    }

    async attach(commanderId: string, unitId: string) {
        if (!this.validActionTypes.includes(ActionType.Attach)) {
            return
        }
        this.stageCommand(noCommandSelection())
        await this.applyAction(this.createPlayerAction(Attach, { commanderId, unitId }))
    }

    async acknowledgeReveal() {
        if (!this.validActionTypes.includes(ActionType.AcknowledgeReveal)) {
            return
        }
        await this.applyAction(this.createPlayerAction(AcknowledgeReveal, {}))
    }

    async stayInReserve() {
        if (!this.validActionTypes.includes(ActionType.StayInReserve)) {
            return
        }
        await this.applyAction(this.createPlayerAction(StayInReserve, {}))
    }

    async endTurn() {
        if (!this.validActionTypes.includes(ActionType.EndTurn)) {
            return
        }
        this.stageCommand(noCommandSelection())
        await this.applyAction(this.createPlayerAction(EndTurn, {}))
    }

    async placeBid(amount: number) {
        if (this.validActionTypes.includes(ActionType.PlaceBid)) {
            await this.applyAction(this.createPlayerAction(PlaceBid, { amount }))
        }
    }

    async passBid() {
        if (this.validActionTypes.includes(ActionType.PassBid)) {
            await this.applyAction(this.createPlayerAction(PassBid, {}))
        }
    }

    async chooseSide(side: Side) {
        if (this.validActionTypes.includes(ActionType.ChooseSide)) {
            await this.applyAction(this.createPlayerAction(ChooseSide, { side }))
        }
    }

    openSetupDestination(open: SetupDestination) {
        const step = this.setupStep
        if (step && !sameDestination(step.open, open)) {
            this.stageSetup(this.setup, { open })
            for (const listener of this.seatOpenedListeners) {
                listener()
            }
        }
    }

    takeFromPool(stack: PoolStack) {
        const step = this.setupStep
        const unitId = stack.nextUnitId
        if (!step || !stack.offered || unitId === undefined) {
            return
        }
        const placed = placedStraightFromPool(step, unitId)
        if (placed) {
            this.arrange(placed)
        } else {
            this.stageSetup(this.setup, {
                open: step.open,
                heldUnitId: stack.held ? undefined : unitId
            })
        }
    }

    returnToPool(unitId: string) {
        const step = this.setupStep
        if (step) {
            this.arrange(withUnitReturned(step.setup, unitId))
        }
    }

    startCorpsOnMap(commanderId: string, onMap: boolean) {
        const step = this.setupStep
        if (step) {
            this.arrange(withCorpsOnMap(step.setup, commanderId, onMap))
        }
    }

    startFromPreset(presetId: string) {
        const playerId = this.myPlayerId
        const preset = this.ownSetupPresets.find((entry) => entry.id === presetId)
        assertExists(preset, `This army has no ${presetId} set-up`)
        if (!this.setupStep || !playerId) {
            return
        }
        this.arrange(arrangedFromPreset(this.gameState, playerId, preset))
        // Without the Santon rule the battery is left in the pool, so its seat is opened to say so.
        if (preset.batteryOnTheSanton && !this.gameState.santon) {
            this.stageSetup(this.setup, { open: { kind: DestinationKind.FixedBattery } })
        }
    }

    async commitSetup() {
        const playerId = this.myPlayerId
        const step = this.setupStep
        if (
            step &&
            playerId &&
            this.setupTable?.unassigned === 0 &&
            this.setupTable.problem === undefined &&
            this.validActionTypes.includes(ActionType.DeployArmy)
        ) {
            await this.applyAction(
                this.createPlayerAction(DeployArmy, {
                    deployment: deploymentOf(this.gameState, playerId, step.setup)
                })
            )
        }
    }

    async pickBattleUnit(unitId: string) {
        const stage = this.battleStage
        if (!stage?.pickableIds.includes(unitId)) {
            return
        }
        if (stage.kind === StageKind.OddLoss) {
            await this.applyAction(
                this.createPlayerAction(AssignLosses, { allocation: { [unitId]: 1 } })
            )
            return
        }
        this.stageBattle(pickUnit(this.gameState, stage, this.battle, unitId))
    }

    planRetreat() {
        if (this.battleStage?.kind === StageKind.Defence && !this.battleStage.forced) {
            this.stageBattle({ defence: chooseRetreat(this.battle.defence) })
        }
    }

    moveRetreatLossOnto(unitId: string) {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Retreat) {
            this.stageBattle(moveLossOnto(this.gameState, stage, this.battle, unitId))
        }
    }

    takeRetreatLosses() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Retreat && stage.choosingLosses && stage.plan.lossesValid) {
            this.stageBattle(takeRetreatLosses(this.battle))
        }
    }

    liftRetreatingCommander(commanderId: string) {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Retreat) {
            this.stageBattle(liftRetreatingCommander(stage, this.battle, commanderId))
        }
    }

    chooseAttackCommand(kind: CommandKind) {
        const stage = this.battleStage
        const choosing = stage && 'commandOptions' in stage && stage.commandOptions.includes(kind)
        if (choosing && stage.command !== kind) {
            this.stageBattle({ attackers: setAttackCommand(this.battle.attackers, kind) })
        }
    }

    chooseAttackRide(ride: RideChoice) {
        const stage = this.battleStage
        const choosing = stage && 'ride' in stage && stage.ride !== undefined
        if (choosing && stage.ride !== ride) {
            this.stageBattle({ attackers: setAttackRide(this.battle.attackers, ride) })
        }
    }

    chooseAttackWidth(width: AttackWidth) {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Declaration && stage.wide !== (width === AttackWidth.Wide)) {
            this.stageBattle({ attackers: setAttackWidth(this.battle.attackers, width) })
        }
    }

    nameDefendingCommander(commanderId: string, named: boolean) {
        const stage = this.battleStage
        if (
            stage?.kind === StageKind.Defence &&
            stage.commanders.some(
                (entry) =>
                    entry.commanderId === commanderId &&
                    entry.status === (named ? CommanderStatus.LeftOut : CommanderStatus.Named)
            )
        ) {
            this.stageBattle(nameDefendingCommander(stage, this.battle, commanderId, named))
        }
    }

    sendCommanderForward(commanderId: string, goes: boolean) {
        const stage = this.battleStage
        if (
            stage?.kind === StageKind.Advance &&
            stage.commanders.some(
                (entry) => entry.commanderId === commanderId && entry.goes !== goes
            )
        ) {
            this.stageBattle(sendCommander(stage, this.battle, commanderId, goes))
        }
    }

    async declareDefense() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Defence && stage.defenders.length > 0 && !stage.problem) {
            await this.sendDefence({
                unitIds: stage.defenders,
                commanderIds: namedCommanderIds(stage)
            })
        }
    }

    async defendWithAll() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Defence && stage.withAll) {
            await this.sendDefence(stage.withAll)
        }
    }

    private async sendDefence({ unitIds, commanderIds }: DefenceDeclaration) {
        await this.applyAction(
            this.createPlayerAction(DeclareDefense, {
                unitIds: inGameOrder(this.gameState.units, unitIds),
                commanderIds
            })
        )
    }

    async leadDefense() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.DefenceLeaders && !stage.problem) {
            await this.applyAction(
                this.createPlayerAction(LeadDefense, { leaderIds: stage.leaders })
            )
        }
    }

    async commitRetreat() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Retreat && !stage.choosingLosses && stage.plan.lossesValid) {
            const { losses, destinations, kept } = stage.plan
            await this.applyAction(
                this.createPlayerAction(Retreat, {
                    losses: { ...losses },
                    destinations: { ...destinations },
                    kept: { ...kept }
                })
            )
        }
    }

    async feint(end: FeintEnd) {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Feint && stage.orders && stage.ends.includes(end)) {
            await this.applyAction(
                this.createPlayerAction(DeclareFeint, {
                    orders: ordersInGameOrder(this.gameState.units, stage.orders),
                    end
                })
            )
        }
    }

    callFeint() {
        if (this.battleStage?.kind === StageKind.Feint && !this.battleStage.feinting) {
            this.stageBattle({ attackers: chooseFeint(this.battle.attackers) })
        }
    }

    async pressAttack() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Feint && stage.canPress && !stage.feinting) {
            await this.applyAction(this.createPlayerAction(PressAttack, {}))
        }
    }

    async declareAttack() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Declaration && stage.orders && !stage.problem) {
            await this.applyAction(
                this.createPlayerAction(DeclareAttack, {
                    orders: ordersInGameOrder(this.gameState.units, stage.orders),
                    wide: stage.wide,
                    leaderIds: stage.leaders,
                    targetLeaderId: stage.target
                })
            )
        }
    }

    async moveIn() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Occupation && stage.orders && stage.mayMoveIn) {
            await this.applyAction(
                this.createPlayerAction(Occupy, {
                    orders: ordersInGameOrder(this.gameState.units, stage.orders)
                })
            )
        }
    }

    async rideIn() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Occupation && stage.roadOrders) {
            await this.applyAction(
                this.createPlayerAction(Occupy, {
                    orders: ordersInGameOrder(this.gameState.units, stage.roadOrders)
                })
            )
        }
    }

    async holdGuns() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Occupation && stage.orders && stage.gunsMayStay) {
            await this.applyAction(
                this.createPlayerAction(Occupy, {
                    orders: ordersInGameOrder(this.gameState.units, stage.orders),
                    artilleryStays: true
                })
            )
        }
    }

    async counterAttack() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Counter && !stage.problem) {
            await this.applyAction(
                this.createPlayerAction(CounterAttack, {
                    unitIds: inGameOrder(this.gameState.units, stage.counterAttackers)
                })
            )
        }
    }

    async takeExcessLosses() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.ExcessLosses && stage.assigned === stage.amount) {
            await this.applyAction(
                this.createPlayerAction(AssignLosses, { allocation: stage.losses })
            )
        }
    }

    async regroup() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Regroup) {
            await this.applyAction(
                this.createPlayerAction(Regroup, { keep: keptByCommander(stage) })
            )
        }
    }

    async advance() {
        const stage = this.battleStage
        if (stage?.kind === StageKind.Advance && stage.advancing.length > 0) {
            await this.applyAction(
                this.createPlayerAction(Advance, {
                    unitIds: inGameOrder(this.gameState.units, stage.advancing),
                    commanderIds: commandersGoing(stage)
                })
            )
        }
    }

    openHistoryLine(line: HistoryLine, time: string) {
        const replay = this.replayOfLine(line, time)
        if (replay) {
            this.openedReplay = replay
        }
    }

    stepMoveReplay(step: -1 | 1) {
        const beside = step < 0 ? this.earlierReplay : this.laterReplay
        if (beside) {
            this.openedReplay = beside
        }
    }

    private replayOfLine(line: HistoryLine, time: string): MoveReplay | undefined {
        return moveReplayOf(this.history.visibleContext, line.actionId, { time, text: line.text })
    }

    /** The nearest line of the history before or after the one opened that has a picture to show. */
    private replayBeside(step: -1 | 1): MoveReplay | undefined {
        const lines = this.picturedLines
        const opened = lines.findIndex(({ line }) => line.actionId === this.moveReplay?.actionId)
        if (opened < 0) {
            return undefined
        }
        for (let at = opened + step; at >= 0 && at < lines.length; at += step) {
            const replay = this.replayOfLine(lines[at].line, lines[at].time)
            if (replay) {
                return replay
            }
        }
        return undefined
    }

    closeMoveReplay() {
        this.openedReplay = undefined
    }

    setDarkBorders(darkBorders: boolean) {
        this.preferences.set({ darkBorders })
    }

    setMovementTrailsShown(movementTrails: boolean) {
        this.preferences.set({ movementTrails })
    }

    setCapacitiesShown(localeCapacities: boolean) {
        this.preferences.set({ localeCapacities })
    }

    setActionPanelFolded(actionPanelFolded: boolean) {
        this.preferences.set({ actionPanelFolded })
    }

    setHistoryOrder(historyOrder: HistoryOrder) {
        this.preferences.set({ historyOrder })
    }

    async visitMoveReplay() {
        const replay = this.moveReplay
        this.openedReplay = undefined
        if (replay) {
            await this.history.goToActionIndex(replay.index)
        }
    }

    hasManualSelection(): boolean {
        if (this.isDeploying) {
            return hasManualSetupSelection(this.setup)
        }
        if (this.battleStage) {
            return hasManualBattleSelection(this.battle, this.battleStage.kind)
        }
        return this.isCommanding && hasManualCommandSelection(this.selection)
    }

    override async undo() {
        if (!this.hasManualSelection()) {
            this.keepSetupOfDeployToUndo()
            await super.undo()
        } else if (this.isDeploying) {
            this.setup = undoSetupSelection(this.setup)
        } else if (this.battleStage) {
            this.battle = undoBattleSelection(this.battle, this.battleStage.kind)
        } else {
            this.selection = undoCommandSelection(this.selection)
        }
    }

    resetAction() {
        this.concludedBattleSetAside = false
        this.spreadLocale = undefined
        this.wayUnderPointer = undefined
        this.selection = noCommandSelection()
        this.setup = noSetupSelection()
        this.setupFocus = undefined
        this.battle = emptyBattleSelections()
    }

    override beforeNewState(): void {
        this.resetAction()
    }

    private hasCommanded(group: PieceGroup): boolean {
        return !this.isViewingHistory && group.commander?.commandsThisTurn !== undefined
    }

    private commandableIds(group: PieceGroup): string[] {
        return group.units
            .filter((unit) => canStillMove(this.gameState, unit))
            .map((unit) => unit.id)
    }

    private choosableIds(group: PieceGroup): string[] {
        return group.units.filter((unit) => this.mayStillCommand(unit)).map((unit) => unit.id)
    }

    private ridesAlone(unit: ProjectedUnit): boolean {
        return this.riderIds.includes(unit.id) && unit.commanderId === undefined
    }

    private startingUnits(group: PieceGroup): string[] {
        return unitsPickedUpWith(pickedUpOf(this.selection), {
            movableIds: this.commandableIds(group),
            choosableIds: this.choosableIds(group),
            riderIds: group.key === this.marchGroupKey ? this.riderIds : [],
            isCorps: group.commander !== undefined
        })
    }

    private async takeStepOfTheWay(step: WayTarget) {
        const destination = this.destination
        const order = this.order
        assertExists(destination?.ways, 'A step of the way is offered for a place already chosen')
        assertExists(order, 'A way is chosen for an order')
        const selection = addWayStep(this.selection, step.key)
        const { settled } = traceWays(destination.ways, wayStepsOf(selection))
        if (settled) {
            await this.move(order, destination.position, settled)
        } else {
            this.stageCommand(selection)
        }
    }

    private async move(order: MoveOrder, to: Position, way?: Way) {
        this.stageCommand(noCommandSelection())
        await this.applyAction(
            this.createPlayerAction(Move, {
                order: {
                    ...order,
                    unitIds: inGameOrder(this.gameState.units, order.unitIds),
                    road: way?.road,
                    entryId: way?.entryId
                },
                to
            })
        )
    }

    toggleGuardUnit(unitId: string) {
        assert(
            this.guardUnitsToShow.includes(unitId),
            'Only Guard units that could announce the attack are offered'
        )
        this.stageCommand(
            unitId === this.guardUnitChosen
                ? withoutGuardUnit(this.selection)
                : setGuardUnit(this.selection, unitId)
        )
    }

    async declareThreat() {
        const threat = this.threatBeingDeclared
        assertExists(threat, 'A threat is declared once its approach is chosen')
        await this.threaten(threat.position.approach, this.guardUnitChosen)
    }

    private async chooseThreat(target: AttackTarget) {
        const playerId = this.myPlayerId
        assertExists(playerId, 'Threats are offered to a player')
        if (guardUnitsToAnnounce(this.gameState, playerId, target).length > 0) {
            this.stageCommand(setThreat(this.selection, target.position.approach))
        } else {
            await this.threaten(target.position.approach)
        }
    }

    private async threaten(approach: number, guardUnitId?: string) {
        if (this.busy || !this.validActionTypes.includes(ActionType.ThreatenAttack)) {
            return
        }
        const order = this.order
        const plan = order
            ? { kind: order.kind, unitIds: [...order.unitIds], continues: order.continues }
            : undefined
        this.stageCommand(noCommandSelection())
        await this.applyAction(
            this.createPlayerAction(ThreatenAttack, {
                approach,
                ...(guardUnitId ? { guardUnitId } : {}),
                ...(plan ? { plan } : {})
            })
        )
    }

    private openOnMap(group: PieceGroup, unitId: string) {
        const step = this.setupStep
        if (!step) {
            return
        }
        if (group.commander) {
            this.openSetupDestination({
                kind: DestinationKind.Corps,
                commanderId: group.commander.id
            })
        } else if (step.heldUnitId !== unitId) {
            this.stageSetup(this.setup, {
                open: seatOfUnitApart(step.setup, unitId),
                heldUnitId: unitId
            })
        }
    }

    private keepSetupOfDeployToUndo() {
        const action = this.undoableAction
        if (isDeployArmy(action)) {
            this.setupsTakenBack = {
                ...this.setupsTakenBack,
                [action.playerId]: setupOfDeployment(this.gameState.map, action.deployment)
            }
        }
    }

    private arrange(setup: ArmySetup, heldUnitId?: string) {
        const playerId = this.myPlayerId
        const step = this.setupStep
        if (step && playerId) {
            assert(
                fits(this.gameState, playerId, setup),
                'Only arrangements within the maximums are offered in set-up'
            )
            this.stageSetup(recordArrangement(this.setup, setup), { open: step.open, heldUnitId })
        }
    }

    // The shared session ignores actions while it settles one and then resets these selections, so nothing is staged meanwhile.
    private announcePickUp() {
        if (this.selectedGroup) {
            for (const listener of this.pickUpListeners) {
                listener()
            }
        }
    }

    private stageCommand(selection: CommandSelection) {
        if (!this.busy) {
            this.selection = selection
        }
    }

    private stageSetup(setup: SetupSelection, focus: SetupFocus) {
        if (!this.busy) {
            this.setup = setup
            this.setupFocus = focus
        }
    }

    private stageBattle(selections: Partial<BattleSelections>) {
        if (!this.busy) {
            this.battle = { ...this.battle, ...selections }
        }
    }
}
