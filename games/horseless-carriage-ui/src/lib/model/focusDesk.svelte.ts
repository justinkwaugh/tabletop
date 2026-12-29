import {
    MachineState,
    PassFocus,
    SetFocus,
    focusOrder,
    settledOrder
} from '@tabletop/horseless-carriage'
import type { HorselessGameSession } from './session.svelte.js'

/** The places in the order of play that Gantt charts are given for. */
export class FocusDesk {
    constructor(private readonly session: HorselessGameSession) {}

    /** Whether the places are being shared out just now. */
    open: boolean = $derived.by(
        () =>
            this.session.gameState.focus !== undefined &&
            this.session.machineState === MachineState.SettingFocus
    )
    choosing: boolean = $derived.by(() => this.open && this.session.acting)

    slots: (string | null)[] = $derived.by(() => this.session.gameState.focus?.slots ?? [])
    passed: string[] = $derived.by(() => this.session.gameState.focus?.passed ?? [])
    charts: number = $derived.by(() => this.session.me?.gantt ?? 0)

    /** Those who have not chosen yet, the one with the most charts first. */
    queue: string[] = $derived.by(() =>
        this.open
            ? focusOrder(this.session.gameState).filter(
                  (playerId) => !this.slots.includes(playerId) && !this.passed.includes(playerId)
              )
            : []
    )

    /** The place the player gets for nothing, were nobody else to take one. */
    ownPlace: number | undefined = $derived.by(() => {
        const { me, gameState } = this.session
        return this.open && me ? settledOrder(gameState).indexOf(me.playerId) + 1 : undefined
    })

    async take(slot: number) {
        await this.session.submit(this.session.createPlayerAction(SetFocus, { slot }))
    }

    async keep() {
        await this.session.submit(this.session.createPlayerAction(PassFocus, {}))
    }
}
