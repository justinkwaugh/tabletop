import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { CannesConfigurator } from './config.js'
import { GAME_VERSION } from './version.js'

export const CannesInfo: GameInfo = {
    id: 'cannes',
    metadata: {
        name: 'Cannes: Stars, Scripts and Screens',
        bggId: 4318,
        hasScores: true,
        designer: 'Jeroen Doumen, Herman Haverkort, Tamara Jannink & Joris Wiersinga',
        description:
            'In Cannes, 2 to 4 small-time movie producers build up the coast around the festival tile by tile and work it through a network of only five contacts. Turn crowds into stars, chips into special effects and beer into scripts, join the right parties, tap into the old boys’ network, and release your movies while the public still wants them.',
        year: '2002',
        minPlayers: 2,
        maxPlayers: 4,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        beta: true,
        visibility: GameVisibility.Public,
        tags: [TitleTag.General]
    },
    configurator: new CannesConfigurator()
}
