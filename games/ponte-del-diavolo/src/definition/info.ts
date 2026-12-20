import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { PonteConfigurator } from './config.js'
import { PontePreferenceDefinition } from './preferences.js'

export const PonteInfo: GameInfo = {
    id: 'ponte-del-diavolo',
    metadata: {
        name: 'Ponte del Diavolo',
        bggId: 27172,
        designer: 'Martin Ebel',
        description:
            'Ponte del Diavolo is a 2-player game of building land in the Venetian lagoon. Each turn place two tiles of your colour, or one bridge between two of your tiles. Four tiles joined side to side make an island, which may not touch another of its colour. At the end, each network of islands joined by bridges scores more the more islands it holds.',
        year: '2007',
        minPlayers: 2,
        maxPlayers: 2,
        defaultPlayerCount: 2,
        version: GAME_VERSION,
        hasScores: true,
        beta: true,
        tags: [TitleTag.Abstract],
        visibility: GameVisibility.Beta
    },
    configurator: new PonteConfigurator(),
    preferences: PontePreferenceDefinition
}
