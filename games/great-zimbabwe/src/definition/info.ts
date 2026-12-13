import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { MAX_PLAYERS, MIN_PLAYERS } from '../components/setup.js'
import { ZimbabweConfigurator } from './configurator.js'
import { GAME_VERSION } from './version.js'

export const ZimbabweInfo: GameInfo = {
    id: 'great-zimbabwe',
    metadata: {
        name: 'The Great Zimbabwe',
        bggId: 111341,
        hasScores: true,
        designer: 'Jeroen Doumen, Joris Wiersinga',
        description:
            'Raise the tallest monuments in southern Africa. Give away cattle for the right to move first, settle craftsmen by the clay, wood, ivory and diamonds they work, and carry their ritual goods to your stones. Every god and specialist you take moves your own finishing line further off.',
        year: '2012',
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        tags: [TitleTag.General],
        beta: true,
        visibility: GameVisibility.Beta
    },
    configurator: new ZimbabweConfigurator()
}
