import {
    ActionType,
    BuyBrick,
    MachineState,
    PassWonder,
    asIngredients,
    brickCost,
    countIn,
    goodsForWonder,
    mergeGoods,
    sourcesAt,
    suggestPayment,
    totalIn,
    type Good,
    type Goods
} from '@tabletop/roads-and-boats'
import { byWorth, cheapest, oneLess } from './worth.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export class WonderDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    open: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.BuildingWonder
    )
    cost: number = $derived.by(() => {
        const { me, gameState } = this.session
        return me ? brickCost(gameState, me) : 0
    })
    stock: Goods = $derived.by(() => {
        const { me, gameState, land } = this.session
        return this.open && me ? byWorth(mergeGoods(goodsForWonder(gameState, me, land))) : []
    })

    offering: Goods = $derived.by(
        () => this.session.chosen('offering') ?? cheapest(this.stock, this.cost)
    )
    missing: number = $derived.by(() => this.cost - totalIn(this.offering))

    givenOf(good: Good): number {
        return countIn(this.offering, good)
    }

    give(good: Good) {
        const given = this.givenOf(good)
        if (given >= countIn(this.stock, good)) return
        let left = mergeGoods(this.offering)
        if (totalIn(left) >= this.cost) {
            const [out] = byWorth(left.filter((amount) => amount.good !== good))
            if (!out) return
            left = oneLess(left, out.good)
        }
        this.session.push('offering', mergeGoods(left, [{ good, count: 1 }]))
    }

    takeBack(good: Good) {
        if (this.givenOf(good) > 0) {
            this.session.push('offering', oneLess(this.offering, good))
        }
    }

    async lay() {
        const { session } = this
        const { me, gameState, land } = session
        if (!me?.home || this.missing > 0 || !session.canAct(ActionType.BuyBrick)) return
        const payment = suggestPayment(
            sourcesAt(gameState, me.playerId, me.home, land),
            asIngredients(this.offering)
        )
        if (payment) await session.submit(session.createPlayerAction(BuyBrick, { payment }))
    }

    async pass() {
        const { session } = this
        if (!session.canAct(ActionType.PassWonder)) return
        await session.submit(session.createPlayerAction(PassWonder, {}))
    }
}
