import { EighteenXXPreferenceDefinition, EighteenXXSeries } from '@tabletop/18xx'
import { TitleTag, GameVisibility, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { EighteenSeventeenConfigurator } from './gameConfig.js'

export const EighteenSeventeenInfo: GameInfo = {
    preferences: EighteenXXPreferenceDefinition,
    id: '1817',
    metadata: {
        name: '1817',
        bggId: 63170,
        hasScores: true,
        designer: 'Craig Bartell, Tim Flowers',
        year: '2010',
        description:
            'Railway companies on the Wall Street of the north-eastern United States, with a prototype interface.',
        minPlayers: 3,
        maxPlayers: 7,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        series: EighteenXXSeries,
        tags: [TitleTag.EighteenXX],
        beta: true,
        visibility: GameVisibility.Beta
    },
    configurator: new EighteenSeventeenConfigurator()
}
