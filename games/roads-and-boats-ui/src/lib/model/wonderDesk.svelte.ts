import { assertExists } from '@tabletop/common'
import {
    ActionType,
    BuyBrick,
    MachineState,
    PassWonder,
    Phase,
    addGood,
    asIngredients,
    brickCost,
    canBuyBrick,
    countIn,
    goodsForWonder,
    mergeGoods,
    sourcesForWonder,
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

    mayLayBricks: boolean = $derived.by(() => {
        const { me, gameState, land, working } = this.session
        return working === Phase.Building && me !== undefined && canBuyBrick(gameState, me, land)
    })

    give(good: Good) {
        if (countIn(this.offering, good) >= countIn(this.stock, good)) return
        let left = mergeGoods(this.offering)
        if (totalIn(left) >= this.cost) {
            const [out] = byWorth(left.filter((amount) => amount.good !== good))
            if (!out) return
            left = oneLess(left, out.good)
        }
        this.session.push('offering', addGood(left, good))
    }

    takeBack(good: Good) {
        if (countIn(this.offering, good) > 0) {
            this.session.push('offering', oneLess(this.offering, good))
        }
    }

    async lay() {
        const { session } = this
        const { me, gameState, land } = session
        if (!me || this.missing > 0 || !session.canAct(ActionType.BuyBrick)) return
        const payment = suggestPayment(
            sourcesForWonder(gameState, me, land),
            asIngredients(this.offering)
        )
        assertExists(payment, 'What is offered for a brick is at hand')
        await session.submit(session.createPlayerAction(BuyBrick, { payment }))
    }

    async pass() {
        const { session } = this
        if (!session.canAct(ActionType.PassWonder)) return
        await session.submit(session.createPlayerAction(PassWonder, {}))
    }
}
