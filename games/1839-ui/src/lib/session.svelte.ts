import {
    AnswerStation,
    AnswerTrain,
    Concede,
    ConcedeOutOfTurn,
    DecideNationalization,
    GiveTrain,
    GiveTrainOutOfTurn,
    MoveStation,
    PassKabinet,
    RequestKabinet,
    NationalizingState,
    PayFee,
    PlaceHome,
    PlacingHomesState,
    PrivateMajorShares1839,
    Redemption1839,
    ReturnDoubledStation,
    ReturningStationState,
    SellTreasuryShares,
    SwapStations,
    TakeLocal,
    TakingLocalState,
    TitleRules1839,
    canSwapStations,
    cityNodes,
    homePairs,
    isGovernmentStation,
    kabinetPositions,
    kabinetRequestCompanyIds,
    kabinetStations,
    marketInPhase1839,
    nationalizationDecision,
    nextConversion,
    pendingHome,
    privateMajorId1839,
    nrsForcedHome,
    requireState1839,
    stationReturn,
    swappableStations,
    trainGiftCompanyIds,
    treasurySales,
    treasuryShortfall,
    unparredLocalIds,
    type HydratedState1839,
    type State1839
} from '@tabletop/1839'
import {
    controllingOwner,
    placeReference,
    sameStationPosition,
    trainIdsOwnedBy,
    type PlacedStation,
    type ShareSaleDetails,
    type HexReservation,
    type StationPosition
} from '@tabletop/18xx'
import { assert, assertExists } from '@tabletop/common'
import type { GameSession, PresentedTransition } from '@tabletop/frontend-components'
import {
    HeldHomeHexes,
    SoldShareActions,
    StagedSelection,
    createEighteenXXSessionClass,
    singleChoice,
    type AwaitedDecision,
    type MapLocationChoice
} from '@tabletop/18xx-ui'
import { awaitedDecision1839 } from './awaitedDecision.js'
import { MapView1839 } from './mapView.js'
import { Presentation1839 } from './presentation.js'
import { createRouteWorker } from './routeWorker.js'

const BaseSession: ReturnType<
    typeof createEighteenXXSessionClass<typeof State1839, HydratedState1839>
> = createEighteenXXSessionClass<typeof State1839, HydratedState1839>(
    TitleRules1839,
    MapView1839,
    Presentation1839,
    createRouteWorker
)

export type StationChangeKind = 'swap' | 'kabinet'
type StationChangeStages = { kind: StationChangeKind; stationId: string; locationId: string }
type LocalStages = { companyId: string; locationId: string }

export class Session1839 extends BaseSession {
    /** The privates that come with a major's shares show that major's token (§4). */
    override privateCompanyTokens = $derived(
        Object.fromEntries(
            Object.keys(PrivateMajorShares1839).flatMap((privateId) => {
                const companyId = privateMajorId1839(this.gameState, privateId)
                return companyId ? [[privateId, this.mapView.stations[companyId]]] : []
            })
        )
    )
    /** The market of the phase, the pars no company may start at any more drawn plain (§13.1). */
    override get stockMarketChart() {
        return marketInPhase1839(this.gameState)
    }
    /** The legend names only the pars still on the market. */
    override readonly presentation: typeof Presentation1839 = $derived({
        ...Presentation1839,
        marketZones: Presentation1839.marketZones?.filter((zone) =>
            this.stockMarketChart.spaces.some((space) => space.color === zone.color)
        )
    })
    /** A swap or a Kabinet-Rochussen move being chosen, its hexes picked on the map. */
    private readonly stationChange = new StagedSelection<StationChangeStages>(
        ['kind', 'stationId', 'locationId'],
        'pop-stage'
    )
    /** The local a closed private becomes, and the first of its homes. */
    private readonly localChoice = new StagedSelection<LocalStages>(
        ['companyId', 'locationId'],
        'pop-stage'
    )
    private readonly homeHex = singleChoice<string>()
    private readonly giving = singleChoice<true>()
    private readonly conceding = singleChoice<true>()
    private readonly kabinetRequesting = singleChoice<true>()
    constructor(options: ConstructorParameters<typeof BaseSession>[0]) {
        super(options)
        for (const selection of [
            this.stationChange,
            this.localChoice,
            this.homeHex,
            this.giving,
            this.conceding,
            this.kabinetRequesting
        ])
            this.localSelections.register(selection, 'first')
    }
    private readonly deciding = $derived(this.isPlayable && !this.isViewingHistory)
    readonly canChooseAction = $derived(this.deciding && !this.busy && !this.updatingVisibleState)
    private can(type: string): boolean {
        return this.deciding && this.validActionTypes.includes(type)
    }
    private readonly title = $derived(requireState1839(this.gameState))

