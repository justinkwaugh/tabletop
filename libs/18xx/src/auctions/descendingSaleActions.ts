import { EighteenXXPlayerAction } from '../actions/eighteenXXPlayerAction.js'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    GameAction,
    HydratableAction,
    assert,
    type HydratedAction,
    type HydratedGameState,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import { defineAction, type ActionDefinition } from '../actions/actionDefinition.js'
import type { ValuationRules } from '../ending/finalWealth.js'
import { RoundEnd, roundEnd } from '../ending/roundEnd.js'
import type { StockState } from '../stock/stockState.js'
import { startFirstStockRound } from './startFirstStockRound.js'
import { AuctionAwardDetails, AuctionAwardRecorder } from './auctionAwardDetails.js'
import {
    DescendingSaleModel,
    DescendingSaleResolution,
    activeDescendingSale,
    requireActiveDescendingSale,
    type DescendingSaleRules,
    type DescendingSaleState
} from './descendingSale.js'

type SaleState = DescendingSaleState & { machineState: string }

export const BuyLotAtPrice = Type.Object(
    {
        ...EighteenXXPlayerAction.properties,
        type: Type.Literal('BuyLotAtPrice'),
        lotId: Type.String(),
        metadata: Type.Optional(
            Type.Object({ award: AuctionAwardDetails }, { additionalProperties: false })
        )
    },
    { additionalProperties: false }
)
export type BuyLotAtPrice = Type.Static<typeof BuyLotAtPrice>
const BuyValidator = Compile(BuyLotAtPrice)
export function isBuyLotAtPrice(action: GameAction): action is BuyLotAtPrice {
    return (
        action instanceof HydratedBuyLotAtPrice ||
        (action.type === 'BuyLotAtPrice' && BuyValidator.Check(action))
    )
}
export class HydratedBuyLotAtPrice
    extends HydratableAction<typeof BuyLotAtPrice>
    implements BuyLotAtPrice
{
    declare type: 'BuyLotAtPrice'
    declare playerId: string
    declare lotId: string
    declare metadata?: BuyLotAtPrice['metadata']
    readonly #rules: DescendingSaleRules
    constructor(data: BuyLotAtPrice, rules: DescendingSaleRules) {
        super(data instanceof HydratedBuyLotAtPrice ? data.dehydrate() : data, BuyValidator)
        this.#rules = rules
    }
    isValid(state: SaleState): boolean {
        return (
            this.source === ActionSource.User &&
            !!activeDescendingSale(state, this.#rules)?.canBuy(this.playerId, this.lotId)
        )
    }
    apply(state: HydratedGameState & SaleState): void {
        assert(this.isValid(state), 'Invalid BuyLotAtPrice action')
        const recorder = new AuctionAwardRecorder(state)
        const award = requireActiveDescendingSale(state, this.#rules).buy(this.playerId, this.lotId)
        this.metadata = { award: recorder.award(state, award) }
    }
}

export const LowerLotPrice = Type.Object(
    {
        ...EighteenXXPlayerAction.properties,
        type: Type.Literal('LowerLotPrice'),
        lotId: Type.String(),
        metadata: Type.Optional(
            Type.Object(
                { from: Type.Integer({ minimum: 0 }), to: Type.Integer({ minimum: 0 }) },
                { additionalProperties: false }
            )
        )
    },
    { additionalProperties: false }
)
export type LowerLotPrice = Type.Static<typeof LowerLotPrice>
const LowerValidator = Compile(LowerLotPrice)
export function isLowerLotPrice(action: GameAction): action is LowerLotPrice {
    return (
        action instanceof HydratedLowerLotPrice ||
        (action.type === 'LowerLotPrice' && LowerValidator.Check(action))
    )
}
export class HydratedLowerLotPrice
    extends HydratableAction<typeof LowerLotPrice>
    implements LowerLotPrice
{
    declare type: 'LowerLotPrice'
    declare playerId: string
    declare lotId: string
    declare metadata?: LowerLotPrice['metadata']
    readonly #rules: DescendingSaleRules
    constructor(data: LowerLotPrice, rules: DescendingSaleRules) {
        super(data instanceof HydratedLowerLotPrice ? data.dehydrate() : data, LowerValidator)
        this.#rules = rules
    }
    isValid(state: SaleState): boolean {
        return (
            this.source === ActionSource.User &&
            !!activeDescendingSale(state, this.#rules)?.canLower(this.playerId, this.lotId)
        )
    }
    apply(state: HydratedGameState & SaleState): void {
        assert(this.isValid(state), 'Invalid LowerLotPrice action')
        this.metadata = requireActiveDescendingSale(state, this.#rules).lower(
            this.playerId,
            this.lotId
        )
    }
}

export const PassDescendingSale = Type.Object(
    { ...EighteenXXPlayerAction.properties, type: Type.Literal('PassDescendingSale') },
    { additionalProperties: false }
)
export type PassDescendingSale = Type.Static<typeof PassDescendingSale>
const PassValidator = Compile(PassDescendingSale)
export function isPassDescendingSale(action: GameAction): action is PassDescendingSale {
    return (
        action instanceof HydratedPassDescendingSale ||
        (action.type === 'PassDescendingSale' && PassValidator.Check(action))
    )
}
export class HydratedPassDescendingSale
    extends HydratableAction<typeof PassDescendingSale>
    implements PassDescendingSale
{
    declare type: 'PassDescendingSale'
    declare playerId: string
    readonly #rules: DescendingSaleRules
    constructor(data: PassDescendingSale, rules: DescendingSaleRules) {
        super(data instanceof HydratedPassDescendingSale ? data.dehydrate() : data, PassValidator)
        this.#rules = rules
    }
    isValid(state: SaleState): boolean {
        return (
            this.source === ActionSource.User &&
            !!activeDescendingSale(state, this.#rules)?.canPass(this.playerId)
        )
    }
    apply(state: HydratedGameState & SaleState): void {
        assert(this.isValid(state), 'Invalid PassDescendingSale action')
        requireActiveDescendingSale(state, this.#rules).pass(this.playerId)
    }
}

const ResolveFields = Type.Object({
    type: Type.Literal('ResolveDescendingSale'),
    metadata: Type.Optional(
        Type.Object(
            { resolution: DescendingSaleResolution, roundEnd: Type.Optional(RoundEnd) },
            { additionalProperties: false }
        )
    )
})
export const ResolveDescendingSale: Type.TObject<
    Omit<typeof GameAction.properties, 'type'> & typeof ResolveFields.properties
> = Type.Object(
    { ...GameAction.properties, ...ResolveFields.properties },
    { additionalProperties: false }
)
export type ResolveDescendingSale = Type.Static<typeof ResolveDescendingSale>
const ResolveValidator = Compile(ResolveDescendingSale)
export function isResolveDescendingSale(action: GameAction): action is ResolveDescendingSale {
    return (
        action instanceof HydratedResolveDescendingSale ||
        (action.type === 'ResolveDescendingSale' && ResolveValidator.Check(action))
    )
}
/** Pays the sold lots' income once everyone has passed, or ends the sale once all are sold. */
export class HydratedResolveDescendingSale
    extends HydratableAction<typeof ResolveDescendingSale>
    implements ResolveDescendingSale
{
    declare type: 'ResolveDescendingSale'
    declare metadata?: ResolveDescendingSale['metadata']
    readonly #rules: DescendingSaleRules
    readonly #valuationRules: ValuationRules
    constructor(
        data: ResolveDescendingSale,
        rules: DescendingSaleRules,
        valuationRules: ValuationRules
    ) {
        super(
            data instanceof HydratedResolveDescendingSale ? data.dehydrate() : data,
            ResolveValidator
        )
        this.#rules = rules
        this.#valuationRules = valuationRules
    }
    isValid(state: SaleState): boolean {
        return (
            this.source === ActionSource.System &&
            !!activeDescendingSale(state, this.#rules)?.resolution()
        )
    }
    apply(state: HydratedGameState & SaleState & StockState): void {
        assert(this.isValid(state), 'Invalid ResolveDescendingSale action')
        const model = requireActiveDescendingSale(state, this.#rules)
        const resolution = model.resolve()
        this.metadata = { resolution }
        if (!model.sale.completed) return
        const order = this.#rules.firstRoundOrder?.(state)
        // The player after the last buyer has priority in the first stock round (1848 §3.2).
        if (!order) state.turnManager.newFirstPlayer(model.playerId)
        startFirstStockRound(state, [...(order ?? state.turnManager.turnOrder)])
        this.metadata.roundEnd = roundEnd(state, this.#valuationRules, 'opening')
    }
}

export class DescendingSaleHandler<
    State extends HydratedGameState & SaleState & StockState
> implements MachineStateHandler<HydratedAction, State> {
    constructor(private readonly rules: DescendingSaleRules) {}
    isValidAction(action: HydratedAction, context: MachineContext<State>): boolean {
        return (
            (action instanceof HydratedBuyLotAtPrice ||
                action instanceof HydratedLowerLotPrice ||
                action instanceof HydratedPassDescendingSale ||
                action instanceof HydratedResolveDescendingSale) &&
            action.isValid(context.gameState)
        )
    }
    validActionsForPlayer(playerId: string, context: MachineContext<State>): string[] {
        const model = activeDescendingSale(context.gameState, this.rules)
        if (!model || model.resolution() || model.playerId !== playerId) return []
        const lotIds = model.remainingLotIds
        return [
            ...(lotIds.some((lotId) => model.canBuy(playerId, lotId)) ? ['BuyLotAtPrice'] : []),
            ...(lotIds.some((lotId) => model.canLower(playerId, lotId)) ? ['LowerLotPrice'] : []),
            ...(model.canPass(playerId) ? ['PassDescendingSale'] : [])
        ]
    }
    enter(context: MachineContext<State>): void {
        const state = context.gameState
        const model = new DescendingSaleModel(state, this.rules)
        if (model.resolution()) {
            context.addSystemAction(ResolveDescendingSale, {})
            return
        }
        const playerId = model.playerId
        state.activePlayerIds = [playerId]
        if (state.turnManager.currentTurn()?.playerId !== playerId) {
            state.turnManager.endTurn(state.actionCount)
            state.turnManager.startTurn(playerId, state.actionCount + 1)
        }
    }
    onAction(_action: HydratedAction, context: MachineContext<State>): string {
        return context.gameState.descendingSale?.completed ? 'StockRound' : 'DescendingSale'
    }
}

export function descendingSaleActions(
    rules: DescendingSaleRules,
    valuationRules: ValuationRules
): ActionDefinition[] {
    return [
        defineAction(
            BuyLotAtPrice,
            isBuyLotAtPrice,
            (action) => new HydratedBuyLotAtPrice(action, rules)
        ),
        defineAction(
            LowerLotPrice,
            isLowerLotPrice,
            (action) => new HydratedLowerLotPrice(action, rules)
        ),
        defineAction(
            PassDescendingSale,
            isPassDescendingSale,
            (action) => new HydratedPassDescendingSale(action, rules)
        ),
        defineAction(
            ResolveDescendingSale,
            isResolveDescendingSale,
            (action) => new HydratedResolveDescendingSale(action, rules, valuationRules)
        )
    ]
}
