import { EighteenXXPreferenceDefinition, EighteenXXSeries } from '@tabletop/18xx'
import { TitleTag, GameVisibility, type GameInfo } from '@tabletop/common'
import { Configurator1848 } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const Info1848: GameInfo = {
    preferences: EighteenXXPreferenceDefinition,
    id: '1848',
    metadata: {
        name: '1848: Australia',
        bggId: 32424,
        hasScores: true,
        designer: 'Helmut Ohley & Leonhard Orgler',
        year: '2021',
        description:
            'Railways across a continent of three gauges, for 3–6 players: privates sold by falling price, eight state railways that borrow from a Bank of England the players own, gauge breaks that shorten every run, the long haul of the Ghan to Alice Springs, and receivership for any company whose loans drive its price off the chart.',
        minPlayers: 3,
        maxPlayers: 6,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        series: EighteenXXSeries,
        tags: [TitleTag.EighteenXX],
        beta: true,
        visibility: GameVisibility.Beta
    },
    configurator: new Configurator1848()
}
