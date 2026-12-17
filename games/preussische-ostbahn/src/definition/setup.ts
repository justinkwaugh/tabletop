import { Compile } from 'typebox/compile'
import { assert, type GameConfig } from '@tabletop/common'
import { MapId } from '../components/mapId.js'
import { OstbahnGameConfig } from './gameConfig.js'

const OstbahnGameConfigValidator = Compile(OstbahnGameConfig)

export function readMapId(config: GameConfig): MapId {
    assert(
        OstbahnGameConfigValidator.Check(config),
        'Game configuration is not a Preußische Ostbahn setup'
    )
    return config.map ?? MapId.PreussischeOstbahn
}