    readonly soldShares = new SoldShareActions<HydratedState1839>(this, Redemption1839)
    readonly stockPanels = this.titleStockPanels<'redeem'>([
        {
            id: 'redeem',
            label: 'Redeem',
            available: () => this.soldShares.poolOptions.length > 0
        }
    ])

    // The homes a company places as it first operates.
    readonly home = $derived(
        this.title.machineState === PlacingHomesState ? pendingHome(this.title) : undefined
    )
    readonly canPlaceHome = $derived(this.can('PlaceHome'))
    readonly homePositions = $derived.by((): StationPosition[] => {
        const positions = this.home?.positions ?? []
        const hex = this.homeHex.value('choice')
        return hex ? positions.filter(({ locationId }) => locationId === hex) : positions
    })
    /** Where a home would go, named by its hex, its city, and what stands there. */
    positionName(position: StationPosition): string {
        const { locationId, nodeId } = position
        const cities = cityNodes(this.title, locationId)
        const named = this.mapView.cityNames?.[locationId]?.[nodeId]
        const city =
            cities.length > 1
                ? (named ?? `city ${cities.findIndex((node) => node.id === nodeId) + 1}`)
                : undefined
        const government = this.title.stations.some(
            (station) =>
                isGovernmentStation(station) &&
                station.status === 'placed' &&
                sameStationPosition(station.position, position)
        )
        return [
            this.placeName(locationId),
            ...(city ? [`(${city})`] : []),
            ...(government ? ['in place of the government station'] : [])
        ].join(' ')
    }
    async placeHome(position: StationPosition): Promise<void> {
        const home = this.home
        assert(this.canPlaceHome && home, 'No home awaits this player')
        this.homeHex.clear()
        await this.applyAction(
            this.createPlayerAction(PlaceHome, { companyId: home.companyId, position })
        )
    }
    private pickHomeHex(locationId: string, nodeId?: string): void {
        const positions = (this.home?.positions ?? []).filter(
            (position) =>
                position.locationId === locationId && (!nodeId || position.nodeId === nodeId)
        )
        const [only] = positions
        if (only && positions.length === 1) void this.placeHome(only)
        else this.homeHex.choose('choice', locationId)
    }

    // Nationalization, one director after another.
    readonly nationalization = $derived(
        this.title.machineState === NationalizingState
            ? nationalizationDecision(this.title)
            : undefined
    )
    readonly canNationalize = $derived(this.can('DecideNationalization'))
    async decideNationalization(nationalize: boolean): Promise<void> {
        const decision = this.nationalization
        assert(this.canNationalize && decision, 'No company awaits this player’s decision')
        await this.applyAction(
            this.createPlayerAction(DecideNationalization, {
                companyId: decision.companyId,
                nationalize
            })
        )
    }

