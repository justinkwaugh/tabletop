import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type GameConfigOptions,
    type GameConfigurator
} from '@tabletop/common'
import { MapId } from '../components/mapId.js'

export type OstbahnGameConfig = Type.Static<typeof OstbahnGameConfig>
export const OstbahnGameConfig = Type.Object({
    map: Type.Optional(Type.Enum(MapId))
})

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
