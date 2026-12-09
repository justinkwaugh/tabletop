import * as Type from 'typebox'
import {
    ActionSource,
    assert,
    assertExists,
    type HydratedAction,
    type MachineContext
} from '@tabletop/common'
import type { ActionDefinition } from '../actions/actionDefinition.js'
import { systemEvent, titleAction } from '../actions/titleAction.js'
import { CashPayment, settleCashPayments } from '../finance/cashPayments.js'
import {
    controllingOwner,
    finiteCashOwnedBy,
    getCompany,
    treasuryPoolId,
    type FinancialState
} from '../finance/finance.js'
import type { HydratedEighteenXXState } from '../game/eighteenXXState.js'
import type { EighteenXXStateHandler } from '../game/eighteenXXTitleRules.js'
import { stepAction, type StepAction } from '../game/stepAction.js'
import { reorderPendingOperatingCompanies, type OperatingState } from '../operating/operatingSet.js'
import type { ShareSaleDetails, ShareSaleSettlement } from './shareSale.js'
import { StockMarketMove, type StockMarketChart } from './stockMarket.js'
import { recordStockAction, type StockRoundRules } from './stockRoundRules.js'
import type { StockState } from './stockState.js'

const Id = Type.String({ minLength: 1 })
const Shares = Type.Integer({ minimum: 1 })

export const RedeemingSoldSharesState = 'RedeemingSoldShares'

/** Shares just sold, whose price waits while the director decides whether to redeem them. */
export const HeldSale = Type.Object(
    {
        companyId: Id,
        certificateIds: Type.Array(Id, { minItems: 1, uniqueItems: true }),
        shares: Shares
    },
    { additionalProperties: false }
)
export type HeldSale = Type.Static<typeof HeldSale>

export const SoldShareRedemptionFields = {
    heldSales: Type.Optional(
        Type.Object(
            {
                sales: Type.Array(HeldSale),
                /** Where play resumes once every director has decided, and who then acts. */
                resume: Type.Optional(
                    Type.Object(
                        { machineState: Id, activePlayerIds: Type.Array(Id) },
                        { additionalProperties: false }
                    )
                )
            },
            { additionalProperties: false }
        )
    )
}
export type SoldShareRedemptionState = Type.Static<Type.TObject<typeof SoldShareRedemptionFields>>
type RedemptionState = HydratedEighteenXXState & SoldShareRedemptionState

export interface SoldShareRedemptionRules<State extends RedemptionState> {
    market: StockMarketChart
    /** The pool sold shares go to and are redeemed from. */
    poolId: string
    /** The market move each unredeemed share makes. */
    direction: string
    roundRules: StockRoundRules
    companyOrder(state: OperatingState): string[]
    requireState(state: object): State
    /** The companies that may redeem their shares. */
    mayRedeem(state: StockState, companyId: string): boolean
    /** Companies whose shares, sold now, are never redeemed, as while they raise money themselves. */
    raisesMoney?(state: StockState, companyId: string): boolean
}

const RedeemSoldSharesAction = titleAction('RedeemSoldShares', {
    companyId: Id,
    metadata: Type.Optional(
        Type.Object({ shares: Shares, payment: CashPayment }, { additionalProperties: false })
    )
})
export const RedeemSoldShares = RedeemSoldSharesAction.schema
export type RedeemSoldShares = Type.Static<typeof RedeemSoldShares>
export const isRedeemSoldShares = RedeemSoldSharesAction.is

const DeclineSoldSharesAction = titleAction('DeclineSoldShares', {
    companyId: Id,
    metadata: Type.Optional(
        Type.Object(
            { shares: Shares, marketMove: Type.Optional(StockMarketMove) },
            { additionalProperties: false }
        )
    )
})
export const DeclineSoldShares = DeclineSoldSharesAction.schema
export type DeclineSoldShares = Type.Static<typeof DeclineSoldShares>
export const isDeclineSoldShares = DeclineSoldSharesAction.is

const ResumeAfterSalesAction = systemEvent('ResumeAfterSales', {
    metadata: Type.Optional(
        Type.Object(
            { machineState: Id, marketMoves: Type.Array(StockMarketMove) },
            { additionalProperties: false }
        )
    )
})
export const ResumeAfterSales = ResumeAfterSalesAction.schema
export type ResumeAfterSales = Type.Static<typeof ResumeAfterSales>
export const isResumeAfterSales = ResumeAfterSalesAction.is

