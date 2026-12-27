import type { GameConfig } from '@tabletop/common'
import { BuildingType } from '../components/buildings.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedAntiquityPlayerState } from '../model/playerState.js'
import { firstCitySites } from '../model/setup.js'
import { put } from './position.js'
import { Table } from './table.js'

// The seats are in the order of play, so the last of them has city-1.
export function settled(count: number, config: GameConfig = {}, seed = 11): Table {
    const table = new Table(count, seed, config)
    while (table.hydrated.round() === 0) {
        const [center] = firstCitySites(table.hydrated)
        table.act(table.active, { type: ActionType.PlaceFirstCity, center })
    }
    return table
}

export function mannedHouses(player: HydratedAntiquityPlayerState, count: number) {
    for (let house = 1; house <= count; house++) {
        const index = house - 1
        put(player.estate, BuildingType.House, index % 7, index < 7 ? 0 : 6, { house })
    }
}
