import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { CoiffeurJassInfo } from '@tabletop/coiffeur-jass'
import type {
    HydratedCoiffeurJassGameState,
    CoiffeurJassProjectedState
} from '@tabletop/coiffeur-jass'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<
    CoiffeurJassProjectedState,
    HydratedCoiffeurJassGameState
> = {
    info: {
        ...CoiffeurJassInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).CoiffeurJassUiRuntime
    }
}
