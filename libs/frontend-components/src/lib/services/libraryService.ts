import type { GameUiDefinition } from '$lib/definition/gameUiDefinition.js'
import type { GameState, HydratedGameState } from '@tabletop/common'

export type LibraryService = {
    titlesById: Record<string, GameUiDefinition<GameState, HydratedGameState>>
    loadTitle: (id: string) => Promise<GameUiDefinition<GameState, HydratedGameState> | undefined>
    getTitle(id: string): GameUiDefinition<GameState, HydratedGameState> | undefined
}
