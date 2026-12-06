import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { GAME_VERSION } from './version.js'
import { VoloConfigurator } from './config.js'
import { VoloPreferenceDefinition } from './preferences.js'

export const VoloInfo: GameInfo = {
    id: 'volo',
    metadata: {
        name: 'Volo',
        bggId: 83283,
        designer: 'Dieter Stein',
        description:
            'Volo is a 2-player game of flocking birds. Add birds to the sky or fly lines of them to join your flocks, and be first to gather all your birds into one flock.',
        year: '2010',
        minPlayers: 2,
        maxPlayers: 2,
        defaultPlayerCount: 2,
        version: GAME_VERSION,
        hasScores: false,
        tags: [TitleTag.Abstract],
        beta: true,
        visibility: GameVisibility.Alpha
    },
    configurator: new VoloConfigurator(),
    preferences: VoloPreferenceDefinition
}
