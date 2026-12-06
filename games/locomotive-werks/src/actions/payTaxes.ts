import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assertExists } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedLwGameState } from '../model/gameState.js'
import { WINNING_CASH } from '../model/locomotives.js'

export const TAX_RATE_PERCENT = 10

export function taxOn(cash: number): number {
    return Math.floor((cash * TAX_RATE_PERCENT) / 100)
}

export type TaxPayment = Type.Static<typeof TaxPayment>
export const TaxPayment = Type.Object({
    playerId: Type.String(),
    tax: Type.Number(),
    cash: Type.Number()
})

export type PayTaxesMetadata = Type.Static<typeof PayTaxesMetadata>
export const PayTaxesMetadata = Type.Object({
    payments: Type.Array(TaxPayment),
    gameOver: Type.Boolean(),
    // The Player Order for the next round, when the game goes on.
    playerOrder: Type.Array(Type.String())
})

// Where a player stands in a run of players left on the same cash, whom the next Player Order
// keeps in their old order.
export enum OrderTie {
    None = 'None',
    First = 'First',
    Middle = 'Middle',
    Last = 'Last'
}

export type TaxLine = { playerId: string; cash: number; tax: number; after: number }

// A place in the next Player Order: the player's cash after taxes and how many places they moved
// up (positive) or down (negative).
export type OrderPlace = { playerId: string; cash: number; moved: number; tie: OrderTie }

export type TaxSummary = {
    // In the order the taxes were paid, which is the Player Order of the round that ended.
    lines: TaxLine[]
    toBank: number
    previousOrder: string[]
    order: OrderPlace[]
}

// Where a player stands in a list ordered by cash: alone, or first, middle or last of a run of
// players on the same cash.
export function tieAt(order: { cash: number }[], index: number): OrderTie {
    const cash = order[index].cash
    const withPrevious = order[index - 1]?.cash === cash
    const withNext = order[index + 1]?.cash === cash
    if (withPrevious && withNext) {
        return OrderTie.Middle
    }
    if (withNext) {
        return OrderTie.First
    }
    return withPrevious ? OrderTie.Last : OrderTie.None
}

// What a round's taxes did, read from their record: each player's cash before and after, the
// total paid, and the next Player Order with each move and the runs of tied players.
export function taxSummary(metadata: PayTaxesMetadata): TaxSummary {
    const lines = metadata.payments.map(({ playerId, tax, cash }) => ({
        playerId,
        cash: cash + tax,
        tax,
        after: cash
    }))
    const previousOrder = lines.map((line) => line.playerId)
    const placed = metadata.playerOrder.map((playerId, index) => {
        const line = lines.find((paid) => paid.playerId === playerId)
        assertExists(line, `${playerId} paid no taxes`)
        return { playerId, cash: line.after, moved: previousOrder.indexOf(playerId) - index }
    })
    return {
        lines,
        toBank: lines.reduce((sum, line) => sum + line.tax, 0),
        previousOrder,
        order: placed.map((place, index) => ({ ...place, tie: tieAt(placed, index) }))
    }
}

// Where a line of a round's taxes stands against the cash that ends the game: at or over it after
// taxes, or at or over it before taxes and under it after.
export enum TaxGoal {
    None = 'None',
    Reached = 'Reached',
    Missed = 'Missed'
}

export function taxGoal(line: TaxLine): TaxGoal {
    if (line.after >= WINNING_CASH) {
        return TaxGoal.Reached
    }
    return line.cash >= WINNING_CASH ? TaxGoal.Missed : TaxGoal.None
}

export type PayTaxes = Type.Static<typeof PayTaxes>
export const PayTaxes = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.PayTaxes),
            metadata: Type.Optional(PayTaxesMetadata)
        })
    ])
)

export const PayTaxesValidator = Compile(PayTaxes)

export function isPayTaxes(action?: GameAction): action is PayTaxes {
    return action?.type === ActionType.PayTaxes
}

export class HydratedPayTaxes extends HydratableAction<typeof PayTaxes> implements PayTaxes {
    declare type: ActionType.PayTaxes
    declare metadata?: PayTaxesMetadata

    constructor(data: PayTaxes) {
        super(data, PayTaxesValidator)
    }

    apply(state: HydratedLwGameState, _context?: MachineContext) {
        const payments = state.turnManager.turnOrder.map((playerId) => {
            const player = state.getPlayerState(playerId)
            const tax = taxOn(player.cash)
            player.cash -= tax
            return { playerId, tax, cash: player.cash }
        })
        const gameOver = state.hasWinner()
        const playerOrder = gameOver ? [] : state.orderByCash()
        if (!gameOver) {
            state.turnManager.turnOrder = playerOrder
        }
        this.metadata = { payments, gameOver, playerOrder }
    }
}
