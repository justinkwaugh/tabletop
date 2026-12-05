import { EighteenXXPreferenceDefinition, EighteenXXSeries } from '@tabletop/18xx'
import { TitleTag, type GameInfo } from '@tabletop/common'
import { Configurator1850 } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const Info1850: GameInfo = {
    preferences: EighteenXXPreferenceDefinition,
    id: '1850',
    metadata: {
        name: '1850: The MidWest',
        bggId: 21182,
        hasScores: true,
        designer: 'Bill Dixon',
        year: '2005',
        description:
            'Chicago was the hub where the railroads of the Midwest met, and from it lines pushed out across the prairie to Minneapolis, Omaha, Kansas City and the iron of the Mesabi Range. Buy private companies, float the Burlington, the Milwaukee Road, the Great Northern and their rivals, and build west from the Mississippi in this 18xx for 2–6 players. Protect your share price when shares are dumped, redeem and reissue shares to buy trains, and claim the edges of the map with edge tokens; the richest player when the bank breaks wins.',
        minPlayers: 2,
        maxPlayers: 6,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        series: EighteenXXSeries,
        tags: [TitleTag.EighteenXX],
        beta: false
    },
    configurator: new Configurator1850()
}
