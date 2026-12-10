import {
    CashPayment,
    StepActionsHandler,
    controllingOwner,
    finiteCashOwnedBy,
    getCompany,
    hasTurnMark,
    markTurn,
    nextOperatingCompany,
    preparePhaseChange,
    settleCashPayments,
    systemAction,
    titleAction,
    type ActionDefinition,
    type Owner
} from '@tabletop/18xx'
import { ActionSource, assert, assertExists, type HydratedAction } from '@tabletop/common'
import * as Type from 'typebox'
import { homeFeeRevenues } from './cities.js'
import { isLocal } from './companies.js'
import { pendingHome } from './homes.js'
import {
    BuyingFirstTrainState,
    CompanyFee,
    PayingFeeState,
    PlacingHomesState,
    type HydratedState1839,
    type StateHandler1839
} from './state.js'
import { HydratedSellTreasuryShares, sellTreasuryShares, treasurySales } from './treasurySales.js'
import { TrainDepot1839, Phases1839, phaseAtLeast } from './trains.js'
import { TrainRules1839 } from './trainRules.js'

const Id = Type.String({ minLength: 1 })
const FirstTrainPaidMark = 'first-train-paid'

/** The train a company's first operating turn starts with, and what it pays (§8.3). */
export function firstTrain(
    state: HydratedState1839
): { companyId: string; definitionId: string; trainId: string; price: number } | undefined {
    const companyId = nextOperatingCompany(state)
    if (!companyId || getCompany(state, companyId).operated || phaseAtLeast(state, 'gray'))
        return undefined
    const definitionId = TrainRules1839.availableDefinitions(state)[0]
    const train = definitionId && TrainDepot1839.nextTrain(state.trainInventory, definitionId)
    if (!train) return undefined
    const price =
        isLocal(companyId) || hasTurnMark(state, FirstTrainPaidMark)
            ? 0
            : TrainDepot1839.trainDefinition(definitionId).price
    return { companyId, definitionId, trainId: train.id, price }
}

/**
 * Where a company's turn goes once started: its homes, then its first train, its director paying
 * what the treasury cannot, then its track (§8.3).
 */
export function operatingTurnStart(state: HydratedState1839): string {
    if (pendingHome(state)) return PlacingHomesState
    const train = firstTrain(state)
    if (!train) return 'LayingTrack'
    const treasury = finiteCashOwnedBy(state, { kind: 'company', companyId: train.companyId })
    if (treasury >= train.price) return BuyingFirstTrainState
    state.companyFee = {
        kind: 'first-train',
        companyId: train.companyId,
        amount: train.price,
        continuation: BuyingFirstTrainState,
        resumePlayerIds: [...state.activePlayerIds]
    }
    return PayingFeeState
}

const FeeOutcome = Type.Object(
    {
        companyId: Id,
        /** What the fee was for: a local's homes as it floats, or a company's first train. */
        kind: Type.Optional(CompanyFee.properties.kind),
        /** The homes whose revenue, doubled, set a local's fee (§7.5). */
        homes: Type.Optional(
            Type.Array(
                Type.Object(
                    { locationId: Id, revenue: Type.Integer({ minimum: 0 }) },
                    { additionalProperties: false }
                )
            )
        ),
        payments: Type.Array(CashPayment),
        /** What the director must still raise. */
        owed: Type.Optional(Type.Integer({ minimum: 1 })),
        machineState: Id
    },
    { additionalProperties: false }
)

