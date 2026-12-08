import { TitleTag, type GameInfo } from '@tabletop/common'
import { BridgesConfigurator } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const BridgesInfo: GameInfo = {
    id: 'bridges',
    metadata: {
        name: 'Bridges of Shangri-La',
        bggId: 8190,
        hasScores: true,
        designer: 'Leo Colovini',
        description:
            'Lead a guild of scholars schooled in seven mystical disciplines. Install masters in the mountain-top villages of Shangri-La, recruit students, and send them across the bridges to settle in neighbouring villages and displace the scholars of rival guilds. Every bridge falls once it is crossed, and when a village has lost its last bridge it is at peace.',
        year: '2003',
        minPlayers: 2,
        maxPlayers: 4,
        defaultPlayerCount: 3,
        version: GAME_VERSION,
        tags: [TitleTag.General],
        beta: false
    },
    configurator: new BridgesConfigurator()
}
