import { TitleTag, GameVisibility, type GameInfo } from '@tabletop/common'
import { PlayerCount, ViraConfigurator } from './config.js'
import { ViraPreferenceDefinition } from './preferences.js'
import { GAME_VERSION } from './version.js'

export const ViraInfo: GameInfo = {
    id: 'vira',
    metadata: {
        name: 'Vira',
        designer: 'Traditional',
        description:
            'The classic Swedish trick-taking game for three. Bid for the right to play alone against the other two, improve your hand from the stock, and take the tricks you promised, or none at all in misär. Played for chips: betar from the pool and pinnar from your opponents.',
        year: '18th century',
        minPlayers: PlayerCount,
        maxPlayers: PlayerCount,
        defaultPlayerCount: PlayerCount,
        version: GAME_VERSION,
        hasScores: true,
        tags: [TitleTag.Card],
        beta: true,
        visibility: GameVisibility.Beta
    },
    configurator: new ViraConfigurator(),
    preferences: ViraPreferenceDefinition
}