/** Pays the fee from the treasury, then the director's cash, the rest becoming their debt (§8.4.1). */
function payFee(state: HydratedState1839): Type.Static<typeof FeeOutcome> {
    const fee = state.companyFee
    assert(fee && !fee.paid, 'A fee is due')
    const director = controllingOwner(state, fee.companyId)
    assertExists(director, 'A floated company has a director')
    const purpose = {
        kind: fee.kind,
        ...(fee.kind === 'homes' ? { homes: homeFeeRevenues(state, fee.companyId) } : {})
    }
    const payments: CashPayment[] = []
    let due = fee.amount
    const payers: Owner[] = [
        { kind: 'company', companyId: fee.companyId },
        { kind: 'player', playerId: director.playerId }
    ]
    for (const payer of payers) {
        const amount = Math.min(due, finiteCashOwnedBy(state, payer))
        if (amount) payments.push({ from: payer, to: { kind: 'bank' }, amount })
        due -= amount
    }
    settleCashPayments(state, payments)
    if (fee.kind === 'first-train') markTurn(state, FirstTrainPaidMark)
    if (!due)
        return { companyId: fee.companyId, ...purpose, payments, machineState: finishFee(state) }
    fee.paid = true
    state.cashCrisis = {
        debts: [
            {
                playerId: director.playerId,
                amount: due,
                ...(fee.kind === 'first-train' ? { companyId: fee.companyId } : {})
            }
        ],
        continuation: PayingFeeState
    }
    return {
        companyId: fee.companyId,
        ...purpose,
        payments,
        owed: due,
        machineState: 'RaisingCash'
    }
}

function finishFee(state: HydratedState1839): string {
    const fee = state.companyFee
    assertExists(fee, 'A fee is being paid')
    state.activePlayerIds = [...fee.resumePlayerIds]
    delete state.companyFee
    return fee.continuation
}

const PayFeeAction = titleAction('PayFee', {
    companyId: Id,
    metadata: Type.Optional(FeeOutcome)
})
export const PayFee = PayFeeAction.schema
export type PayFee = Type.Static<typeof PayFee>
export const isPayFee = PayFeeAction.is

const SettleFeeAction = systemAction('SettleFee', {
    companyId: Id,
    metadata: Type.Optional(FeeOutcome)
})
export const SettleFee = SettleFeeAction.schema
export type SettleFee = Type.Static<typeof SettleFee>
export const isSettleFee = SettleFeeAction.is

const FinishFeeAction = systemAction('FinishFee', {
    metadata: Type.Optional(Type.Object({ machineState: Id }, { additionalProperties: false }))
})
export const FinishFee = FinishFeeAction.schema
export type FinishFee = Type.Static<typeof FinishFee>
export const isFinishFee = FinishFeeAction.is

function directorOf(state: HydratedState1839): string | undefined {
    const companyId = state.companyFee?.companyId
    return companyId ? controllingOwner(state, companyId)?.playerId : undefined
}

/** A director with treasury shares to sell first chooses when to pay. */
export class HydratedPayFee extends PayFeeAction.Base implements PayFee {
    declare type: 'PayFee'
    declare playerId: string
    declare companyId: string
    declare metadata?: PayFee['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            state.machineState === PayingFeeState &&
            state.companyFee?.companyId === this.companyId &&
            !state.companyFee.paid &&
            directorOf(state) === this.playerId
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only its director pays a company’s fee')
        this.metadata = payFee(state)
    }
}

export class HydratedSettleFee extends SettleFeeAction.Base implements SettleFee {
    declare type: 'SettleFee'
    declare companyId: string
    declare metadata?: SettleFee['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.System &&
            state.machineState === PayingFeeState &&
            state.companyFee?.companyId === this.companyId &&
            !state.companyFee.paid
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'The system pays a fee that leaves nothing to choose')
        this.metadata = payFee(state)
    }
}

export class HydratedFinishFee extends FinishFeeAction.Base implements FinishFee {
    declare type: 'FinishFee'
    declare metadata?: FinishFee['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.System &&
            state.machineState === PayingFeeState &&
            !!state.companyFee?.paid
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Play goes on once the fee is paid')
        this.metadata = { machineState: finishFee(state) }
    }
}

type FeeAction = HydratedPayFee | HydratedSettleFee | HydratedFinishFee
function isFeeAction(action: HydratedAction): action is FeeAction {
    return (
        action instanceof HydratedPayFee ||
        action instanceof HydratedSettleFee ||
        action instanceof HydratedFinishFee
    )
}

