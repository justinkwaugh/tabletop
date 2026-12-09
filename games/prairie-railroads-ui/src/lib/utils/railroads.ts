import { assertExists } from '@tabletop/common'
import { RAILROADS, type RailroadDefinition, type RailroadId } from '@tabletop/prairie-railroads'

const BY_ID = new Map(RAILROADS.map((railroad) => [railroad.id, railroad]))

export function railroadDefinition(railroadId: RailroadId): RailroadDefinition {
    const found = BY_ID.get(railroadId)
    assertExists(found, `Unknown railroad ${railroadId}`)
    return found
}
