import { GameVisibility, TitleTag, type GameInfo } from '@tabletop/common'
import { AntiquityConfigurator } from './gameConfig.js'
import { AntiquityPreferenceDefinition } from './preferences.js'
import { GAME_VERSION } from './version.js'

export const AntiquityInfo: GameInfo = {
    id: 'antiquity',
    metadata: {
        name: 'Antiquity',
        bggId: 13122,
        hasScores: false,
        designer: 'Jeroen Doumen, Joris Wiersinga',
        description:
            'Found a city in Italy at the end of the Middle Ages and make it great before the land gives out. Lay out buildings street by street, send men to cut, farm, mine and fish, and hold off famine and pollution long enough to fulfill the wish of your patron saint.',
        year: '2004',
        minPlayers: 2,
        maxPlayers: 4,
        defaultPlayerCount: 3,
        version: GAME_VERSION,
        beta: true,
        visibility: GameVisibility.Public,
        tags: [TitleTag.General]
    },
    configurator: new AntiquityConfigurator(),
    preferences: AntiquityPreferenceDefinition
}
