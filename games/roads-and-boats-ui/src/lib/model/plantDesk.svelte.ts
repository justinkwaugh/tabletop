import {
    ActionType,
    FirePlant,
    LeavePlant,
    MachineState,
    fuelFor,
    plantsAskedNow,
    type Building,
    type Fuel
} from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export type ColdPlant = { readonly plant: Building; readonly fuels: readonly Fuel[] }

export class PlantDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    open: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.FiringPlants
    )
    plants: ColdPlant[] = $derived.by(() => {
        const { gameState, land, me } = this.session
        if (!this.open || !me) return []
        return plantsAskedNow(gameState, land)
            .filter(({ playerId }) => playerId === me.playerId)
            .map(({ plantId }) => {
                const plant = gameState.building(plantId)
                return { plant, fuels: fuelFor(gameState, me.playerId, plant, land) }
            })
    })

    async fire(plantId: string, { from, good }: Fuel) {
        const { session } = this
        if (!session.canAct(ActionType.FirePlant)) return
        await session.submit(session.createPlayerAction(FirePlant, { plantId, from, good }))
    }

    async leaveCold(plantId: string) {
        const { session } = this
        if (!session.canAct(ActionType.LeavePlant)) return
        await session.submit(session.createPlayerAction(LeavePlant, { plantId }))
    }
}
