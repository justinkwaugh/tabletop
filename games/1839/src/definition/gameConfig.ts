import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions,
    type GameConfigurator
} from '@tabletop/common'

const beginnersSetupOption: BooleanConfigOption = {
    id: 'beginnersSetup',
    type: ConfigOptionType.Boolean,
    name: 'Beginners’ setup',
    description:
        'Albert Voombergh never comes with the AMS, HIJSM, NBDS or ZHESM, as recommended for players new to 1839.',
    default: true
}

const Schema = Type.Object(
    {
        beginnersSetup: Type.Optional(Type.Boolean({ default: beginnersSetupOption.default }))
    },
    { additionalProperties: false }
)

export const GameConfig1839 = { schema: Schema }

/** Whether the hardest majors are kept from Albert Voombergh (§4). */
export function beginnersSetup(config: GameConfig): boolean {
    const chosen = config[beginnersSetupOption.id]
    return typeof chosen === 'boolean' ? chosen : beginnersSetupOption.default
}

export class Configurator1839 extends BaseConfigurator implements GameConfigurator {
    schema = Schema
    options: GameConfigOptions = [beginnersSetupOption]
}
