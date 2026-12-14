import type { Attachment } from 'svelte/attachments'
import { GameResult } from '@tabletop/common'
import type { HydratedHomeworldsGameState } from '@tabletop/homeworlds'

// Whose card the turn token lies on: the player to take a turn in the state shown, none once the
// game is over.
export function tokenHolder(state: HydratedHomeworldsGameState): readonly string[] {
    const active = state.activePlayerIds[0]
    return state.result === undefined && active !== undefined ? [active] : []
}

// Whose card the winner token lies on once the game is over: the one winner, none in a draw.
export function winnerHolder(state: HydratedHomeworldsGameState): readonly string[] {
    if (state.result === undefined || state.winningPlayerIds.length !== 1) return []
    return state.winningPlayerIds
}

// Whose cards the draw token lies on once the game is drawn: both players'.
export function drawHolder(state: HydratedHomeworldsGameState): readonly string[] {
    if (state.result !== GameResult.Draw) return []
    return state.players.map((player) => player.playerId)
}

// A token on the player cards: the turn token, or the winner token put in its place at the end.
// The board's animator passes it from card to card as a step plays: both cards hold it while one
// scales out and the other in, then only the new one, until the state the step leads to is shown
// and decides again.
export class TokenPresence {
    // The cards holding the token while steps play; undefined, the state shown decides.
    held: readonly string[] | undefined = $derived.by(() => {
        void this.shown()
        return undefined
    })

    private readonly nodes = new Map<string, HTMLElement>()

    constructor(
        private readonly shown: () => HydratedHomeworldsGameState,
        private readonly holder: (state: HydratedHomeworldsGameState) => readonly string[]
    ) {}

    holds(playerId: string): boolean {
        const held = this.held
        if (held !== undefined) return held.includes(playerId)
        return this.holder(this.shown()).includes(playerId)
    }

    at(playerId: string): Attachment<HTMLElement> {
        return (node) => {
            this.nodes.set(playerId, node)
            return () => {
                if (this.nodes.get(playerId) === node) this.nodes.delete(playerId)
            }
        }
    }

    node(playerId: string | undefined): HTMLElement | undefined {
        return playerId === undefined ? undefined : this.nodes.get(playerId)
    }
}
