import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { MAX_PLAYERS, MIN_PLAYERS } from '../components/setup.js'
import { FoodChainConfigurator } from './configurator.js'
import { FoodChainPreferenceDefinition } from './preferences.js'
import { GAME_VERSION } from './version.js'

export const FoodChainInfo: GameInfo = {
    id: 'food-chain-magnate',
    metadata: {
        name: 'Food Chain Magnate',
        bggId: 175914,
        hasScores: true,
        designer: 'Jeroen Doumen, Joris Wiersinga',
        description:
            'Build a fast food chain from a single restaurant. Hire and train the staff of your company, stir up a craving for burgers, pizza and drinks in the houses around town, and undercut your rivals at dinnertime. The richest chain when the bank runs dry wins.',
        year: '2015',
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        tags: [TitleTag.General],
        beta: true,
        visibility: GameVisibility.Beta
    },
    configurator: new FoodChainConfigurator(),
    preferences: FoodChainPreferenceDefinition
}
