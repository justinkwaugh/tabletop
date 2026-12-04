import { ActionSource, assert, assertExists, type HydratedAction } from '@tabletop/common'
import * as Type from 'typebox'
import type { ActionDefinition } from '../actions/actionDefinition.js'
import { systemAction, titleAction } from '../actions/titleAction.js'
import { reachRoutes } from '../construction/routeReach.js'
import { settleCashPayments } from '../finance/cashPayments.js'
import {
    controllingOwner,
    finiteCashOwnedBy,
    getCompany,
    presidentCertificate,
    presidentOf,
    sameOwner
} from '../finance/finance.js'
import type { FormationState } from '../company/companyState.js'
import type { HydratedEighteenXXState } from '../game/eighteenXXState.js'
import type { EighteenXXStateHandler } from '../game/eighteenXXTitleRules.js'
import type { RailwayMap } from '../map/map.js'
import { RailwayMapState } from '../map/mapState.js'
import { CompanyStationsOnly, companyStationCenters, homeStationId } from '../map/station.js'
import { nextOperatingCompany } from '../operating/operatingSet.js'
import { RouteNetwork } from '../routes/routeNetwork.js'
import { applyStationPlacement } from '../stations/stationPlacement.js'
import type { TileSet } from '../tiles/inventory.js'
import { trainsOwnedBy } from '../trains/train.js'
import type { TrainDepot } from '../trains/trainDepot.js'

/**
 * Foreign investors, as 1880: China's (§VII) and 1880 Romania's (§II.3.2, §VII.3.7): each player
 * takes one free after the private auction; it stands in its home from the start, lays a tile and
 * leases the train on sale each round, always withholding; a share of its owner's first company
 * is reserved on its charter; and once its network joins that company's, it merges.
 */

const Id = Type.String({ minLength: 1 })

/** The players choosing their foreign investors after the private auction. */
export const ChoosingInvestorsState = 'ChoosingInvestors'

/**
 * A foreign investor joined to its company's network, awaiting its owner's choice of where its
 * treasury goes, then the company's choice whether its station replaces the investor's: one
 * choice when the owner directs the company, else the director's after the owner's.
 */
export const InvestorMerger = Type.Object(
    {
        investorId: Id,
        companyId: Id,
        /** The company's director, choosing the station once the treasury is settled. */
        stationChooser: Type.Optional(Id)
    },
    { additionalProperties: false }
)
export type InvestorMerger = Type.Static<typeof InvestorMerger>

export const ForeignInvestorFields = {
    investorMerger: Type.Optional(InvestorMerger),
    /** The foreign investors a variant left out of the game at setup. */
    removedInvestorIds: Type.Optional(Type.Array(Id, { minItems: 1, uniqueItems: true }))
}
export type ForeignInvestorRecords = Type.Static<Type.TObject<typeof ForeignInvestorFields>>
export type ForeignInvestorState = HydratedEighteenXXState & ForeignInvestorRecords

export interface ForeignInvestor {
    id: string
    /** The location of the city its home station stands in from the start. */
    home: string
}

export interface ForeignInvestorRules {
    investors: readonly ForeignInvestor[]
    /** The companies whose shares an investor reserves: the title's majors. */
    majorIds: readonly string[]
    map: RailwayMap
    tileSet: TileSet
    depot: TrainDepot
    /** The bank pool of a major's shares on sale, whence its investor's share is reserved. */
    onSalePoolId: string
    /** Whether investors still operate: 1880's until the first 4-train, Romania's through B1. */
    active(state: { phaseId: string }): boolean
    /** The kind of train the bank sells now, which an investor leases. */
    trainOnSale(state: ForeignInvestorState): string
    /**
     * Other companies that lease the train on sale for each run as investors do, for as long as
     * they operate, such as 1880 Romania's Amira's companies (§XI.3).
     */
    alsoLeases?(state: ForeignInvestorState, companyId: string): boolean
}

/** The premium an investor's owner receives as it merges. */
export const ConnectionPremium = 50
/** What the investor's owner may take of its treasury instead of its company: a fifth. */
const OwnerShareOfTreasury = 5