const RedeemPoolSharesAction = titleAction('RedeemPoolShares', {
    companyId: Id,
    shares: Shares,
    expectedPrice: Type.Integer({ minimum: 1 }),
    metadata: Type.Optional(Type.Object({ payment: CashPayment }, { additionalProperties: false }))
})
export const RedeemPoolShares = RedeemPoolSharesAction.schema
export type RedeemPoolShares = Type.Static<typeof RedeemPoolShares>
export const isRedeemPoolShares = RedeemPoolSharesAction.is

/**
 * Directors redeeming their companies' shares into the treasury at the current price: those just
 * sold, before the sale moves the price, and those in the pool on their own stock turn in place
 * of buying (1839 §7.2, §7.4).
 */
export class SoldShareRedemption<State extends RedemptionState> {
    constructor(readonly rules: SoldShareRedemptionRules<State>) {}

    price(state: StockState, companyId: string): number {
        return this.rules.market.companySpace(state.stockMarket, companyId).price
    }

    private affordable(state: StockState, companyId: string, shares: number): boolean {
        const treasury = finiteCashOwnedBy(state, { kind: 'company', companyId })
        return treasury >= shares * this.price(state, companyId)
    }

    private redeemable(
        state: StockState,
        companyId: string,
        shares: number,
        directorId: string | undefined
    ): boolean {
        return (
            !!directorId &&
            this.rules.mayRedeem(state, companyId) &&
            !this.rules.raisesMoney?.(state, companyId) &&
            this.affordable(state, companyId, shares)
        )
    }

    /** Whether a sale's price waits for its director: the one after the sale, who may redeem it. */
    holdsMove(state: StockState, sale: ShareSaleSettlement): boolean {
        const directorId =
            sale.presidency?.next.kind === 'player'
                ? sale.presidency.next.playerId
                : controllingOwner(state, sale.companyId)?.playerId
        return this.redeemable(state, sale.companyId, sale.shares, directorId)
    }

    /** Holds a sale just made whose director may redeem it. */
    recordSale(stateObject: object, details: ShareSaleDetails): void {
        const state = this.rules.requireState(stateObject)
        const held = details.sales.filter((sale) => this.holdsMove(state, sale))
        if (held.length < details.sales.length) this.reorder(state)
        if (!held.length) return
        state.heldSales = {
            ...state.heldSales,
            sales: [
                ...(state.heldSales?.sales ?? []),
                ...held.map(({ companyId, certificateIds, shares }) => ({
                    companyId,
                    certificateIds: [...certificateIds],
                    shares
                }))
            ]
        }
    }

    /** Holds shares already in the pool for their director, or lets their price fall. */
    settlePooled(state: State, sale: HeldSale): StockMarketMove | undefined {
        const directorId = controllingOwner(state, sale.companyId)?.playerId
        if (!this.redeemable(state, sale.companyId, sale.shares, directorId))
            return this.fall(state, sale)
        state.heldSales = {
            ...state.heldSales,
            sales: [...(state.heldSales?.sales ?? []), sale]
        }
        return undefined
    }

    /** The sale to decide on now, and its director. */
    decision(state: State): { sale: HeldSale; playerId: string } | undefined {
        const sale = state.heldSales?.sales[0]
        if (!sale) return undefined
        const playerId = controllingOwner(state, sale.companyId)?.playerId
        return this.redeemable(state, sale.companyId, sale.shares, playerId) && playerId
            ? { sale, playerId }
            : undefined
    }

    take(state: State): HeldSale {
        const sale = state.heldSales?.sales.shift()
        assertExists(sale, 'A decision has its sale')
        return sale
    }

    private toTreasury(state: FinancialState, companyId: string, ids: readonly string[]): void {
        for (const id of ids) {
            const certificate = state.certificates.find((entry) => entry.id === id)
            assert(
                certificate?.poolId === this.rules.poolId,
                'Redeemed shares are in the bank pool'
            )
            certificate.owner = { kind: 'company', companyId }
            certificate.poolId = treasuryPoolId(companyId)
        }
    }

    redeem(state: State, sale: HeldSale): CashPayment {
        const payment: CashPayment = {
            from: { kind: 'company', companyId: sale.companyId },
            to: { kind: 'bank' },
            amount: sale.shares * this.price(state, sale.companyId)
        }
        settleCashPayments(state, [payment])
        this.toTreasury(state, sale.companyId, sale.certificateIds)
        return payment
    }

