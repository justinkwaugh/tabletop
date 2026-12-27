import { TitleTag, GameVisibility, type GameInfo } from '@tabletop/common'
import { CoiffeurJassConfigurator, PlayerCount } from './config.js'
import { CoiffeurJassPreferenceDefinition } from './preferences.js'
import { GAME_VERSION } from './version.js'

export const CoiffeurJassInfo: GameInfo = {
    id: 'coiffeur-jass',
    metadata: {
        name: 'Coiffeur Jass',
        designer: 'Traditional',
        description:
            'A Swiss trick-taking compendium for three, each for themselves. Every player plays each contract once: the four trump suits, Obenabe, Undenufe, Slalom, Gustav and two Jokers. Choose your contract wisely or pass it on: at the end, the best score in each contract’s row collects sticks and the worst collects potatoes.',
        year: 'Traditional',
        minPlayers: PlayerCount,
        maxPlayers: PlayerCount,
        defaultPlayerCount: PlayerCount,
        version: GAME_VERSION,
        hasScores: true,
        tags: [TitleTag.Card],
        beta: true,
        visibility: GameVisibility.Beta
    },
    configurator: new CoiffeurJassConfigurator(),
    preferences: CoiffeurJassPreferenceDefinition
}