/** The investor's owner's fifth of a treasury, at a merger or the game's end. */
export function ownerShareOfTreasury(treasury: number): number {
    return Math.floor(treasury / OwnerShareOfTreasury)
}

const investorOwner = (investorId: string) => ({ kind: 'company' as const, companyId: investorId })

const ChooseInvestorAction = titleAction('ChooseInvestor', { investorId: Id })
export const ChooseInvestor = ChooseInvestorAction.schema
export type ChooseInvestor = Type.Static<typeof ChooseInvestor>
export const isChooseInvestor = ChooseInvestorAction.is

const LeaseTrainAction = systemAction('LeaseTrain', {
    companyId: Id,
    metadata: Type.Optional(Type.Object({ trainId: Id }, { additionalProperties: false }))
})
export const LeaseTrain = LeaseTrainAction.schema
export const isLeaseTrain = LeaseTrainAction.is

const ReturnLeasedTrainAction = systemAction('ReturnLeasedTrain', { companyId: Id })
export const ReturnLeasedTrain = ReturnLeasedTrainAction.schema
export const isReturnLeasedTrain = ReturnLeasedTrainAction.is

const JoinInvestorAction = systemAction('JoinInvestor', {
    investorId: Id,
    metadata: Type.Optional(
        Type.Object({ companyId: Id, playerId: Id }, { additionalProperties: false })
    )
})
export const isJoinInvestor = JoinInvestorAction.is

const MergeInvestorAction = titleAction('MergeInvestor', {
    treasuryTo: Type.Union([Type.Literal('company'), Type.Literal('owner')]),
    replaceStation: Type.Boolean(),
    metadata: Type.Optional(
        Type.Object(
            {
                amount: Type.Integer({ minimum: 0 }),
                stationId: Type.Optional(Id),
                /** The company's director, left to choose the station. */
                stationChooser: Type.Optional(Id)
            },
            { additionalProperties: false }
        )
    )
})
export const MergeInvestor = MergeInvestorAction.schema
export type MergeInvestor = Type.Static<typeof MergeInvestor>
export const isMergeInvestor = MergeInvestorAction.is

const ReplaceInvestorStationAction = titleAction('ReplaceInvestorStation', {
    replaceStation: Type.Boolean(),
    metadata: Type.Optional(
        Type.Object(
            { investorId: Id, companyId: Id, stationId: Type.Optional(Id) },
            { additionalProperties: false }
        )
    )
})
export const ReplaceInvestorStation = ReplaceInvestorStationAction.schema
export const isReplaceInvestorStation = ReplaceInvestorStationAction.is

/** The investors, their actions and the handlers that wire them into a title's operating rounds. */
export interface ForeignInvestors<S extends ForeignInvestorState> {
    rules: ForeignInvestorRules
    isInvestor(companyId: string): boolean
    /** The investor a player chose, if they hold one still in play. */
    playerInvestor(state: S, playerId: string): string | undefined
    /** The major whose reserved share sits on the investor's charter. */
    associatedCompany(state: S, investorId: string): string | undefined
    investorChoiceDone(state: S): boolean
    investorChooser(state: S): string | undefined
    /** The investors the game is played with, in number order: all but any left out at setup. */
    investorsInGame(state: Pick<S, 'removedInvestorIds'>): string[]
    unchosenInvestors(state: S): string[]
    /** Foreign investors still in play, in number order. */
    investorsInPlay(state: Pick<FormationState, 'companies'>): string[]
    /** Puts a share of the player's first company on their investor's charter, once. */
    reserveInvestorShare(state: FormationState, companyId: string): void
    joinedNetworks(state: S, investorId: string, companyId: string): boolean
    mergerReplaces(state: S, merger: InvestorMerger): boolean
    ownerDirectsMerger(state: S, merger: InvestorMerger): boolean
    replacementStation(state: S, companyId: string): string | undefined
    leaseDue(state: S): { companyId: string } | undefined
    returnDue(state: S): { companyId: string } | undefined
    /** The players' investor choice, a title machine state. */
    ChoosingInvestorsHandler: EighteenXXStateHandler<S>
    /** After the private auction, the investors are chosen before the share round. */
    choosesInvestors(handler: EighteenXXStateHandler<S>): EighteenXXStateHandler<S>
    /** Between companies, an investor joined to its company merges. */
    mergesInvestors(handler: EighteenXXStateHandler<S>): EighteenXXStateHandler<S>
    actions: ActionDefinition[]
}

