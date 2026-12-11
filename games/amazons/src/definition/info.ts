import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { AmazonsConfigurator } from './config.js'
import { AmazonsPreferenceDefinition } from './preferences.js'

export const AmazonsInfo: GameInfo = {
    id: 'amazons',
    metadata: {
        name: 'Amazons',
        bggId: 2125,
        designer: 'Walter Zamkauskas',
        description:
            'Amazons is a 2-player territory game on a 10×10 board. Each turn, move one of your four amazons like a chess queen, then have her shoot an arrow, also like a queen, that blocks the square it lands on for good. The first player who cannot move loses.',
        year: '1988',
        minPlayers: 2,
        maxPlayers: 2,
        defaultPlayerCount: 2,
        version: GAME_VERSION,
        hasScores: false,
        tags: [TitleTag.Abstract],
        beta: true,
        visibility: GameVisibility.Alpha
    },
    configurator: new AmazonsConfigurator(),
    preferences: AmazonsPreferenceDefinition
}
