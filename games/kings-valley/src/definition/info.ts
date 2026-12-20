import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { KingsValleyConfigurator } from './config.js'
import { KingsValleyPreferenceDefinition } from './preferences.js'

export const KingsValleyInfo: GameInfo = {
    id: 'kings-valley',
    metadata: {
        name: "King's Valley",
        bggId: 86169,
        designer: 'Mitsuo Yamamoto',
        description:
            "King's Valley is a 2-player race to the centre of the board. Every piece slides like a chess queen but cannot stop until it meets the edge or another piece. Bring your king to rest in the valley at the centre to win, using your soldiers and your opponent's as stops, and don't let your own king be boxed in. Play the classic 5×5 board, the 7×7 Labyrinth with its pillar stones, the Moon Labyrinth whose pillars can be pushed, or a hexagonal board.",
        year: '2006',
        minPlayers: 2,
        maxPlayers: 2,
        defaultPlayerCount: 2,
        version: GAME_VERSION,
        hasScores: false,
        tags: [TitleTag.Abstract],
        beta: true,
        visibility: GameVisibility.Alpha
    },
    configurator: new KingsValleyConfigurator(),
    preferences: KingsValleyPreferenceDefinition
}
