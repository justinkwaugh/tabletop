import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { ZarkCityPreferenceDefinition } from './preferences.js'

export const ZarkCityInfo: GameInfo = {
    id: 'zark-city',
    metadata: {
        name: 'Zark City',
        bggId: 35003,
        designer: 'Andrew Looney',
        publisher: {
            name: 'Looney Labs',
            url: 'https://store.looneylabs.com/products/pyramid-arcade',
            sellsGame: true
        },
        description:
            'Zark City builds an ever-growing city of numbered cards, and Looney Pyramids show who holds each block. Draw, build, grow, spawn and move, attack with your face cards, or fly a whole block with an ace. Be the only one on three joined cards that make three of a kind or a run in one suit, and you win.',
        year: '2008',
        minPlayers: 2,
        maxPlayers: 5,
        defaultPlayerCount: 3,
        version: GAME_VERSION,
        hasScores: false,
        tags: [TitleTag.Abstract],
        beta: true,
        visibility: GameVisibility.Beta
    },
    preferences: ZarkCityPreferenceDefinition
}
