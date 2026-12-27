import { TitleTag, GameVisibility, type GameInfo } from '@tabletop/common'
import { DoppelkopfConfigurator, PlayerCount } from './config.js'
import { DoppelkopfPreferenceDefinition } from './preferences.js'
import { GAME_VERSION } from './version.js'

export const DoppelkopfInfo: GameInfo = {
    id: 'doppelkopf',
    metadata: {
        name: 'Doppelkopf',
        designer: 'Traditional',
        description:
            'The classic German trick-taking game for four. The Queens of Clubs are secret partners: find out who is on your side, then raise the stakes with announcements. Best played live: every trick needs a card from each player, so asynchronous games move quite slowly.',
        year: '19th century',
        minPlayers: PlayerCount,
        maxPlayers: PlayerCount,
        defaultPlayerCount: PlayerCount,
        version: GAME_VERSION,
        tags: [TitleTag.Card],
        beta: true,
        visibility: GameVisibility.Beta
    },
    configurator: new DoppelkopfConfigurator(),
    preferences: DoppelkopfPreferenceDefinition
}