const feeHandler: StateHandler1839 = {
    isValidAction: (action, context) => isFeeAction(action) && action.isValid(context.gameState),
    validActionsForPlayer(playerId, context) {
        const state = context.gameState
        return state.companyFee &&
            !state.companyFee.paid &&
            directorOf(state) === playerId &&
            treasurySales(state).length
            ? ['PayFee']
            : []
    },
    enter(context) {
        const state = context.gameState
        const fee = state.companyFee
        assertExists(fee, 'A fee is being paid')
        if (fee.paid) {
            context.addSystemAction(FinishFee, {})
            return
        }
        const directorId = directorOf(state)
        assertExists(directorId, 'A floated company has a director')
        state.activePlayerIds = [directorId]
        if (!treasurySales(state).length)
            context.addSystemAction(SettleFee, { companyId: fee.companyId, playerId: directorId })
    },
    onAction(action) {
        assert(isFeeAction(action), 'A fee is paid')
        assertExists(action.metadata, 'A paid fee records where play goes')
        return action.metadata.machineState
    }
}

/** The director pays a fee, selling the company's treasury shares first if they like. */
export const payingFeeHandler: StateHandler1839 = (() => {
    const steps = new StepActionsHandler<HydratedState1839>(feeHandler, [sellTreasuryShares])
    const handler: StateHandler1839 = {
        isValidAction: (action, context) => steps.isValidAction(action, context),
        validActionsForPlayer: (playerId, context) =>
            steps.validActionsForPlayer(playerId, context),
        enter: (context) => steps.enter(context),
        onAction: (action, context) =>
            action instanceof HydratedSellTreasuryShares
                ? PayingFeeState
                : steps.onAction(action, context)
    }
    return handler
})()

const TakeFirstTrainAction = systemAction('TakeFirstTrain', {
    companyId: Id,
    metadata: Type.Optional(
        Type.Object(
            {
                trainId: Id,
                definitionId: Id,
                price: Type.Integer({ minimum: 0 }),
                payments: Type.Array(CashPayment)
            },
            { additionalProperties: false }
        )
    )
})
export const TakeFirstTrain = TakeFirstTrainAction.schema
export type TakeFirstTrain = Type.Static<typeof TakeFirstTrain>
export const isTakeFirstTrain = TakeFirstTrainAction.is

/** The next train from the supply, a local's free, as a company first operates (§8.3). */
export class HydratedTakeFirstTrain extends TakeFirstTrainAction.Base implements TakeFirstTrain {
    declare type: 'TakeFirstTrain'
    declare companyId: string
    declare metadata?: TakeFirstTrain['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.System &&
            state.machineState === BuyingFirstTrainState &&
            firstTrain(state)?.companyId === this.companyId
        )
    }
    apply(state: HydratedState1839): void {
        const train = firstTrain(state)
        assert(this.isValid(state) && train, 'A company takes its first train as it starts')
        const { companyId, definitionId, trainId, price } = train
        const payments: CashPayment[] = price
            ? [{ from: { kind: 'company', companyId }, to: { kind: 'bank' }, amount: price }]
            : []
        settleCashPayments(state, payments)
        TrainDepot1839.purchase(state.trainInventory, trainId, definitionId, {
            kind: 'company',
            companyId
        })
        // The turn's track follows, so a phase the train starts resumes there.
        state.trackStep = { companyId, lays: [], completed: false }
        preparePhaseChange(
            state,
            trainId,
            definitionId,
            Phases1839.phaseAfterPurchase(state.phaseId, definitionId),
            { machineState: 'LayingTrack', companyId }
        )
        this.metadata = { trainId, definitionId, price, payments }
    }
}

export const buyingFirstTrainHandler: StateHandler1839 = {
    isValidAction: (action, context) =>
        action instanceof HydratedTakeFirstTrain && action.isValid(context.gameState),
    validActionsForPlayer: () => [],
    enter(context) {
        const state = context.gameState
        const train = firstTrain(state)
        assertExists(train, 'A company starting its first turn takes a train')
        context.addSystemAction(TakeFirstTrain, {
            companyId: train.companyId,
            playerId: state.activePlayerIds[0]
        })
    },
    onAction: (_action, context) =>
        context.gameState.phaseChange ? 'AdvancingPhase' : 'LayingTrack'
}

export const FeeActions1839: ActionDefinition[] = [
    PayFeeAction.define((action) => new HydratedPayFee(action)),
    SettleFeeAction.define((action) => new HydratedSettleFee(action)),
    FinishFeeAction.define((action) => new HydratedFinishFee(action)),
    TakeFirstTrainAction.define((action) => new HydratedTakeFirstTrain(action))
]
