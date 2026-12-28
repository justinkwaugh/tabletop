import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions,
    type GameConfigurator,
    type ListConfigOption
} from '@tabletop/common'
import {
    VariantIdsRomania,
    VariantPlayerCountsRomania,
    variantForRomania,
    type VariantRomania
} from '../variants.js'

const WholeMap = 'romania'

// The base game and the variants of §XI, each on its own board.
const boardOption: ListConfigOption = {
    id: 'board',
    type: ConfigOptionType.List,
    name: 'Board',
    description: 'The whole map or a variant board.',
    default: WholeMap,
    options: [
        {
            name: 'Romania',
            value: WholeMap,
            description: 'The base game. Two players play it on the Regatul României.'
        },
        {
            name: 'Transylvania',
            value: 'transylvania',
            description:
                'A short game: four companies, privates 1, 3, 5 and 8, three foreign investors and fewer trains.',
            playerCounts: [...VariantPlayerCountsRomania.transylvania]
        },
        {
            name: 'Regatul României',
            value: 'kingdom',
            description:
                'A long game on the Kingdom of Romania: eight companies, privates 1, 4, 5, 6 and 7, four foreign investors.',
            playerCounts: [...VariantPlayerCountsRomania.kingdom]
        },
        {
            name: 'Amira',
            value: 'amira',
            description:
                'The Regatul României with Amira, one more player run by the rules, who directs three companies founded as the game goes on. The Transylvanian Railways start on a red tile at Sibiu.',
            playerCounts: [...VariantPlayerCountsRomania.amira]
        }
    ],
    alwaysShow: true
}

const Schema = Type.Object(
    {
        board: Type.Optional(
            Type.Union(
                [Type.Literal(WholeMap), ...VariantIdsRomania.map((id) => Type.Literal(id))],
                { default: WholeMap }
            )
        )
    },
    { additionalProperties: false }
)

export const GameConfigRomania = {
    /** The variant a game of this many players plays, if not the base game (§XI). */
    variant: (config: GameConfig | undefined, playerCount: number): VariantRomania | undefined =>
        variantForRomania(typeof config?.board === 'string' ? config.board : undefined, playerCount)
}

export class ConfiguratorRomania extends BaseConfigurator implements GameConfigurator {
    schema = Schema
    options: GameConfigOptions = [boardOption]
}
