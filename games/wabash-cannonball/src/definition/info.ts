import { TitleTag, GameVisibility, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'

export const WabashInfo: GameInfo = {
    id: 'wabash-cannonball',
    metadata: {
        name: 'Wabash Cannonball',
        bggId: 31730,
        hasScores: true,
        designer: 'John Bohrer',
        description:
            'Buy shares in five railroads and build their track west from the Atlantic coast toward Chicago, sharing in the dividends they pay. First published by Winsome Games.',
        year: '2007',
        minPlayers: 2,
        maxPlayers: 6,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        tags: [TitleTag.CubeRail, TitleTag.Winsome],
        beta: true,
        visibility: GameVisibility.Beta
    }
}
