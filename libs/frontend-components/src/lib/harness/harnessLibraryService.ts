import type { GameUiDefinition } from '$lib/definition/gameUiDefinition.js'
import type { LibraryService } from '$lib/services/libraryService.js'
import type { GameState, HydratedGameState } from '@tabletop/common'

export class HarnessLibraryService implements LibraryService {
    readonly titlesById: Record<string, GameUiDefinition<GameState, HydratedGameState>>

    constructor(private readonly definition: GameUiDefinition<GameState, HydratedGameState>) {
        this.titlesById = { [definition.info.id]: definition }
    }

    async loadTitle(
        id: string
    ): Promise<GameUiDefinition<GameState, HydratedGameState> | undefined> {
        return this.getTitle(id)
    }

    getTitle(_id: string): GameUiDefinition<GameState, HydratedGameState> | undefined {
        return this.definition
    }
}