    fall(state: State, sale: HeldSale): StockMarketMove | undefined {
        const move = this.rules.market.moveCompanyMarker(
            state.stockMarket,
            sale.companyId,
            this.rules.direction,
            sale.shares
        )
        if (move) this.reorder(state)
        return move
    }

    /** A price that moves in an operating round reorders the companies still to operate. */
    private reorder(state: State): void {
        reorderPendingOperatingCompanies(state, this.rules.companyOrder(state), {
            betweenCompanies: !state.turnManager.currentTurn()
        })
    }

    /** The shares in the pool the director may redeem on their stock turn, for the company. */
    poolShares(state: State, playerId: string, companyId: string): number {
        if (
            state.machineState !== 'StockRound' ||
            state.stockRound.completed ||
            state.stockRound.turn.bought ||
            !state.activePlayerIds.includes(playerId) ||
            getCompany(state, companyId).kind === 'private' ||
            !this.rules.mayRedeem(state, companyId) ||
            controllingOwner(state, companyId)?.playerId !== playerId
        )
            return 0
        const pooled = this.pooledCertificates(state, companyId).length
        const price = this.price(state, companyId)
        const treasury = finiteCashOwnedBy(state, { kind: 'company', companyId })
        return Math.min(pooled, Math.floor(treasury / price))
    }

    private pooledCertificates(state: FinancialState, companyId: string): string[] {
        return state.certificates.flatMap((certificate) =>
            certificate.kind === 'share' &&
            certificate.companyId === companyId &&
            certificate.poolId === this.rules.poolId &&
            certificate.shares === 1
                ? [certificate.id]
                : []
        )
    }

    redeemPool(state: State, playerId: string, companyId: string, shares: number): CashPayment {
        const certificateIds = this.pooledCertificates(state, companyId).slice(0, shares)
        const payment = this.redeem(state, { companyId, shares, certificateIds })
        state.stockRound.turn.bought = true
        recordStockAction(state, playerId, this.rules.roundRules)
        return payment
    }

    /** Sends play to the directors' decisions after an action that left sales held. */
    interrupts(handler: EighteenXXStateHandler<State>): EighteenXXStateHandler<State> {
        return {
            isValidAction: (action, context) => handler.isValidAction(action, context),
            validActionsForPlayer: (playerId, context) =>
                handler.validActionsForPlayer(playerId, context),
            enter: (context) => handler.enter(context),
            onAction: (action, context) => {
                const state = context.gameState
                const machineState = handler.onAction(action, context)
                if (!state.heldSales || state.heldSales.resume) return machineState
                state.heldSales.resume = {
                    machineState,
                    activePlayerIds: [...state.activePlayerIds]
                }
                return RedeemingSoldSharesState
            }
        }
    }

    /** The director's redemption from the pool, on their own stock turn in place of buying. */
    poolRedemption(): StepAction<State> {
        return stepAction<State, HydratedAction & { isValid(state: State): boolean }>(
            'RedeemPoolShares',
            isHydratedRedeemPoolShares,
            (state, playerId) =>
                state.companies.some((company) => this.poolShares(state, playerId, company.id) > 0)
        )
    }

    handler(): EighteenXXStateHandler<State> {
        return new RedeemingSoldSharesHandler(this)
    }

    actions(): ActionDefinition[] {
        return redemptionActions(this)
    }
}

type Decision = { sale: HeldSale; playerId: string } | undefined
type DecisionAction = { source: ActionSource; playerId: string; companyId: string }

function decides(decision: Decision, action: DecisionAction): boolean {
    return (
        action.source === ActionSource.User &&
        decision?.playerId === action.playerId &&
        decision.sale.companyId === action.companyId
    )
}

function assertDecides(decision: Decision, action: DecisionAction): void {
    assert(decides(decision, action), 'Only the company’s director decides on its sold shares')
}

function isHydratedRedeemPoolShares(
    action: HydratedAction
): action is HydratedAction & { isValid(state: RedemptionState): boolean } {
    return isRedeemPoolShares(action) && 'isValid' in action
}

class RedeemingSoldSharesHandler<
    State extends RedemptionState
