import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { TakConfigurator } from './config.js'
import { TakPreferenceDefinition } from './preferences.js'

export const TakInfo: GameInfo = {
    id: 'tak',
    metadata: {
        name: 'Tak',
        bggId: 197405,
        designer: 'James Ernest and Patrick Rothfuss',
        description:
            'Tak is a 2-player abstract game of roads. Place stones flat or standing, stack them by moving, and be first to join two opposite sides of the board with a road of your own flat stones and capstone.',
        year: '2016',
        minPlayers: 2,
        maxPlayers: 2,
        defaultPlayerCount: 2,
        version: GAME_VERSION,
        hasScores: false,
        beta: true,
        visibility: GameVisibility.Alpha,
        tags: [TitleTag.Abstract]
    },
    configurator: new TakConfigurator(),
    preferences: TakPreferenceDefinition
}
