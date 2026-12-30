import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { HorselessConfigurator } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const HorselessInfo: GameInfo = {
    id: 'horseless-carriage',
    metadata: {
        name: 'Horseless Carriage',
        bggId: 350205,
        designer: 'Jeroen Doumen, Joris Wiersinga',
        description:
            'Build cars at the dawn of the automobile. Fit mainlines, dealerships and new technology into a factory that is always too small, use the research of your rivals, and sell to buyers who want something new every year.',
        year: '2023',
        minPlayers: 3,
        maxPlayers: 5,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        beta: true,
        visibility: GameVisibility.Public,
        tags: [TitleTag.General]
    },
    configurator: new HorselessConfigurator()
}