> implements EighteenXXStateHandler<State> {
    constructor(private readonly procedure: SoldShareRedemption<State>) {}
    isValidAction(action: HydratedAction, context: MachineContext<State>): boolean {
        const decision = this.procedure.decision(context.gameState)
        if (isRedeemSoldShares(action) || isDeclineSoldShares(action))
            return decides(decision, {
                source: action.source,
                playerId: action.playerId,
                companyId: action.companyId
            })
        return isResumeAfterSales(action) && action.source === ActionSource.System && !decision
    }
    validActionsForPlayer(playerId: string, context: MachineContext<State>): string[] {
        return this.procedure.decision(context.gameState)?.playerId === playerId
            ? ['RedeemSoldShares', 'DeclineSoldShares']
            : []
    }
    enter(context: MachineContext<State>): void {
        const decision = this.procedure.decision(context.gameState)
        if (decision) context.gameState.activePlayerIds = [decision.playerId]
        else context.addSystemAction(ResumeAfterSales, {})
    }
    onAction(action: HydratedAction): string {
        if (!isResumeAfterSales(action)) return RedeemingSoldSharesState
        assertExists(action.metadata, 'Resumed play records where it resumes')
        return action.metadata.machineState
    }
}

export function validateHeldSales(state: {
    machineState: string
    heldSales?: SoldShareRedemptionState['heldSales']
}): void {
    assert(
        !state.heldSales === (state.machineState !== RedeemingSoldSharesState),
        'Held sales belong to their own state'
    )
}

function redemptionActions<State extends RedemptionState>(
    procedure: SoldShareRedemption<State>
): ActionDefinition[] {
    class HydratedRedeemSoldShares extends RedeemSoldSharesAction.Base implements RedeemSoldShares {
        declare type: 'RedeemSoldShares'
        declare playerId: string
        declare companyId: string
        declare metadata?: RedeemSoldShares['metadata']
        apply(state: State): void {
            assertDecides(procedure.decision(state), this)
            const sale = procedure.take(state)
            this.metadata = {
                shares: sale.shares,
                payment: procedure.redeem(state, sale)
            }
        }
    }
    class HydratedDeclineSoldShares
        extends DeclineSoldSharesAction.Base
        implements DeclineSoldShares
    {
        declare type: 'DeclineSoldShares'
        declare playerId: string
        declare companyId: string
        declare metadata?: DeclineSoldShares['metadata']
        apply(state: State): void {
            assertDecides(procedure.decision(state), this)
            const sale = procedure.take(state)
            const marketMove = procedure.fall(state, sale)
            this.metadata = { shares: sale.shares, ...(marketMove ? { marketMove } : {}) }
        }
    }
    class HydratedResumeAfterSales extends ResumeAfterSalesAction.Base implements ResumeAfterSales {
        declare type: 'ResumeAfterSales'
        declare metadata?: ResumeAfterSales['metadata']
        apply(state: State): void {
            assert(
                this.source === ActionSource.System && !procedure.decision(state),
                'Play resumes once no director has a decision left'
            )
            const held = state.heldSales
            assertExists(held, 'Play resumes from held sales')
            const marketMoves: StockMarketMove[] = []
            while (held.sales.length && !procedure.decision(state)) {
                const move = procedure.fall(state, procedure.take(state))
                if (move) marketMoves.push(move)
            }
            if (held.sales.length) {
                this.metadata = { machineState: RedeemingSoldSharesState, marketMoves }
                return
            }
            assertExists(held.resume, 'Held sales record where play resumes')
            state.activePlayerIds = [...held.resume.activePlayerIds]
            this.metadata = { machineState: held.resume.machineState, marketMoves }
            delete state.heldSales
        }
    }
    class HydratedRedeemPoolSharesAction
        extends RedeemPoolSharesAction.Base
        implements RedeemPoolShares
    {
        declare type: 'RedeemPoolShares'
        declare playerId: string
        declare companyId: string
        declare shares: number
        declare expectedPrice: number
        declare metadata?: RedeemPoolShares['metadata']
        isValid(state: State): boolean {
            return (
                this.source === ActionSource.User &&
                state.companies.some((company) => company.id === this.companyId) &&
                this.shares <= procedure.poolShares(state, this.playerId, this.companyId) &&
                this.expectedPrice === this.shares * procedure.price(state, this.companyId)
            )
        }
        apply(state: State): void {
            assert(this.isValid(state), 'Only its director redeems a company’s pool shares')
            this.metadata = {
                payment: procedure.redeemPool(state, this.playerId, this.companyId, this.shares)
            }
        }
    }
    return [
        RedeemSoldSharesAction.define((action) => new HydratedRedeemSoldShares(action)),
        DeclineSoldSharesAction.define((action) => new HydratedDeclineSoldShares(action)),
        ResumeAfterSalesAction.define((action) => new HydratedResumeAfterSales(action)),
        RedeemPoolSharesAction.define((action) => new HydratedRedeemPoolSharesAction(action))
    ]
}
