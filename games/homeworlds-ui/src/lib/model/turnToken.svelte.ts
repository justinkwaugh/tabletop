import type { Attachment } from 'svelte/attachments'
import type { HydratedHomeworldsGameState } from '@tabletop/homeworlds'

// Whose card the turn token lies on: the player to take a turn in the state shown, none once the
// game is over.
export function tokenHolder(state: HydratedHomeworldsGameState): string | undefined {
    return state.result === undefined ? state.activePlayerIds[0] : undefined
}

// The turn token on the player cards. The board's animator passes it from card to card as a step
// plays: both cards hold it while one scales out and the other in, then only the new one, until
// the state the step leads to is shown and decides again.
export class TurnTokenPresence {
    // The cards holding the token while steps play; undefined, the state shown decides.
    held: readonly string[] | undefined = $derived.by(() => {
        void this.shown()
        return undefined
    })

    private readonly nodes = new Map<string, HTMLElement>()

    constructor(private readonly shown: () => HydratedHomeworldsGameState) {}

    holds(playerId: string): boolean {
        const held = this.held
        if (held !== undefined) return held.includes(playerId)
        return tokenHolder(this.shown()) === playerId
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
