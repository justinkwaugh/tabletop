import { GameVisibility, type GameInfo } from '@tabletop/common'
import { PrairiePreferenceDefinition } from './preferences.js'
import { GAME_VERSION } from './version.js'

export const PrairieInfo: GameInfo = {
    id: 'prairie-railroads',
    metadata: {
        name: 'Prairie Railroads',
        bggId: 345,
        hasScores: true,
        designer: 'John Bohrer',
        description:
            'Invest in the railroads crossing Kansas: bid for shares, build track for the railroads you control and collect their dividends. Prairie Railroads is by John Bohrer, published by Winsome Games.',
        year: '1999',
        minPlayers: 3,
        maxPlayers: 5,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        beta: true,
        visibility: GameVisibility.Alpha
    },
    preferences: PrairiePreferenceDefinition
}
