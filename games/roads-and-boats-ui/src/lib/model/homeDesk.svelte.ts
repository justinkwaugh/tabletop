import {
    ActionType,
    ChooseHome,
    MachineState,
    homePlaces,
    type PlaceId
} from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export class HomeDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    places: PlaceId[] = $derived.by(() =>
        this.session.acting && this.session.machineState === MachineState.ChoosingHomes
            ? homePlaces(this.session.gameState, this.session.land)
            : []
    )

    async settle(place: PlaceId) {
        const { session } = this
        if (!session.canAct(ActionType.ChooseHome) || !this.places.includes(place)) return
        await session.submit(session.createPlayerAction(ChooseHome, { place }))
    }
}