    // The local a closed yellow or brown private becomes.
    readonly conversion = $derived(
        this.title.machineState === TakingLocalState ? nextConversion(this.title) : undefined
    )
    readonly canTakeLocal = $derived(this.can('TakeLocal'))
    readonly unparredLocals = $derived(this.conversion ? unparredLocalIds(this.title) : [])
    readonly chosenLocal = $derived(
        this.canTakeLocal ? this.localChoice.value('companyId') : undefined
    )
    readonly firstLocalHome = $derived(
        this.canTakeLocal ? this.localChoice.value('locationId') : undefined
    )
    chooseLocal(companyId: string): void {
        assert(
            this.canTakeLocal && this.unparredLocals.includes(companyId),
            'Choose an unparred local'
        )
        this.localChoice.clear()
        this.localChoice.choose('companyId', companyId)
    }
    private readonly localHomeIds = $derived.by((): string[] => {
        if (!this.chosenLocal) return []
        const first = this.firstLocalHome
        const pairs = homePairs(this.title).filter((pair) => !first || pair.includes(first))
        return [...new Set(pairs.flat())].filter((id) => id !== first)
    })
    /** The homes taken with the local, held until the state that records them is published. */
    private readonly heldLocalHomes = new HeldHomeHexes()
    protected override titlePickedHomeHexes = $derived.by((): readonly HexReservation[] => {
        const companyId = this.chosenLocal
        const picked =
            companyId && this.firstLocalHome
                ? [{ companyId, locationId: this.firstLocalHome }]
                : this.heldLocalHomes.hexes
        const nrsHome = nrsForcedHome(this.title)
        return nrsHome ? [...picked, nrsHome] : picked
    })
    override beforeNewState(transition: PresentedTransition) {
        super.beforeNewState(transition)
        this.heldLocalHomes.release()
    }
    private async pickLocalHome(locationId: string): Promise<void> {
        const first = this.firstLocalHome
        if (!first) {
            this.localChoice.choose('locationId', locationId)
            return
        }
        const companyId = this.chosenLocal
        const conversion = this.conversion
        assert(companyId && conversion, 'A local is chosen before its homes')
        this.heldLocalHomes.hold(
            [first, locationId].map((home) => ({ companyId, locationId: home }))
        )
        this.localChoice.clear()
        await this.applyAction(
            this.createPlayerAction(TakeLocal, {
                privateId: conversion.privateId,
                companyId,
                homes: [first, locationId]
            })
        )
    }

