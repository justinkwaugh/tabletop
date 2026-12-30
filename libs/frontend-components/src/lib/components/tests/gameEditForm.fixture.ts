import { mount } from 'svelte'
import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type BooleanConfigOption,
    type Game,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
import { info } from '@tabletop/common/test-fixtures/private-hand'
import { createHarnessAppContext } from '../../harness/harnessContext.js'
import { uiRuntime } from '../../model/tests/privateHandSession.fixture.js'
import Fixture from './GameEditForm.fixture.svelte'

class Configurator extends BaseConfigurator {
    schema = Type.Object({
        map: Type.String(),
        neutral: Type.Boolean(),
        planes: Type.Boolean(),
        trade: Type.Boolean()
    })
    options: GameConfigOptions = [
        {
            id: 'map',
            type: ConfigOptionType.List,
            name: 'Map',
            description: '',
            default: 'random',
            options: [
                { name: 'Coast', value: 'coast', playerCounts: [2] },
                { name: 'Random', value: 'random' },
                {
                    name: 'Egypt',
                    value: 'egypt',
                    playerCounts: [3],
                    requires: ['planes'],
                    suggests: ['trade']
                },
                { name: 'Rivers', value: 'rivers', playerCounts: [3, 4] }
            ]
        },
        {
            id: 'neutral',
            type: ConfigOptionType.Boolean,
            name: 'Neutral pieces',
            description: 'They compete for places.',
            default: true,
            playerCounts: [2]
        },
        ...['planes', 'trade'].map((id): BooleanConfigOption => ({
            id,
            type: ConfigOptionType.Boolean,
            name: id,
            description: '',
            default: false
        }))
    ]
}

const PICTURE =
    'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="30"/%3E'

const savedGames: Partial<Game>[] = []

export function savedConfig(): GameConfig | undefined {
    return savedGames.at(-1)?.config
}

export function savedGame(): Partial<Game> | undefined {
    return savedGames.at(-1)
}

export function mountGameEditForm(minPlayers = 2) {
    const app = createHarnessAppContext({
        info: {
            ...info,
            metadata: { ...info.metadata, minPlayers, maxPlayers: 5, defaultPlayerCount: 3 },
            thumbnailUrl: '',
            choicePictures: {
                map: { random: { url: PICTURE, examplePlayers: 4 }, egypt: { url: PICTURE } }
            },
            configurator: new Configurator()
        },
        runtime: async () => uiRuntime
    })
    app.gameService.createGame = async (game) => {
        savedGames.push(game)
        throw Error('The test keeps no games')
    }
    mount(Fixture, { target: document.body, props: { app, onsave: () => {} } })
}
