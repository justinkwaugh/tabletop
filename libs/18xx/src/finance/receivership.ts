import { ActionSource, assert } from '@tabletop/common'
import type { DistributionState, EarningsChoice } from '../earnings/earningsDistribution.js'
import type { MapStateData } from '../map/mapState.js'
import type { PresidencyClaim } from '../stock/presidency.js'
import type { StockState } from '../stock/stockState.js'
import type { TrainPurchaseState } from '../trains/train.js'
import type { TrainPurchaseDetails, TrainRules } from '../trains/trainPurchase.js'
import { controllingOwner, getCompany, type FinancialState, type Owner } from './finance.js'

export type PlayerOwner = Extract<Owner, { kind: 'player' }>
export type PresidencyClaimTerms = { price: number; claim: PresidencyClaim }
export type ReceiverPurchase = Omit<TrainPurchaseDetails, 'price'> & { expectedPrice: number }

/** The steps of a turn players may decide for a company in receivership. */
export const ReceivershipDecidedSteps = ['LayingTrack', 'PlacingStation', 'RunningTrains'] as const
export type ReceivershipDecidedStep = (typeof ReceivershipDecidedSteps)[number]

/** How a title keeps a company going when nobody holds its presidency. */
export interface ReceivershipRules {
    /** The players who act for a company in receivership, the first of them first. */
    operators(state: StockState, companyId: string): string[]
    /**
     * The players who act for the company in this step of its turn, where they are not the
     * turn's receivers: 1880 Romania's Amira has one player build her companies' track and the
     * other place their stations (§XI.3). A track or station step with players named here is
     * theirs to decide; without, the receiver lays and places nothing.
     */
    stepOperators?(
        state: StockState,
        companyId: string,
        step: ReceivershipDecidedStep
    ): string[] | undefined
    /** What the receiver does with its earnings; one of the title's earnings choices. */
    earningsChoice(state: DistributionState, companyId: string): EarningsChoice
    /** The train the receiver buys, when it needs one and can pay; none to be excused. */
    trainPurchase(
        state: TrainPurchaseState & MapStateData,
        companyId: string,
        rules: TrainRules
    ): ReceiverPurchase | undefined
    /** Terms on which a player takes a presidency out of the market during their stock turn. */
    presidencyClaim?(
        state: StockState,
        companyId: string,
        buyer: PlayerOwner
    ): PresidencyClaimTerms | undefined
}

/**
 * The kind of a company with neither shares nor president, run by its title's receivers, as
 * 1861's Russian State Railway is run by the Banker (§7.4).
 */
export const NationalCompanyKind = 'national'

/**
 * A started, open company with no president: a share company whose president certificate lies in
 * a pool, or a national company.
 */
export function inReceivership(state: FinancialState, companyId: string): boolean {
    const company = getCompany(state, companyId)
    if (company.kind === NationalCompanyKind) return !!company.started && !company.closed
    return (
        company.kind !== 'private' &&
        !!company.started &&
        !company.closed &&
        state.certificates.some(
            (certificate) =>
                certificate.kind === 'share' &&
                certificate.companyId === companyId &&
                !!certificate.president &&
                certificate.poolId !== undefined
        )
    )
}

/**
 * Whether the player may act for the company: its controlling owner, or anyone while it is in
 * receivership, where the step's active players say which receivers act.
 */
export function actsFor(
    state: FinancialState,
    playerId: string | undefined,
    companyId: string
): boolean {
    const owner = controllingOwner(state, companyId)
    return owner ? owner.playerId === playerId : inReceivership(state, companyId)
}

export function actionMayOperate(
    state: FinancialState & { activePlayerIds: readonly string[] },
    action: { source: ActionSource; playerId?: string },
    companyId: string
): boolean {
    return action.playerId === undefined
        ? action.source === ActionSource.System && inReceivership(state, companyId)
        : state.activePlayerIds.includes(action.playerId) &&
              actsFor(state, action.playerId, companyId)
}

export function automaticStepCredit(
    state: FinancialState & { activePlayerIds: readonly string[] },
    companyId: string
): { playerId?: string } {
    return inReceivership(state, companyId) ? {} : { playerId: state.activePlayerIds[0] }
}

/** The players who operate the company: its controlling owner, or its receivers. */
export function operatingPlayerIds(
    state: StockState,
    companyId: string,
    rules?: ReceivershipRules
): string[] {
    const owner = controllingOwner(state, companyId)
    if (owner) return [owner.playerId]
    assert(
        rules !== undefined && inReceivership(state, companyId),
        'An operating company requires a controlling owner or a receivership'
    )
    const operators = rules.operators(state, companyId)
    assert(operators.length > 0, 'A receivership requires its operators')
    return operators
}
