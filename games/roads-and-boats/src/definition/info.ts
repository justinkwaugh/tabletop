import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { RoadsAndBoatsConfigurator } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

export const RoadsAndBoatsInfo: GameInfo = {
    id: 'roads-and-boats',
    metadata: {
        name: 'Roads & Boats',
        bggId: 875,
        designer: 'Jeroen Doumen, Joris Wiersinga',
        description:
            'Start with three donkeys, two geese and a few boards, and build an economy on a map of land and water. Everything lies on the board, and whoever stands beside it can use it: roads, factories and goods belong to nobody. Turn wood and stone into boats, trucks, gold and stock, and lay bricks in the wonder that ends the game.',
        year: '1999',
        minPlayers: 1,
        maxPlayers: 6,
        defaultPlayerCount: 3,
        version: GAME_VERSION,
        beta: true,
        visibility: GameVisibility.Public,
        tags: [TitleTag.General]
    },
    configurator: new RoadsAndBoatsConfigurator()
}
