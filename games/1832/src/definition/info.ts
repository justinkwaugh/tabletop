import { EighteenXXPreferenceDefinition, EighteenXXSeries } from '@tabletop/18xx'
import { TitleTag, type GameInfo } from '@tabletop/common'
import { EighteenThirtyTwoConfigurator } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const EighteenThirtyTwoInfo: GameInfo = {
    preferences: EighteenXXPreferenceDefinition,
    id: '1832',
    metadata: {
        name: '1832: The South',
        bggId: 23421,
        hasScores: true,
        designer: 'W. R. Dixon',
        year: '2006',
        description:
            'Railways of the American South for 2–7 players, with 1850-style share price protection, redemption and reissue, and the mergers that form Systems.',
        minPlayers: 2,
        maxPlayers: 7,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        series: EighteenXXSeries,
        tags: [TitleTag.EighteenXX],
        beta: false
    },
    configurator: new EighteenThirtyTwoConfigurator()
}
