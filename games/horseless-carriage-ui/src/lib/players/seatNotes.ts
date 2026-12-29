import {
    BuildStatus,
    MachineState,
    type HydratedHorselessPlayerState
} from '@tabletop/horseless-carriage'
import type { HorselessGameSession } from '$lib/model/session.svelte.js'

export type SeatNote = { text: string; state: 'busy' | 'done' }

/** What a player is doing in the step in progress, or that they are through with it. */
export function seatNote(
    { gameState, machineState }: HorselessGameSession,
    { playerId, building }: HydratedHorselessPlayerState
): SeatNote | undefined {
    if (gameState.result) return undefined
    if (machineState === MachineState.Building) {
        if (building === BuildStatus.Built) return { text: 'Finished', state: 'done' }
        if (building === BuildStatus.Submitted) return { text: 'Plan ready', state: 'done' }
        return { text: 'Building', state: 'busy' }
    }
    if (machineState === MachineState.PlayingCards) {
        const hasPlayed = gameState.cardsInPlay.some((card) => card.playerId === playerId)
        if (hasPlayed) return { text: 'Card played', state: 'done' }
    }
    if (!gameState.activePlayerIds.includes(playerId)) return undefined
    switch (machineState) {
        case MachineState.Researching:
            return { text: 'Researching', state: 'busy' }
        case MachineState.SettingFocus:
            return { text: 'Choosing', state: 'busy' }
        case MachineState.Selling:
            return { text: 'Selling', state: 'busy' }
        default:
            return { text: 'Choosing', state: 'busy' }
    }
}