    // Swapping stations, and the Kabinet-Rochussen's move.
    readonly canSwap = $derived(this.can('SwapStations'))
    readonly canMove = $derived(this.can('MoveStation'))
    readonly stationChangeKind = $derived.by((): StationChangeKind | undefined => {
        const kind = this.stationChange.value('kind')
        if (kind === 'swap') return this.canSwap ? kind : undefined
        return kind === 'kabinet' && this.canMove ? kind : undefined
    })
    private readonly operatingCompanyOfStep = $derived(this.title.stationStep?.companyId)
    chooseStationChange(kind: StationChangeKind): void {
        assert(kind === 'swap' ? this.canSwap : this.canMove, 'This change is not available')
        this.stationChange.clear()
        this.stationChange.choose('kind', kind)
    }
    /** The station chosen to swap or move, where one has been. */
    readonly changingStation = $derived.by((): PlacedStation | undefined => {
        const id = this.stationChangeKind ? this.stationChange.value('stationId') : undefined
        return id ? this.placedStation(id) : undefined
    })
    private placedStation(stationId: string): PlacedStation | undefined {
        const station = this.title.stations.find((entry) => entry.id === stationId)
        return station?.status === 'placed' ? station : undefined
    }
    /** The company's stations that could be swapped or moved now. */
    private readonly changeableStations = $derived.by((): PlacedStation[] => {
        const companyId = this.operatingCompanyOfStep
        if (!companyId || !this.stationChangeKind) return []
        if (this.stationChangeKind === 'kabinet') return kabinetStations(this.title, companyId)
        const others = swappableStations(this.title, companyId)
        return this.title.stations.flatMap((station) =>
            station.status === 'placed' &&
            station.companyId === companyId &&
            others.some((other) => canSwapStations(this.title, companyId, station.id, other.id))
                ? [station]
                : []
        )
    })
    /** The other companies' stations the chosen one may be swapped for. */
    readonly swapTargets = $derived.by((): PlacedStation[] => {
        const companyId = this.operatingCompanyOfStep
        const own = this.changingStation
        if (!companyId || !own || this.stationChangeKind !== 'swap') return []
        return swappableStations(this.title, companyId).filter((other) =>
            canSwapStations(this.title, companyId, own.id, other.id)
        )
    })
    /** Where the chosen station may move by the Kabinet-Rochussen. */
    readonly moveTargets = $derived.by((): StationPosition[] =>
        this.changingStation && this.stationChangeKind === 'kabinet'
            ? kabinetPositions(this.title, this.changingStation.id)
            : []
    )
    /** The targets in the hex picked on the map, where it holds several. */
    readonly pickedSwapTargets = $derived.by((): PlacedStation[] => {
        const hex = this.stationChange.value('locationId')
        return hex ? this.swapTargets.filter(({ position }) => position.locationId === hex) : []
    })
    readonly pickedMoveTargets = $derived.by((): StationPosition[] => {
        const hex = this.stationChange.value('locationId')
        return hex ? this.moveTargets.filter(({ locationId }) => locationId === hex) : []
    })
    /** Who must agree to the change being chosen, where it is another player. */
    agreesToSwap(station: PlacedStation): string | undefined {
        const director = controllingOwner(this.title, station.companyId)?.playerId
        return director === this.myPlayer?.id ? undefined : director
    }
    /** The company's director, who agrees to a move the Kabinet-Rochussen's owner makes. */
    readonly agreesToMove = $derived.by((): string | undefined => {
        const companyId = this.operatingCompanyOfStep
        const director = companyId ? controllingOwner(this.title, companyId) : undefined
        return director?.kind === 'player' && director.playerId !== this.myPlayer?.id
            ? director.playerId
            : undefined
    })
    private chooseChangingStation(locationId: string, nodeId?: string): void {
        const here = this.changeableStations.filter(
            ({ position }) =>
                position.locationId === locationId && (!nodeId || position.nodeId === nodeId)
        )
        const [station] = here
        assertExists(station, 'A station stands in the chosen hex')
        this.stationChange.choose('stationId', station.id)
    }
    private chooseSwapHex(locationId: string, nodeId?: string): void {
        const here = this.swapTargets.filter(
            ({ position }) =>
                position.locationId === locationId && (!nodeId || position.nodeId === nodeId)
        )
        const [only] = here
        if (only && here.length === 1) void this.swapWith(only)
        else this.stationChange.choose('locationId', locationId)
    }
    private chooseMoveHex(locationId: string, nodeId?: string): void {
        const here = this.moveTargets.filter(
            (position) =>
                position.locationId === locationId && (!nodeId || position.nodeId === nodeId)
        )
        const [only] = here
        if (only && here.length === 1) void this.moveTo(only)
        else this.stationChange.choose('locationId', locationId)
    }
    async swapWith(other: PlacedStation): Promise<void> {
        const companyId = this.operatingCompanyOfStep
        const own = this.changingStation
        assert(this.canSwap && companyId && own, 'A station is chosen before its swap')
        this.stationChange.clear()
        await this.applyAction(
            this.createPlayerAction(SwapStations, {
                companyId,
                stationId: own.id,
                otherStationId: other.id
            })
        )
    }
    async moveTo(position: StationPosition): Promise<void> {
        const companyId = this.operatingCompanyOfStep
        const own = this.changingStation
        assert(this.canMove && companyId && own, 'A station is chosen before its move')
        this.stationChange.clear()
        await this.applyAction(
            this.createPlayerAction(MoveStation, { companyId, stationId: own.id, position })
        )
    }

