import { EighteenXXPreferenceDefinition, EighteenXXSeries } from '@tabletop/18xx'
import { TitleTag, GameVisibility, type GameInfo } from '@tabletop/common'
import { ConfiguratorRomania } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const InfoRomania: GameInfo = {
    preferences: EighteenXXPreferenceDefinition,
    id: '1880-romania',
    metadata: {
        name: '1880 Romania',
        bggId: 458806,
        hasScores: true,
        designer: 'Leonhard Orgler',
        year: '2026',
        description:
            'A shorter 1880 for 2–6 players, from the Danube to the Carpathians. Stock rounds break into the operating rounds whenever a kind of train runs out, building rights ration track by phase, foreign investors build towards their companies, and the Communist phase freezes the share prices. Two players play on the Transylvania or Regatul României board, or with Amira, a third player run by the rules.',
        minPlayers: 2,
        maxPlayers: 6,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        series: EighteenXXSeries,
        tags: [TitleTag.EighteenXX],
        beta: true,
        visibility: GameVisibility.Beta
    },
    configurator: new ConfiguratorRomania()
}
