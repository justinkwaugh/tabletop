import {
    ActionType,
    AnswerPrayer,
    CallForOrder,
    ChooseSlot,
    EndPhase,
    LetOrderStand,
    Phase,
    Wait,
    freeSlots,
    managersToAnnounce,
    type TileId
} from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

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
        const { me, gameState } = this.session
        if (!me || !this.mayCall) return []
        const place = gameState.position(me.playerId)
        return gameState.players
            .filter(
                ({ playerId, phase, waitingFor }) =>
                    phase === me.phase &&
                    waitingFor.includes(me.playerId) &&
                    gameState.position(playerId) < place
            )
            .map(({ playerId }) => playerId)
    })

    heldUpBy: string[] = $derived.by(() => {
        const held = this.session.chosen('held')
        return held ? this.session.heldUpBy(held) : []
    })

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
        () => this.session.canAct(ActionType.Wait) && this.toAnnounce.length === 0
    )

    async wait() {
        const { session } = this
        if (!this.mayWait) return
        await session.submit(session.createPlayerAction(Wait, {}))
    }

    async endPhase({ skipWonder = false } = {}) {
        const { session } = this
        const { working: phase } = session
        if (phase === undefined || !session.canAct(ActionType.EndPhase)) return
        await session.submit(
            session.createPlayerAction(EndPhase, {
                phase,
                ...(skipWonder ? { skipWonder: true } : {})
            })
        )
    }
}
