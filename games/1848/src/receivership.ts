import { ActionSource, assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    CashPayment,
    CompanyClosure,
    closeCorporationSchema,
    closeShareCompany,
    exportDepotTrains,
    finiteCashOwnedBy,
    getCompany,
    playerLoan,
    presidentOf,
    privateOwner,
    sameOwner,
    settleCashPayments,
    sharesOwned,
    systemEvent,
    takePlayerLoan,
    TrainExport,
    type CashCrisisRules,
    type InsolvencyRules,
    type Owner,
    type PlayerLoanRules,
    type TrainRules,
    type ZeroPriceClosureRules
} from '@tabletop/18xx'
import { BankOfEnglandId1848, TasmanianRailwaysId } from './companies.js'
import { tasmaniaPlacer } from './operating.js'
import { requireState1848, type HydratedState1848 } from './state.js'
import { Charters1848, ShareTrading1848, StockRules1848 } from './stock.js'
import { Market1848 } from './stockMarket.js'
import { TrainDepot1848 } from './trains.js'

/** The second and fifth receiverships each export a permanent train (§5.4.4). */
const ExportingReceiverships: readonly number[] = [2, 5]
/** The permanent trains, cheapest first, one of which an export takes (§5.4.4). */
const PermanentTrainIds: readonly string[] = ['5', '6', '8']

export const ReceivershipClosure1848 = Type.Object(
    {
        ...CompanyClosure.properties,
        /** What each other player received for their shares at the par price (§5.5.2). */
        compensation: Type.Array(CashPayment),
        /** What the director owes for compensation the company could not pay (§5.5.3). */
        owed: Type.Optional(Type.Integer({ minimum: 1 })),
        /** The stations turned over to the Bank of England (§5.5.5). */
        bankStationIds: Type.Array(Type.String()),
        /** Whether this receivership owes the export of a permanent train (§5.4.4). */
        exportOwed: Type.Optional(Type.Literal(true))
    },
    { additionalProperties: false }
)
export type ReceivershipClosure1848 = Type.Static<typeof ReceivershipClosure1848>

/** The receivership closure Action this title records. */
export const CloseCorporation1848 = closeCorporationSchema(ReceivershipClosure1848.properties)
const CloseCorporation1848Validator = Compile(CloseCorporation1848)
export function isCloseCorporation1848(
    action: unknown
): action is Type.Static<typeof CloseCorporation1848> {
    return CloseCorporation1848Validator.Check(action)
}

/**
 * Compensation at par for every other player's shares: the company pays what it can, its
 * director what it cannot from their own cash, and the bank the rest, which the director then
 * owes it, raising it by selling shares (§5.5.2–5.5.3).
 */
function compensation(
    state: HydratedState1848,
    companyId: string,
    directorId: string | undefined
): { payments: CashPayment[]; owed: number } {
    const par = getCompany(state, companyId).parPrice
    assertExists(par, 'A company in receivership has a par price')
    const company = { kind: 'company' as const, companyId }
    const director = directorId ? { kind: 'player' as const, playerId: directorId } : undefined
    const funds: { from: Owner; left: number }[] = [
        { from: company, left: finiteCashOwnedBy(state, company) },
        ...(director ? [{ from: director, left: finiteCashOwnedBy(state, director) }] : [])
    ]
    let owed = 0
    const payments = state.turnManager.turnOrder.flatMap((playerId): CashPayment[] => {
        if (playerId === directorId) return []
        const to = { kind: 'player' as const, playerId }
        let due = sharesOwned(state, companyId, to) * par
        const paid: CashPayment[] = []
        for (const fund of funds) {
            const amount = Math.min(due, fund.left)
            if (!amount) continue
            fund.left -= amount
            due -= amount
            paid.push({ from: fund.from, to, amount })
        }
        if (!due) return paid
        owed += due
        return [...paid, { from: { kind: 'bank' as const }, to, amount: due }]
    })
    return { payments, owed }
}

/**
 * The Bank of England takes over a company at the market's left column: it pays its other
 * shareholders, its stations become the BoE's, and its trains and papers leave the game (§5.5).
 */
