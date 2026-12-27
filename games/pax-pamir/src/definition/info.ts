import {
    BaseConfigurator,
    GameVisibility,
    TitleTag,
    type GameConfigurator,
    type GameInfo
} from '@tabletop/common'
import { MAX_PLAYERS, MIN_PLAYERS } from '../components/setup.js'
import { PaxGameConfig, PaxGameConfigOptions } from './gameConfig.js'
import { GAME_VERSION } from './version.js'

class PaxConfigurator
    extends BaseConfigurator<PaxGameConfig>
    implements GameConfigurator<PaxGameConfig>
{
    schema = PaxGameConfig
    options = PaxGameConfigOptions
}

export const PaxInfo: GameInfo = {
    id: 'pax-pamir',
    metadata: {
        name: 'Pax Pamir',
        bggId: 155255,
        hasScores: false,
        designer: 'Cole Wehrle, Phil Eklund',
        description:
            'Afghanistan, 1823. As the British and Russian empires close in, lead an Afghan faction through the Great Game: win over khans, spies and merchants, play the empires against each other, and be the one your empire owes the most when it is finally supreme. This is the first edition, played by its last living rules.',
        year: '2015',
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        defaultPlayerCount: 4,
        version: GAME_VERSION,
        tags: [TitleTag.Card],
        beta: true,
        visibility: GameVisibility.Public
    },
    configurator: new PaxConfigurator()
}