export function foreignInvestors<S extends ForeignInvestorState>(
    rules: ForeignInvestorRules
): ForeignInvestors<S> {
    const investorIds = rules.investors.map((investor) => investor.id)
    const isInvestor = (companyId: string) => investorIds.includes(companyId)
    /**
     * Where the investor's home station stands: its reservation, which a variant's board may
     * have moved, or the city its charter names.
     */
    const investorHome = (state: S, investorId: string) => {
        const reservation = state.stationReservations.find(
            (entry) => entry.companyId === investorId
        )
        if (reservation) return { locationId: reservation.locationId, nodeId: reservation.nodeId }
        const investor = rules.investors.find((entry) => entry.id === investorId)
        assertExists(investor, `Unknown foreign investor ${investorId}`)
        return { locationId: investor.home, nodeId: 'city' }
    }

    function playerInvestor(state: S, playerId: string): string | undefined {
        return investorIds.find((id) => {
            const certificate = presidentCertificate(state, id)
            return (
                !getCompany(state, id).closed &&
                certificate?.owner.kind === 'player' &&
                certificate.owner.playerId === playerId
            )
        })
    }

    function associatedCompany(state: S, investorId: string): string | undefined {
        return state.certificates.find(
            (certificate) =>
                certificate.owner.kind === 'company' &&
                certificate.owner.companyId === investorId &&
                certificate.kind === 'share'
        )?.companyId
    }

    function investorsInPlay(state: Pick<FormationState, 'companies'>): string[] {
        return investorIds.filter((id) => {
            const company = getCompany(state, id)
            return company.floated && !company.closed
        })
    }

    /**
     * As a player starts their first company, a share of it goes onto their foreign investor's
     * charter, reserved for them, from the shares on sale.
     */
    function reserveInvestorShare(state: FormationState, companyId: string): void {
        const president = presidentOf(state, companyId)
        if (president?.kind !== 'player') return
        const investorId = investorIds.find((id) => {
            const certificate = presidentCertificate(state, id)
            return (
                certificate?.owner.kind === 'player' &&
                certificate.owner.playerId === president.playerId &&
                !getCompany(state, id).closed
            )
        })
        if (!investorId) return
        if (
            state.certificates.some((certificate) =>
                sameOwner(certificate.owner, investorOwner(investorId))
            )
        )
            return
        const share = state.certificates
            .filter(
                (certificate) =>
                    certificate.kind === 'share' &&
                    certificate.companyId === companyId &&
                    certificate.owner.kind === 'bank' &&
                    certificate.poolId === rules.onSalePoolId
            )
            .at(-1)
        assertExists(share, 'A share remains on sale for the investor')
        share.owner = investorOwner(investorId)
        delete share.poolId
    }

    // Choosing investors.

    function holdsInvestor(state: S, playerId: string): boolean {
        return investorIds.some((id) => controllingOwner(state, id)?.playerId === playerId)
    }

    /** Each investor is held by a player or out of the game, as it stays once merged. */
    function investorChoiceDone(state: S): boolean {
        return investorIds.every(
            (id) =>
                getCompany(state, id).closed ||
                presidentCertificate(state, id)?.owner.kind === 'player'
        )
    }

    function investorChooser(state: S): string | undefined {
        return state.machineState === ChoosingInvestorsState && !investorChoiceDone(state)
            ? state.turnManager.currentTurn()?.playerId
            : undefined
    }

    function investorsInGame(state: Pick<S, 'removedInvestorIds'>): string[] {
        return investorIds.filter((id) => !state.removedInvestorIds?.includes(id))
    }

    function unchosenInvestors(state: S): string[] {
        return investorIds.filter(
            (id) =>
                !getCompany(state, id).closed &&
                presidentCertificate(state, id)?.owner.kind === 'bank'
        )
    }

    function removeUnchosenInvestors(state: S): void {
        const removedIds = unchosenInvestors(state)
        for (const id of removedIds) getCompany(state, id).closed = true
        state.stationReservations = state.stationReservations.filter(
            (reservation) => !removedIds.includes(reservation.companyId)
        )
    }

    /**
     * A player takes a foreign investor, free; it stands in its home at once. A player already
     * directing a company places a share of it on the investor. The investors left over leave the
     * game.
     */
    class HydratedChooseInvestor extends ChooseInvestorAction.Base {
        declare playerId: string
        declare investorId: string
        isValid(state: S): boolean {
            return (
                this.source === ActionSource.User &&
                investorChooser(state) === this.playerId &&
                unchosenInvestors(state).includes(this.investorId)
            )
        }
        apply(state: S): void {
            assert(this.isValid(state), 'This investor cannot be chosen')
            const certificate = presidentCertificate(state, this.investorId)
            assertExists(certificate, 'An investor is held by its certificate')
            certificate.owner = { kind: 'player', playerId: this.playerId }
            delete certificate.poolId
            const investor = getCompany(state, this.investorId)
            investor.started = true
            investor.floated = true
            applyStationPlacement(
                state,
                {
                    companyId: this.investorId,
                    stationId: homeStationId(this.investorId),
                    position: { ...investorHome(state, this.investorId), slot: 0 },
                    cost: 0
                },
                CompanyStationsOnly
            )
            for (const companyId of rules.majorIds)
                if (controllingOwner(state, companyId)?.playerId === this.playerId)
                    reserveInvestorShare(state, companyId)
            // Each player chooses in a turn of their own, in seat order; then the share round's
            // first turn begins.
            state.turnManager.endTurn(state.actionCount)
            const next = state.turnManager.turnOrder.find(
                (playerId) => !holdsInvestor(state, playerId)
            )
            if (!next) removeUnchosenInvestors(state)
            const playerId = next ?? state.turnManager.turnOrder[0]
            state.turnManager.startTurn(playerId, state.actionCount + 1)
            state.activePlayerIds = [playerId]
        }
    }

    const ChoosingInvestorsHandler: EighteenXXStateHandler<S> = {
        isValidAction: (action, context) =>
            action instanceof HydratedChooseInvestor && action.isValid(context.gameState),
        validActionsForPlayer: (playerId, context) =>
            investorChooser(context.gameState) === playerId ? [ChooseInvestorAction.type] : [],
        enter(context) {
            const chooser = investorChooser(context.gameState)
            if (chooser) context.gameState.activePlayerIds = [chooser]
        },
        onAction: (_action, context) =>
            investorChoiceDone(context.gameState) ? 'StockRound' : ChoosingInvestorsState
    }

    function choosesInvestors(handler: EighteenXXStateHandler<S>): EighteenXXStateHandler<S> {
        return {
            isValidAction: (action, context) => handler.isValidAction(action, context),
            validActionsForPlayer: (playerId, context) =>
                handler.validActionsForPlayer(playerId, context),
            enter: (context) => handler.enter(context),
            onAction(action, context) {
                const next = handler.onAction(action, context)
                return next === 'StockRound' && !investorChoiceDone(context.gameState)
                    ? ChoosingInvestorsState
                    : next
            }
        }
    }

    // Leasing.

    /** Whether the company leases its train for this run. */
    const leases = (state: S, companyId: string) =>
        (isInvestor(companyId) && rules.active(state)) || !!rules.alsoLeases?.(state, companyId)

    function leaseDue(state: S): { companyId: string } | undefined {
        const companyId = nextOperatingCompany(state)
        if (!companyId || !leases(state, companyId)) return undefined
        return trainsOwnedBy(state, { kind: 'company', companyId }).length
            ? undefined
            : { companyId }
    }

    /** A foreign investor leases the train on sale for its run; it stays the bank's. */
    class HydratedLeaseTrain extends LeaseTrainAction.Base {
        declare companyId: string
        declare metadata?: { trainId: string }
        apply(state: S): void {
            assert(leaseDue(state)?.companyId === this.companyId, 'No lease is due')
            const definitionId = rules.trainOnSale(state)
            const train = rules.depot.nextTrain(state.trainInventory, definitionId)
            assertExists(train, 'The bank leases the train on sale')
            rules.depot.purchase(state.trainInventory, train.id, definitionId, {
                kind: 'company',
                companyId: this.companyId
            })
            this.metadata = { trainId: train.id }
        }
    }

    function returnDue(state: S): { companyId: string } | undefined {
        const companyId = nextOperatingCompany(state)
        if (!companyId || !(isInvestor(companyId) || rules.alsoLeases?.(state, companyId)))
            return undefined
        return trainsOwnedBy(state, { kind: 'company', companyId }).length
            ? { companyId }
            : undefined
    }

    /** The leased train goes back to the bank once the investor has run it. */
    class HydratedReturnLeasedTrain extends ReturnLeasedTrainAction.Base {
        declare companyId: string
        apply(state: S): void {
            assert(returnDue(state)?.companyId === this.companyId, 'No leased train to return')
            for (const train of trainsOwnedBy(state, {
                kind: 'company',
                companyId: this.companyId
            }))
                rules.depot.returnToDepot(state.trainInventory, train.id)
        }
    }

    // Merging.

    /**
     * Whether a train could run, never reversing, from the investor's home to a station of its
     * company, other companies' stations no obstacle (1880 R14; Romania §VII.3.7).
     */
    function joinedNetworks(state: S, investorId: string, companyId: string): boolean {
        const targets = companyStationCenters(state, companyId)
        if (!targets.length) return false
        const board = new RailwayMapState(rules.map, rules.tileSet, state.tileInventory)
        const network = new RouteNetwork(board)
        const home = companyStationCenters(state, investorId)
        let joined = false
        reachRoutes(
            board,
            (locationId) => network.face(locationId),
            home,
            () => false,
            {
                reached(locationId, endpoint) {
                    if (
                        endpoint.kind === 'node' &&
                        targets.some(
                            (center) =>
                                center.locationId === locationId &&
                                center.nodeId === endpoint.nodeId
                        )
                    )
                        joined = true
                }
            }
        )
        return joined
    }

    /** The investor whose turn just ended, if its network now joins its company's. */
    function mergerDue(state: S): { investorId: string } | undefined {
        if (state.investorMerger) return undefined
        const investorId = state.operatingSet?.completedCompanyIds.at(-1)
        if (!investorId || !isInvestor(investorId) || getCompany(state, investorId).closed)
            return undefined
        const companyId = associatedCompany(state, investorId)
        return companyId && joinedNetworks(state, investorId, companyId)
            ? { investorId }
            : undefined
    }

    /**
     * The investor's network joins its company's: its owner receives the reserved share and the
     * premium, then chooses where its treasury goes.
     */
    class HydratedJoinInvestor extends JoinInvestorAction.Base {
        declare investorId: string
        declare metadata?: { companyId: string; playerId: string }
        apply(state: S): void {
            assert(mergerDue(state)?.investorId === this.investorId, 'No merger is due')
            const companyId = associatedCompany(state, this.investorId)
            const owner = controllingOwner(state, this.investorId)
            assertExists(companyId, 'A merging investor has its company')
            assertExists(owner, 'A merging investor has its owner')
            const share = state.certificates.find(
                (certificate) =>
                    certificate.owner.kind === 'company' &&
                    certificate.owner.companyId === this.investorId
            )
            assertExists(share, 'A merging investor holds its share')
            share.owner = { kind: 'player', playerId: owner.playerId }
            settleCashPayments(state, [
                {
                    from: { kind: 'bank' },
                    to: { kind: 'player', playerId: owner.playerId },
                    amount: ConnectionPremium
                }
            ])
            state.investorMerger = { investorId: this.investorId, companyId }
            state.activePlayerIds = [owner.playerId]
            this.metadata = { companyId, playerId: owner.playerId }
        }
    }

    function replacementStation(state: S, companyId: string): string | undefined {
        return state.stations.find(
            (station) => station.companyId === companyId && station.status === 'available'
        )?.id
    }

    function mergerReplaces(state: S, merger: InvestorMerger): boolean {
        const home = state.stations.find(
            (station) => station.id === homeStationId(merger.investorId)
        )
        return home?.status === 'placed' && !!replacementStation(state, merger.companyId)
    }

    function ownerDirectsMerger(state: S, merger: InvestorMerger): boolean {
        return (
            controllingOwner(state, merger.investorId)?.playerId ===
            controllingOwner(state, merger.companyId)?.playerId
        )
    }

    /**
     * The company's station replaces the investor's, or not; the investor's station leaves the
     * map either way, and the investor leaves the game. Returns the replacing station.
     */
    function completeMerger(
        state: S,
        merger: InvestorMerger,
        replaceStation: boolean
    ): string | undefined {
        const { investorId, companyId } = merger
        const home = state.stations.find((station) => station.id === homeStationId(investorId))
        const stationId = replaceStation ? replacementStation(state, companyId) : undefined
        state.stations = state.stations.flatMap((station) => {
            if (station.id === home?.id) return []
            if (station.id === stationId && home?.status === 'placed')
                return [
                    {
                        id: station.id,
                        companyId,
                        status: 'placed' as const,
                        position: { ...home.position }
                    }
                ]
            return [station]
        })
        const certificate = presidentCertificate(state, investorId)
        if (certificate) certificate.owner = { kind: 'bank' }
        getCompany(state, investorId).closed = true
        delete state.investorMerger
        return stationId
    }

    /**
     * Its owner sends the investor's treasury to the company, or takes a fifth of it, the rest
     * going to the bank. An owner directing the company also chooses whether its cheapest station
     * replaces the investor's, free, and the investor leaves the game; otherwise the company's
     * director then chooses.
     */
    class HydratedMergeInvestor extends MergeInvestorAction.Base {
        declare playerId: string
        declare treasuryTo: MergeInvestor['treasuryTo']
        declare replaceStation: boolean
        declare metadata?: MergeInvestor['metadata']
        isValid(state: S): boolean {
            const merger = state.investorMerger
            return (
                this.source === ActionSource.User &&
                !!merger &&
                !merger.stationChooser &&
                controllingOwner(state, merger.investorId)?.playerId === this.playerId &&
                (!this.replaceStation ||
                    (ownerDirectsMerger(state, merger) && mergerReplaces(state, merger)))
            )
        }
        apply(state: S): void {
            assert(this.isValid(state), 'This merger choice is not available')
            const merger = state.investorMerger
            assertExists(merger, 'A merger is pending')
            const { investorId, companyId } = merger
            const treasury = finiteCashOwnedBy(state, { kind: 'company', companyId: investorId })
            const amount = this.treasuryTo === 'company' ? treasury : ownerShareOfTreasury(treasury)
            const owner = { kind: 'player' as const, playerId: this.playerId }
            settleCashPayments(state, [
                ...(amount
                    ? [
                          {
                              from: { kind: 'company' as const, companyId: investorId },
                              to:
                                  this.treasuryTo === 'company'
                                      ? { kind: 'company' as const, companyId }
                                      : owner,
                              amount
                          }
                      ]
                    : []),
                ...(treasury - amount
                    ? [
                          {
                              from: { kind: 'company' as const, companyId: investorId },
                              to: { kind: 'bank' as const },
                              amount: treasury - amount
                          }
                      ]
                    : [])
            ])
            if (!ownerDirectsMerger(state, merger) && mergerReplaces(state, merger)) {
                const director = controllingOwner(state, companyId)
                assertExists(director, 'A merging investor’s company has its director')
                merger.stationChooser = director.playerId
                state.activePlayerIds = [director.playerId]
                this.metadata = { amount, stationChooser: director.playerId }
                return
            }
            const stationId = completeMerger(state, merger, this.replaceStation)
            this.metadata = { amount, ...(stationId ? { stationId } : {}) }
        }
    }

    /**
     * The director of the investor's company, another player than its owner, chooses whether the
     * company's cheapest station replaces the investor's, free; the investor then leaves.
     */
    class HydratedReplaceInvestorStation extends ReplaceInvestorStationAction.Base {
        declare playerId: string
        declare replaceStation: boolean
        declare metadata?: { investorId: string; companyId: string; stationId?: string }
        isValid(state: S): boolean {
            const merger = state.investorMerger
            return (
                this.source === ActionSource.User &&
                !!merger &&
                merger.stationChooser === this.playerId &&
                (!this.replaceStation || mergerReplaces(state, merger))
            )
        }
        apply(state: S): void {
            assert(this.isValid(state), 'This station choice is not available')
            const merger = state.investorMerger
            assertExists(merger, 'A merger is pending')
            const { investorId, companyId } = merger
            const stationId = completeMerger(state, merger, this.replaceStation)
            this.metadata = { investorId, companyId, ...(stationId ? { stationId } : {}) }
        }
    }

    const isMergerAction = (action: HydratedAction) =>
        action instanceof HydratedJoinInvestor ||
        action instanceof HydratedMergeInvestor ||
        action instanceof HydratedReplaceInvestorStation

    function mergesInvestors(handler: EighteenXXStateHandler<S>): EighteenXXStateHandler<S> {
        return {
            isValidAction(action, context) {
                const state = context.gameState
                if (action instanceof HydratedJoinInvestor)
                    return action.source === ActionSource.System && !!mergerDue(state)
                if (action instanceof HydratedMergeInvestor) return action.isValid(state)
                if (action instanceof HydratedReplaceInvestorStation) return action.isValid(state)
                if (state.investorMerger || mergerDue(state)) return false
                return handler.isValidAction(action, context)
            },
            validActionsForPlayer(playerId, context) {
                const state = context.gameState
                if (mergerDue(state)) return []
                const merger = state.investorMerger
                if (merger?.stationChooser)
                    return merger.stationChooser === playerId
                        ? [ReplaceInvestorStationAction.type]
                        : []
                if (merger)
                    return controllingOwner(state, merger.investorId)?.playerId === playerId
                        ? [MergeInvestorAction.type]
                        : []
                return handler.validActionsForPlayer(playerId, context)
            },
            enter(context) {
                const due = mergerDue(context.gameState)
                if (due) context.addSystemAction(JoinInvestorAction.schema, due)
                else if (!context.gameState.investorMerger) handler.enter(context)
            },
            onAction(action, context) {
                if (isMergerAction(action)) return context.gameState.machineState
                return handler.onAction(action, context)
            }
        }
    }

    return {
        rules,
        isInvestor,
        playerInvestor,
        associatedCompany,
        investorChoiceDone,
        investorChooser,
        investorsInGame,
        unchosenInvestors,
        investorsInPlay,
        reserveInvestorShare,
        joinedNetworks,
        mergerReplaces,
        ownerDirectsMerger,
        replacementStation,
        leaseDue,
        returnDue,
        ChoosingInvestorsHandler,
        choosesInvestors,
        mergesInvestors,
        actions: [
            ChooseInvestorAction.define((action) => new HydratedChooseInvestor(action)),
            LeaseTrainAction.define((action) => new HydratedLeaseTrain(action)),
            ReturnLeasedTrainAction.define((action) => new HydratedReturnLeasedTrain(action)),
            JoinInvestorAction.define((action) => new HydratedJoinInvestor(action)),
            MergeInvestorAction.define((action) => new HydratedMergeInvestor(action)),
            ReplaceInvestorStationAction.define(
                (action) => new HydratedReplaceInvestorStation(action)
            )
        ]
    }
}