function enterReceivership(stateObject: object, companyId: string): ReceivershipClosure1848 {
    const state = requireState1848(stateObject)
    const president = presidentOf(state, companyId)
    const directorId = president?.kind === 'player' ? president.playerId : undefined
    // The director of a company holding the Tasmania tile lays it at once (Orgler, 2011).
    const tasmaniaOwner = privateOwner(state, TasmanianRailwaysId)
    const tasmaniaPlacerId =
        tasmaniaOwner && sameOwner(tasmaniaOwner, { kind: 'company', companyId })
            ? tasmaniaPlacer(state)
            : undefined
    const { payments, owed } = compensation(state, companyId, directorId)
    settleCashPayments(state, payments)
    const bankStationIds = state.stations
        .filter((station) => station.companyId === companyId && station.status === 'placed')
        .map((station) => station.id)
    state.stations = state.stations.map((station) =>
        bankStationIds.includes(station.id)
            ? { ...station, companyId: BankOfEnglandId1848 }
            : station
    )
    const closure = closeShareCompany(state, companyId, 'removed')
    state.receiverships.push({
        companyId,
        ...(directorId ? { formerDirectorId: directorId } : {})
    })
    const exportOwed = ExportingReceiverships.includes(state.receiverships.length)
    if (exportOwed) state.trainExportsOwed = (state.trainExportsOwed ?? 0) + 1
    if (tasmaniaPlacerId) state.tasmaniaPlacerId = tasmaniaPlacerId
    return {
        ...closure,
        compensation: payments,
        ...(owed && directorId ? { owed } : {}),
        bankStationIds,
        ...(exportOwed ? { exportOwed: true } : {})
    }
}

export const ZeroPriceClosure1848: ZeroPriceClosureRules<typeof ReceivershipClosure1848> = {
    market: Market1848,
    closure: {
        schema: ReceivershipClosure1848,
        close: enterReceivership,
        debts: (closure) =>
            closure.owed && closure.president?.kind === 'player'
                ? [
                      {
                          playerId: closure.president.playerId,
                          amount: closure.owed,
                          companyId: closure.companyId
                      }
                  ]
                : []
    }
}

/** A director's loan from the bank for compensation they could not raise, free of interest. */
export const PlayerLoanRules1848: PlayerLoanRules = { interest: () => 0, repaidTo: 'bank' }

/**
 * Once every sale that keeps the directorships is made, the director borrows the rest of the
 * compensation from the bank (§5.5.3).
 */
const BorrowedCompensation = Type.Object(
    { borrowed: Type.Integer({ minimum: 1 }) },
    { additionalProperties: false }
)

const InsolvencyRules1848: InsolvencyRules<typeof BorrowedCompensation> = {
    schema: BorrowedCompensation,
    choices: () => [],
    fail(stateObject, bankruptcy) {
        const state = requireState1848(stateObject)
        takePlayerLoan(state, PlayerLoanRules1848, bankruptcy.playerId, bankruptcy.shortfall)
        return { borrowed: bankruptcy.shortfall }
    }
}

export const CashCrisisRules1848: CashCrisisRules = {
    market: Market1848,
    charters: Charters1848,
    presidencyCandidates: StockRules1848.presidencyCandidates,
    presidentless: StockRules1848.presidentless,
    saleTerms: ShareTrading1848.crisisSaleTerms,
    insolvency: InsolvencyRules1848
}

const SettleReceivershipAction = systemEvent('SettleReceivership', {
    metadata: Type.Optional(
        Type.Object({ export: Type.Optional(TrainExport) }, { additionalProperties: false })
    )
})
export const SettleReceivership = SettleReceivershipAction.schema
export const isSettleReceivership = SettleReceivershipAction.is

/** Whether a receivership's consequences still wait to be played before the round goes on. */
export function receivershipUnsettled(stateObject: object): boolean {
    const state = requireState1848(stateObject)
    return !!state.trainExportsOwed || !!state.tasmaniaPlacerId
}

/**
 * At the second and fifth receiverships the cheapest permanent train left in the bank leaves the
 * game as though bought, starting its phase and any skipped (§5.4.4; GMT ruling, 2022); a
 * Tasmania tile its company held is then placed.
 */
export class HydratedSettleReceivership extends SettleReceivershipAction.Base {
    declare metadata?: Type.Static<typeof SettleReceivership>['metadata']
    readonly #trainRules: TrainRules
    constructor(data: Type.Static<typeof SettleReceivership>, trainRules: TrainRules) {
        super(data)
        this.#trainRules = trainRules
    }
    apply(stateObject: object): void {
        const state = requireState1848(stateObject)
        assert(
            this.source === ActionSource.System && receivershipUnsettled(state),
            'No receivership waits to be settled'
        )
        if (!state.trainExportsOwed) {
            this.metadata = {}
            return
        }
        const definitionId = PermanentTrainIds.find(
            (id) => TrainDepot1848.remaining(state.trainInventory, id) !== 0
        )
        assertExists(definitionId, 'The bank always has an 8/D train')
        if (state.trainExportsOwed > 1) state.trainExportsOwed--
        else delete state.trainExportsOwed
        this.metadata = {
            export: exportDepotTrains(state, this.#trainRules, [definitionId], {
                machineState: 'OperatingSet'
            })
        }
    }
}

export function receivershipActions1848(trainRules: TrainRules) {
    return [
        SettleReceivershipAction.define(
            (action) => new HydratedSettleReceivership(action, trainRules)
        )
    ]
}

/** What a player still owes the bank, which they repay from any income (§5.5.3). */
export function debtOwed(stateObject: object, playerId: string): number {
    return playerLoan(requireState1848(stateObject), playerId)
}
