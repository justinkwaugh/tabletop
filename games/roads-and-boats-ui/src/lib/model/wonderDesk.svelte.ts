import { assertExists, type GameAction } from '@tabletop/common'
import type { PlanChange, PlanRevision } from '@tabletop/frontend-components'
import {
    BuyBrick,
    MachineState,
    PassWonder,
    Phase,
    addGood,
    asIngredients,
    brickCost,
    canBuyBrick,
    canLayOn,
    countIn,
    goodsForWonder,
    isBuyBrick,
    isEndPhase,
    isLaidBefore,
    isWonderComplete,
    laidAnyway,
    lastPhaseOf,
    mergeGoods,
    paidGoods,
    rivalsAtWonder,
    sourcesForWonder,
    suggestPayment,
    totalIn,
    type Good,
    type Goods
} from '@tabletop/roads-and-boats'
import { byWorth, cheapest, oneLess } from './worth.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export type PlannedBrick = {
    readonly id: string
    readonly cost: number
    readonly asksFirst: boolean
    readonly bricksBelow: number
}

export type LaidFirst = { readonly playerIds: readonly string[]; readonly count: number }

// What has happened to planned bricks that cannot be laid as they were.
export type BrickTrouble = 'price' | 'goods'

export class WonderDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    isOwnTurn: boolean = $derived.by(() => {
        const { me, recordedGameState } = this.session
        const { machineState, activePlayerIds } = recordedGameState
        return (
            machineState === MachineState.BuildingWonder &&
            me !== undefined &&
            activePlayerIds.includes(me.playerId)
        )
    })
    // Whoever has planned the rest of the turn lets the order stand with its end.
    private isPlannedLater: boolean = $derived.by(() => {
        const { me, plannedSteps } = this.session
        return (
            me?.phase === Phase.Wonder &&
            me.acceptsOrder &&
            plannedSteps.some(
                ({ action, status }) => this.isEndOfBuilding(action) && status === 'played'
            )
        )
    })
    private isLater: boolean = $derived.by(() => this.session.chosen('later') === true)
    // Until the player's own turn there is nothing left to do but to answer the others.
    isPutOff: boolean = $derived.by(
        () =>
            !this.isOwnTurn &&
            (this.isLater || this.isPlannedLater) &&
            !this.session.exchange.canAnswer
    )

    canLay: boolean = $derived.by(() => {
        const { me, gameState, land } = this.session
        return me !== undefined && canLayOn(gameState, me, land)
    })
    open: boolean = $derived.by(() => {
        const { acting, machineState, working, mayPlanAhead } = this.session
        if (!acting || this.isLater) return false
        const mayPlan = working === Phase.Wonder && mayPlanAhead && this.canLay
        return mayPlan || machineState === MachineState.BuildingWonder
    })
    cost: number = $derived.by(() => {
        const { me, gameState } = this.session
        return me ? brickCost(gameState, me) : 0
    })
    isComplete: boolean = $derived.by(() => isWonderComplete(this.session.gameState))
    hasLaid: boolean = $derived.by(() => (this.session.me?.bricksBought ?? 0) > 0)
    stock: Goods = $derived.by(() => {
        const { me, gameState, land } = this.session
        return this.open && me ? byWorth(mergeGoods(goodsForWonder(gameState, me, land))) : []
    })

    offering: Goods = $derived.by(() => {
        const chosen = this.session.chosen('offering')
        return chosen && this.isAtHand(chosen) ? chosen : cheapest(this.stock, this.cost)
    })
    missing: number = $derived.by(() => this.cost - totalIn(this.offering))

    // While a brick is planned the others can still come for the goods.
    private isAtHand(goods: Goods): boolean {
        return (
            totalIn(goods) <= this.cost &&
            goods.every(({ good, count }) => count <= countIn(this.stock, good))
        )
    }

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

    planned: readonly PlannedBrick[] = $derived.by(() =>
        this.session.plannedSteps.flatMap(({ action, position, status }) =>
            status === 'played' && isBuyBrick(action)
                ? {
                      id: action.id,
                      cost: totalIn(paidGoods(action.payment)),
                      asksFirst: action.bricksBelow !== undefined,
                      bricksBelow: position.wonder.length
                  }
                : []
        )
    )
    private failed: BuyBrick | undefined = $derived.by(() => {
        const failed = this.session.plannedSteps.find(({ status }) => status === 'failed')?.action
        return isBuyBrick(failed) ? failed : undefined
    })
    trouble: BrickTrouble | undefined = $derived.by(() => {
        if (this.failed === undefined) return undefined
        return totalIn(paidGoods(this.failed.payment)) < this.cost ? 'price' : 'goods'
    })

    laidFirst: LaidFirst | undefined = $derived.by(() => {
        const { plannedSteps, recordedGameState } = this.session
        const next = plannedSteps.at(0)?.action
        if (!this.isOwnTurn || !isBuyBrick(next) || !isLaidBefore(recordedGameState, next)) {
            return undefined
        }
        const laid = recordedGameState.wonder
            .slice(next.bricksBelow)
            .filter((owner) => owner !== null)
        return { playerIds: [...new Set(laid)], count: laid.length }
    })
    isAsked: boolean = $derived.by(() => this.laidFirst !== undefined && this.planned.length > 0)

    asksFirst: boolean = $derived.by(
        () => this.planned.length === 0 || this.planned.some(({ asksFirst }) => asksFirst)
    )
    private rivals: readonly string[] = $derived.by(() => {
        const { me, recordedGameState } = this.session
        return me ? rivalsAtWonder(recordedGameState, me.playerId) : []
    })
    canBeForestalled: boolean = $derived.by(
        () => !this.isOwnTurn && this.planned.length > 0 && this.rivals.length > 0
    )

    waitsFor: readonly string[] = $derived.by(() => {
        if (this.isOwnTurn) return []
        const { me, recordedGameState } = this.session
        const { machineState, players, activePlayerIds } = recordedGameState
        if (machineState === MachineState.BuildingWonder) return this.rivals
        const busy = players.filter(({ phase }) => phase !== Phase.Wonder)
        const ids = busy.length > 0 ? busy.map(({ playerId }) => playerId) : activePlayerIds
        return ids.filter((playerId) => playerId !== me?.playerId)
    })

    // Others can still lay first as long as the wonder waits for them or they play before.
    mayDecideLater: boolean = $derived.by(
        () => !this.isOwnTurn && (this.waitsFor.length > 0 || this.rivals.length > 0)
    )

    askFirst(asks: boolean) {
        const { planned } = this
        this.session.revisePlan('other-action', (steps) =>
            steps.map((step) => {
                const bricksBelow = planned.find(({ id }) => id === step.id)?.bricksBelow
                return asks && bricksBelow !== undefined
                    ? { ...step, bricksBelow }
                    : laidAnyway(step)
            })
        )
    }

    async lay() {
        const { session, asksFirst, isOwnTurn } = this
        const { me, gameState, land } = session
        if (!me || !this.open || !this.canLay || this.missing > 0) return
        const payment = suggestPayment(
            sourcesForWonder(gameState, me, land),
            asIngredients(this.offering)
        )
        assertExists(payment, 'What is offered for a brick is at hand')
        const condition = asksFirst && !isOwnTurn ? { bricksBelow: gameState.wonder.length } : {}
        await this.play(session.createPlayerAction(BuyBrick, { payment, ...condition }))
    }

    async finish() {
        if (!this.open) return
        await this.play(this.session.createPlayerAction(PassWonder, {}))
    }

    layPlanned() {
        const pass = this.session.createPlayerAction(PassWonder, {})
        this.revise('own-action', (steps) => [...steps.map(laidAnyway), pass])
    }

    async layNone() {
        const { session } = this
        const pass = session.createPlayerAction(PassWonder, {})
        if (session.plannedSteps.length === 0) await session.submit(pass)
        else session.revisePlan('own-action', () => [pass])
    }

    async decideLater() {
        const { session } = this
        if (session.order.mayCall) return session.order.letStand()
        const endsBuilding = session.plannedSteps.some(({ action }) => this.isEndOfBuilding(action))
        if (!endsBuilding) session.choose('later', true)
        if (!endsBuilding && this.failed === undefined) return
        this.revise('other-action', (steps) =>
            steps.map((step) =>
                this.isEndOfBuilding(step) ? { ...step, letsOrderStand: true } : step
            )
        )
    }

    // What the player does next takes the place of the bricks that cannot be laid any more.
    private async play(action: BuyBrick | PassWonder) {
        if (this.failed === undefined) await this.session.submit(action)
        else this.revise('own-action', (steps) => [...steps, action])
    }

    private revise(kind: PlanRevision, change: PlanChange) {
        const { session } = this
        const lost = new Set(
            session.plannedSteps
                .filter(({ status }) => status !== 'played')
                .map(({ action }) => action.id)
        )
        session.revisePlan(kind, (steps) => change(steps.filter(({ id }) => !lost.has(id))))
    }

    private isEndOfBuilding(action: GameAction): boolean {
        return isEndPhase(action) && lastPhaseOf(action) === Phase.Building
    }
}