    // The Kabinet-Rochussen's owner asks ahead to act in another director's station step, play
    // pausing there for them once (§14.2.3.2.1).
    readonly canRequestKabinet = $derived(this.can('RequestKabinet'))
    /** The company whose next station step play pauses at for this player. */
    readonly kabinetRequestCompanyId = $derived(
        this.title.kabinetRequest?.playerId === this.myPlayer?.id
            ? this.title.kabinetRequest?.companyId
            : undefined
    )
    readonly kabinetRequestChoices = $derived(
        this.canRequestKabinet && this.myPlayer
            ? kabinetRequestCompanyIds(this.title, this.myPlayer.id).filter(
                  (companyId) => companyId !== this.kabinetRequestCompanyId
              )
            : []
    )
    readonly choosingKabinetRequest = $derived(
        this.canRequestKabinet && !!this.kabinetRequesting.value('choice')
    )
    chooseKabinetRequest(): void {
        assert(this.kabinetRequestChoices.length > 0, 'No company can be asked for')
        this.kabinetRequesting.choose('choice', true)
    }
    async requestKabinet(companyId?: string): Promise<void> {
        assert(this.canRequestKabinet, 'This player cannot ask for the Kabinet-Rochussen')
        this.kabinetRequesting.clear()
        await this.applyAction(
            this.createPlayerAction(RequestKabinet, {
                ...(companyId ? { companyId } : {}),
                outOfTurn: true,
                supersedable: true
            })
        )
    }
    /** Play paused for this player in another director's station step. */
    readonly canPassKabinet = $derived(this.can('PassKabinet'))
    async passKabinet(): Promise<void> {
        const companyId = this.operatingCompanyOfStep
        assert(this.canPassKabinet && companyId, 'Play is not paused for this player')
        this.stationChange.clear()
        await this.applyAction(this.createPlayerAction(PassKabinet, { companyId }))
    }
    readonly stationProposal = $derived(this.title.stationProposal)
    readonly canAnswerStation = $derived(this.can('AnswerStation'))
    async answerStation(accept: boolean): Promise<void> {
        assert(this.canAnswerStation, 'No proposal awaits this player')
        await this.applyAction(this.createPlayerAction(AnswerStation, { accept }))
    }
    /** The hexes a station proposal would change, the station's own first. */
    readonly proposalPlaces = $derived.by(() => {
        const proposal = this.stationProposal
        if (!proposal) return undefined
        const from = this.placedStation(proposal.stationId)
        const other =
            proposal.kind === 'swap' ? this.placedStation(proposal.otherStationId) : undefined
        const to = proposal.kind === 'swap' ? other?.position : proposal.position
        return from && to
            ? { from: from.position, to, otherCompanyId: other?.companyId }
            : undefined
    })

    // Two stations in one hex, one of which goes back.
    readonly doubled = $derived(
        this.title.machineState === ReturningStationState ? stationReturn(this.title) : undefined
    )
    readonly canReturnStation = $derived(this.can('ReturnDoubledStation'))
    stationName(stationId: string): string {
        const station = this.placedStation(stationId)
        assertExists(station, 'A doubled station is placed')
        return this.positionName(station.position)
    }
    async returnDoubled(stationId: string): Promise<void> {
        const pending = this.doubled
        assert(this.canReturnStation && pending, 'No station awaits this player')
        await this.applyAction(
            this.createPlayerAction(ReturnDoubledStation, {
                companyId: pending.companyId,
                stationId
            })
        )
    }

    // Diepenbrock's train, given at any time, on another's turn too (§14.2.3.2.2).
    readonly givesTrainOutOfTurn = $derived(this.can('GiveTrainOutOfTurn'))
    readonly giftCompanyIds = $derived(
        (this.can('GiveTrain') || this.givesTrainOutOfTurn) && this.myPlayer
            ? trainGiftCompanyIds(this.title, this.myPlayer.id)
            : []
    )
    readonly givingTrain = $derived(this.giftCompanyIds.length > 0 && !!this.giving.value('choice'))
    readonly givingTrainOutOfTurn = $derived(this.givingTrain && this.givesTrainOutOfTurn)
    chooseGift(): void {
        this.giving.choose('choice', true)
    }
    async giveTrain(companyId: string): Promise<void> {
        assert(this.giftCompanyIds.includes(companyId), 'This company cannot take the train')
        this.giving.clear()
        await this.applyAction(
            this.givesTrainOutOfTurn
                ? this.createPlayerAction(GiveTrainOutOfTurn, {
                      outOfTurn: true,
                      sequenced: true,
                      companyId
                  })
                : this.createPlayerAction(GiveTrain, { companyId })
        )
    }
    readonly trainGift = $derived(this.title.trainGift)
    readonly canAnswerTrain = $derived(this.can('AnswerTrain'))
    async answerTrain(accept: boolean): Promise<void> {
        assert(this.canAnswerTrain, 'No train awaits this player')
        await this.applyAction(this.createPlayerAction(AnswerTrain, { accept }))
    }
    trainsOf(companyId: string): number {
        return trainIdsOwnedBy(this.title, { kind: 'company', companyId }).length
    }

