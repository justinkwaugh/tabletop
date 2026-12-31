import { PlanStanding } from '@tabletop/common'
import {
    ActionType,
    AnswerPrayer,
    CallForOrder,
    ChooseSlot,
    EndPhase,
    LetOrderStand,
    Phase,
    Wait,
    announcesNext,
    claimsAgainst,
    freeSlots,
    holdersOf,
    holdupOf,
    lastIdlePhase,
    managersToAnnounce,
    phaseRank,
    type OrderCall,
    type TileId
} from '@tabletop/roads-and-boats'
import { reasonsToWait, type Aim, type Obstacle, type Reason } from '$lib/words/waitWords.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'
import type { Crossing } from './stagedSelection.js'

export class OrderDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    praying: boolean = $derived.by(() => this.session.canAct(ActionType.AnswerPrayer))
    slots: number[] = $derived.by(() =>
        this.session.canAct(ActionType.ChooseSlot) ? freeSlots(this.session.gameState) : []
    )

    async pray(stays: boolean) {
        const { session } = this
        if (!this.praying) return
        await session.submit(session.createPlayerAction(AnswerPrayer, { stays }))
    }

    async takeSlot(slot: number) {
        const { session } = this
        if (!this.slots.includes(slot)) return
        await session.submit(session.createPlayerAction(ChooseSlot, { slot }))
    }

    mayCall: boolean = $derived.by(() => this.session.canAct(ActionType.CallForOrder))

    // Where nothing else can be done before that is said.
    isAskedFirst: boolean = $derived.by(
        () => this.mayCall && !this.session.canAct(ActionType.EndPhase)
    )

    async call() {
        const { session } = this
        if (!this.mayCall) return
        await session.submit(session.createPlayerAction(CallForOrder, {}))
    }

    async letStand() {
        const { session } = this
        if (!this.mayCall) return
        await session.submit(session.createPlayerAction(LetOrderStand, {}))
    }

    waiting: string[] = $derived.by(() => {
        const { me, gameState, land } = this.session
        if (!me || !this.mayCall) return []
        return gameState.players
            .filter(({ playerId, phase, isWaiting, plansAhead, waitingOn }) => {
                if (phase !== me.phase || !isWaiting) return false
                const tiles =
                    plansAhead === PlanStanding.Waits
                        ? holdupOf(gameState, playerId, land).tiles
                        : waitingOn
                const claims = claimsAgainst(gameState, playerId, land)
                return holdersOf(claims, tiles).undecided.includes(me.playerId)
            })
            .map(({ playerId }) => playerId)
    })
    // Asked for while others have yet to come to that phase.
    requests: OrderCall[] = $derived.by(() =>
        this.session.isViewingHistory || this.session.over
            ? []
            : this.session.recordedGameState.calls.toSorted(
                  (a, b) => phaseRank(a.phase) - phaseRank(b.phase)
              )
    )

    private heldAt: Crossing | undefined = $derived.by(() => this.session.chosen('held'))
    isHeldElsewhere: boolean = $derived.by(() => this.heldAt !== undefined)
    // What stands in the way of what is chosen now.
    private obstacles: Obstacle[] = $derived.by(() => {
        const { session, heldAt } = this
        const { exchange, cargo, production, construction } = session
        if (heldAt) return this.obstaclesTo(heldAt)
        const at = (tiles: readonly TileId[], aim: Aim = 'here'): Obstacle[] => [
            { aim, holders: session.holdersInTheWay(tiles) }
        ]
        if (exchange.asking) return [{ aim: 'exchange', holders: exchange.holders }]
        if (cargo.hand) return at(cargo.tilesUsed)
        if (session.working === Phase.Production) {
            return at(production.tilesUsed, production.cannotRetireYet ? 'there' : 'here')
        }
        return at(construction.tilesUsed)
    })

    private obstaclesTo({ uncontested, quiet, isSchool }: Crossing): Obstacle[] {
        const { session } = this
        const { focus } = session
        if (isSchool) return [{ aim: 'school', holders: session.holdersInTheWay(uncontested) }]
        return (['here', 'there'] as const).map((aim) => {
            const isMeant = (tile: TileId) => (tile === focus) === (aim === 'here')
            return {
                aim,
                holders: session.holdersInTheWay(uncontested.filter(isMeant)),
                producers: session.producersInTheWay(quiet.filter(isMeant))
            }
        })
    }

    reasons: Reason[] = $derived.by(() => {
        const { me, gameState } = this.session
        return me ? reasonsToWait(gameState, me.playerId, this.obstacles) : []
    })
    mustFinish: boolean = $derived.by(() => {
        const { me, exchange } = this.session
        return me !== undefined && exchange.holders.ahead.includes(me.playerId)
    })
    // Nobody could come here first in the order of play as it is now.
    isOnlyUndecided: boolean = $derived.by(() =>
        this.obstacles.every(({ holders }) => holders.ahead.length === 0)
    )

    playElsewhere() {
        this.session.choose('held', undefined)
    }

    toAnnounce: TileId[] = $derived.by(() => {
        const { working, me, gameState } = this.session
        if (working !== Phase.Production || !me) return []
        return managersToAnnounce(gameState)
            .filter(({ playerId }) => playerId === me.playerId)
            .map(({ tile }) => tile)
    })
    mayWait: boolean = $derived.by(
        () =>
            this.session.canAct(ActionType.Wait) &&
            this.session.me !== undefined &&
            !announcesNext(this.session.gameState, this.session.me.playerId)
    )

    async wait() {
        const { session } = this
        if (!this.mayWait) return
        await session.submit(session.createPlayerAction(Wait, {}))
    }

    // The end of the phase would go before what failed, and so before all that was planned after it.
    isPlanInTheWay: boolean = $derived.by(() => {
        const { working, planning } = this.session
        return working !== undefined && planning.trouble?.mayLeaveOut === true
    })

    async endPhase({ skipWonder = false } = {}) {
        const { session } = this
        const { me, gameState, working: phase } = session
        if (!me || phase === undefined || !session.canAct(ActionType.EndPhase)) return
        if (this.isPlanInTheWay) return
        const through = lastIdlePhase(gameState, me.playerId)
        await session.submit(
            session.createPlayerAction(EndPhase, {
                phase,
                ...(through ? { through } : {}),
                ...(skipWonder ? { skipWonder: true } : {})
            })
        )
    }
}
