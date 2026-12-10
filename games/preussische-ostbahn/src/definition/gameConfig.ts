import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    BaseConfigurator,
    ConfigOptionType,
    assert,
    type GameConfig,
    type GameConfigOptions,
    type GameConfigurator
} from '@tabletop/common'
import { MapId } from '../components/map.js'

export type OstbahnGameConfig = Type.Static<typeof OstbahnGameConfig>
export const OstbahnGameConfig = Type.Object({
    map: Type.Optional(Type.Enum(MapId))
})

const OstbahnGameConfigValidator = Compile(OstbahnGameConfig)

export const OstbahnGameConfigOptions: GameConfigOptions = [
    {
        id: 'map',
        type: ConfigOptionType.List,
        name: 'Map',
        description: 'Which map to play on',
        default: MapId.PreussischeOstbahn,
        options: [
            { name: 'Preußische Ostbahn', value: MapId.PreussischeOstbahn },
            { name: 'France Rails', value: MapId.FranceRails },
            { name: 'Spain Rails', value: MapId.SpainRails }
        ],
        alwaysShow: true
    }
]

export class OstbahnConfigurator extends BaseConfigurator implements GameConfigurator {
    schema = OstbahnGameConfig
    options = OstbahnGameConfigOptions
}

export function readMapId(config: GameConfig): MapId {
    assert(
        OstbahnGameConfigValidator.Check(config),
        'Game configuration is not a Preußische Ostbahn setup'
    )
    return config.map ?? MapId.PreussischeOstbahn
}