    // A company short of what it must pay.
    readonly fee = $derived(this.title.companyFee)
    readonly shortfall = $derived(treasuryShortfall(this.title))
    readonly treasurySales = $derived.by((): ShareSaleDetails[] =>
        this.can('SellTreasuryShares') ? treasurySales(this.title) : []
    )
    readonly canPayFee = $derived(this.can('PayFee'))
    async payFee(): Promise<void> {
        const fee = this.fee
        assert(this.canPayFee && fee, 'No fee awaits this player')
        await this.applyAction(this.createPlayerAction(PayFee, { companyId: fee.companyId }))
    }
    async sellTreasury(details: ShareSaleDetails): Promise<void> {
        const [sale] = details.sales
        assert(this.can('SellTreasuryShares'), 'No treasury shares can be sold now')
        await this.applyAction(
            this.createPlayerAction(SellTreasuryShares, {
                companyId: sale.companyId,
                shares: sale.shares,
                expectedProceeds: details.proceeds
            })
        )
    }

    // Leaving the game.
    // A player may leave the game at any time, on another's turn too (§9).
    private readonly concedesOutOfTurn = $derived(this.can('ConcedeOutOfTurn'))
    readonly canConcede = $derived(this.can('Concede') || this.concedesOutOfTurn)
    readonly confirmingConcession = $derived(this.canConcede && !!this.conceding.value('choice'))
    chooseConcession(): void {
        assert(this.canConcede, 'This player cannot leave the game now')
        this.conceding.choose('choice', true)
    }
    async concede(): Promise<void> {
        assert(this.canConcede, 'This player cannot leave the game now')
        this.conceding.clear()
        await this.applyAction(
            this.concedesOutOfTurn
                ? this.createPlayerAction(ConcedeOutOfTurn, { outOfTurn: true, sequenced: true })
                : this.createPlayerAction(Concede, {})
        )
    }

    /** Whether a decision of the title's own takes the action area from the family's steps. */
    readonly titleDecision = $derived(
        !!this.home ||
            !!this.nationalization ||
            !!this.conversion ||
            !!this.stationProposal ||
            !!this.doubled ||
            !!this.trainGift ||
            !!this.fee
    )

    protected override titleAwaitedDecision(state: HydratedState1839): AwaitedDecision | undefined {
        const names = {
            playerName: (id: string) => this.getPlayerName(id),
            companyName: (id: string) => this.historyCompanyName(id),
            place: placeReference,
            money: this.presentation.money
        }
        return this.soldShares.awaitedDecision(state, names) ?? awaitedDecision1839(state, names)
    }

    override get mapLocationChoice(): MapLocationChoice | undefined {
        if (this.canPlaceHome && this.home)
            return {
                locationIds: [...new Set(this.home.positions.map(({ locationId }) => locationId))],
                choose: (locationId, nodeId) => this.pickHomeHex(locationId, nodeId)
            }
        if (this.chosenLocal)
            return {
                locationIds: this.localHomeIds,
                choose: (locationId) => void this.pickLocalHome(locationId)
            }
        if (this.stationChangeKind && !this.changingStation)
            return {
                locationIds: [
                    ...new Set(this.changeableStations.map(({ position }) => position.locationId))
                ],
                choose: (locationId, nodeId) => this.chooseChangingStation(locationId, nodeId)
            }
        if (this.stationChangeKind === 'swap')
            return {
                locationIds: [
                    ...new Set(this.swapTargets.map(({ position }) => position.locationId))
                ],
                choose: (locationId, nodeId) => this.chooseSwapHex(locationId, nodeId)
            }
        if (this.stationChangeKind === 'kabinet')
            return {
                locationIds: [...new Set(this.moveTargets.map(({ locationId }) => locationId))],
                choose: (locationId, nodeId) => this.chooseMoveHex(locationId, nodeId)
            }
        return super.mapLocationChoice
    }
}

export function requireSession1839(
    session: GameSession<State1839, HydratedState1839>
): Session1839 {
    assert(session instanceof Session1839, '1839 requires its title session')
    return session
}
