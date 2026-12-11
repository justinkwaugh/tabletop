import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { MAX_PLAYERS, MIN_PLAYERS } from '../components/setup.js'
import { GAME_VERSION } from './version.js'

export const UrInfo: GameInfo = {
    id: 'ur-1830-bc',
    metadata: {
        name: 'Ur, 1830 BC',
        bggId: 2396,
        hasScores: true,
        designer: 'Jeroen Doumen, Joris Wiersinga',
        description:
            'Settle the land between the Tigris and the Euphrates, rule its states, and dig the canals that carry the rains to your fields before the Southern Peoples come. First published by Splotter Spellen.',
        year: '2001',
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        tags: [TitleTag.General],
        beta: true,
        visibility: GameVisibility.Beta
    }
}
