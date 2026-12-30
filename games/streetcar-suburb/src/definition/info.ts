import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { StreetcarConfigurator } from './config.js'
import { StreetcarPreferenceDefinition } from './preferences.js'

export const StreetcarInfo: GameInfo = {
    id: 'streetcar-suburb',
    metadata: {
        name: 'Streetcar Suburb',
        bggId: 355847,
        designer: 'Drew Edwards',
        description:
            "Streetcar Suburb is a 2-player game of zoning reform. It's against the law to build housing or transit in this wealthy neighbourhood. Each turn, draw two connected lines along the streets, one player's for streetcars and the other's for bikes, and remove one single-family housing limit. Wherever an empty lot has exactly three houses around it, an apartment building goes up, its colour and height set by those houses. At the end, each house you removed scores a point for every cube of its colour your lines reach, less a penalty for each separate line.",
        year: '2022',
        minPlayers: 2,
        maxPlayers: 2,
        defaultPlayerCount: 2,
        version: GAME_VERSION,
        hasScores: true,
        beta: true,
        tags: [TitleTag.Abstract],
        visibility: GameVisibility.Public
    },
    configurator: new StreetcarConfigurator(),
    preferences: StreetcarPreferenceDefinition
}
