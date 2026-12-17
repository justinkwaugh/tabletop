import { TitleTag, type GameInfo } from '@tabletop/common'
import { OstbahnConfigurator } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const OstbahnInfo: GameInfo = {
    id: 'preussische-ostbahn',
    metadata: {
        name: 'Preußische Ostbahn',
        bggId: 35285,
        hasScores: true,
        designer: 'John Bohrer',
        description:
            'Invest in eight railroads of the 1840s and build their track across the German states, France or Spain. Railroads pay dividends whenever two of them meet in a city for the first time, and the less you earn, the more often you get to act. Play Preußische Ostbahn, France Rails or Spain Rails by John Bohrer, published by Winsome Games.',
        year: '2008',
        minPlayers: 3,
        maxPlayers: 5,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        tags: [TitleTag.CubeRail, TitleTag.Winsome],
        beta: false
    },
    configurator: new OstbahnConfigurator()
}
