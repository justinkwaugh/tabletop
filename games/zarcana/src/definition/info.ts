import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { ZarcanaConfigurator } from './config.js'
import { ZarcanaPreferenceDefinition } from './preferences.js'

export const ZarcanaInfo: GameInfo = {
    id: 'zarcana',
    metadata: {
        name: 'Zarcana',
        bggId: 10996,
        designer: 'John Cooper',
        publisher: {
            name: 'Looney Labs',
            url: 'https://store.looneylabs.com/products/pyramid-arcade',
            sellsGame: true
        },
        description:
            'Zarcana is a game of war, journeys, growth, life and death played with Looney Pyramids on a board of tarot cards. Each turn, one of your pyramids uses the power of the card it stands on or one you play from your hand: grow, move, build new territory, attack, or work the magic of the major arcana. When the game is called to an end, the territories you alone hold score their value.',
        year: '1996',
        minPlayers: 2,
        maxPlayers: 6,
        defaultPlayerCount: 3,
        version: GAME_VERSION,
        hasScores: true,
        tags: [TitleTag.Abstract],
        beta: true,
        visibility: GameVisibility.Alpha
    },
    configurator: new ZarcanaConfigurator(),
    preferences: ZarcanaPreferenceDefinition
}
