import {
    cellsOf,
    tableOf,
    type CellId,
    type GoodDelivery,
    type HydratedZimbabweGameState,
    type RaiseMonument
} from '@tabletop/great-zimbabwe'
import { goodPieces } from './describe.js'
import { routeLines, type RouteLines } from './routeLines.js'

// A good a ritual used: what was paid for it, the pieces that made it with the hubs it passed,
// and the way it came.
export type HistoryGood = {
    delivery: GoodDelivery
    pieces: CellId[][]
    lines: RouteLines
}

// `state` is the game as it stood once the monument was raised: the map the goods crossed.
export function historyGoods(
    action: RaiseMonument,
    state: HydratedZimbabweGameState
): HistoryGood[] {
    const deliveries = action.metadata?.deliveries ?? []
    const table = tableOf(state)
    return action.goods.flatMap((good, index) => {
        const delivery = deliveries.at(index)
        if (!delivery) return []
        return {
            delivery,
            pieces: [
                [action.cell],
                ...goodPieces(good, (craftsmanId) => cellsOf(state.craftsman(craftsmanId))),
                ...[...delivery.hubs, ...delivery.inputHubs].map((hub) => [hub])
            ],
            lines: routeLines(table, action.cell, [{ good, delivery }], (craftsmanId) =>
                state.craftsman(craftsmanId)
            )
        }
    })
}
