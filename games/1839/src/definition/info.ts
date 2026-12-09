import { EighteenXXPreferenceDefinition, EighteenXXSeries } from '@tabletop/18xx'
import { GameVisibility, type GameInfo } from '@tabletop/common'
import { Configurator1839 } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const Info1839: GameInfo = {
    preferences: EighteenXXPreferenceDefinition,
    id: '1839',
    metadata: {
        // While the designer still tries it; later just 1839.
        name: '1839 (prototype)',
        hasScores: true,
        designer: 'J C Lawrence',
        year: '2026',
        description:
            'Railways of the Netherlands, for 2–4 players: privates sold by falling price, major and local companies on two markets, directors who buy back what others sell, trains that rust fast, and a government railway that takes in every company its director would rather abandon.',
        minPlayers: 2,
        maxPlayers: 4,
        defaultPlayerCount: 3,
        version: GAME_VERSION,
        series: EighteenXXSeries,
        beta: true,
        visibility: GameVisibility.Alpha
    },
    configurator: new Configurator1839()
}
