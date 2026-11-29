import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    GameAction,
    HydratableAction,
    assert,
    type HydratedGameState
} from '@tabletop/common'
import { allPlayersPassed, type StockRoundRules } from './stockRoundRules.js'
import { placeStockMarker, StockMarketMove, type StockMarketChart } from './stockMarket.js'
import type { StockState } from './stockState.js'
import type { ValuationRules } from '../ending/finalWealth.js'
import { RoundEnd, roundEnd } from '../ending/roundEnd.js'

const CompletionFields = Type.Object({
    type: Type.Literal('CompleteStockRound'),
    metadata: Type.Optional(
        Type.Object(
            {
                nextPlayerOrder: Type.Array(Type.String()),
                marketMoves: Type.Array(StockMarketMove),
                roundEnd: Type.Optional(RoundEnd)
            },
            { additionalProperties: false }
        )
    )
})
export const CompleteStockRound: Type.TObject<
    Omit<typeof GameAction.properties, 'type'> & typeof CompletionFields.properties
> = Type.Object(
    { ...GameAction.properties, ...CompletionFields.properties },
    { additionalProperties: false }
)
export type CompleteStockRound = Type.Static<typeof CompleteStockRound>
const Validator = Compile(CompleteStockRound)
export function isCompleteStockRound(action: GameAction): action is CompleteStockRound {
    return (
        action instanceof HydratedCompleteStockRound ||
        (action.type === 'CompleteStockRound' && Validator.Check(action))
    )
}
export class HydratedCompleteStockRound
    extends HydratableAction<typeof CompleteStockRound>
    implements CompleteStockRound
{
    declare type: 'CompleteStockRound'
    declare metadata?: CompleteStockRound['metadata']
    readonly #rules: StockRoundRules
    readonly #market: StockMarketChart
    readonly #valuationRules: ValuationRules
    constructor(
        data: CompleteStockRound,
        rules: StockRoundRules,
        market: StockMarketChart,
        valuationRules: ValuationRules
    ) {
        super(data instanceof HydratedCompleteStockRound ? data.dehydrate() : data, Validator)
        this.#rules = rules
        this.#market = market
        this.#valuationRules = valuationRules
    }
    apply(state: HydratedGameState & StockState): void {
        assert(
            this.source === ActionSource.System,
            'Stock round completion requires a system action'
        )
        assert(
            !state.stockRound.completed &&
                allPlayersPassed(state) &&
                !state.turnManager.currentTurn(),
            'The stock round is not ready to complete'
        )
        const nextPlayerOrder = this.#rules.nextPlayerOrder(state)
        assert(
            nextPlayerOrder.length === state.turnManager.turnOrder.length &&
                new Set(nextPlayerOrder).size === nextPlayerOrder.length &&
                nextPlayerOrder.every((id) => state.turnManager.turnOrder.includes(id)),
            'Invalid next player order'
        )
        const market = this.#market
        const marketMoves = market.order(state.stockMarket).flatMap((companyId) => {
            const from = market.companySpace(state.stockMarket, companyId)
            const soldOut = this.#rules.soldOut(state, companyId)
            const raises = soldOut
                ? (this.#rules.soldOutRises?.(state, companyId) ??
                  (this.#rules.squeezed?.(state, companyId) ? 2 : 1))
                : 0
            const raised = market.walk(from.id, 'up', raises)
            const drop = this.#rules.poolDrop?.(state, companyId) ?? 0
            const dropped = market.walk(raised.space.id, 'down', drop)
            // A drop undoes a rise, so the move counts their difference.
            const netSteps = Math.abs(raised.steps - dropped.steps)
            return soldOut || dropped.space.id !== from.id
                ? [
                      {
                          companyId,
                          fromMarketSpaceId: from.id,
                          toMarketSpaceId: dropped.space.id,
                          steps: netSteps
                      }
                  ]
                : []
        })
        for (const move of marketMoves)
            placeStockMarker(state.stockMarket, move.companyId, move.toMarketSpaceId)
        state.turnManager.turnOrder = [...nextPlayerOrder]
        this.#rules.afterRound?.(state)
        state.stockRound.completed = true
        delete state.stockRound.instructions
        this.metadata = {
            nextPlayerOrder,
            marketMoves,
            roundEnd: roundEnd(state, this.#valuationRules, 'stock')
        }
    }
}
