import * as Type from 'typebox'
import { DIMENSIONS, Dimension, Specs, specsOf } from '../components/dimensions.js'
import { StationKind, StationType } from '../components/stations.js'
import { Vehicle, VehicleCounts, vehicleCounts } from '../components/vehicles.js'
import { mainlineOf, type FactoryLayout, type PlacedStation } from './factory.js'
import type { HydratedHorselessGameState } from './gameState.js'
import type { HydratedHorselessPlayerState } from './playerState.js'

export enum WindowSize {
    Small = 'small',
    Medium = 'medium',
    Large = 'large'
}

export const WINDOW_SIZES: Record<WindowSize, { width: number; height: number }> = {
    [WindowSize.Small]: { width: 2, height: 1 },
    [WindowSize.Medium]: { width: 2, height: 2 },
    [WindowSize.Large]: { width: 3, height: 3 }
}

/** What a dealer's sales brochure says. */
export type Brochure = Type.Static<typeof Brochure>
export const Brochure = Type.Object({
    dealerId: Type.String(),
    type: Type.Enum(StationType),
    specs: Specs,
    // How many vehicles of each type the adjacent mainlines make in a year.
    makes: VehicleCounts,
    window: Type.Enum(WindowSize),
    meetsMinimums: Type.Boolean()
})

export function vehicleOf(state: HydratedHorselessGameState, mainline: PlacedStation): Vehicle {
    return state.introductory ? Vehicle.Family : mainlineOf(mainline.type).vehicle
}

function windowFor(marketing: number): WindowSize {
    if (marketing === 0) return WindowSize.Small
    return marketing === 1 ? WindowSize.Medium : WindowSize.Large
}

export function dealerSpecs(layout: FactoryLayout, dealerId: string): Specs {
    const mainlines = layout
        .stationsBeside(dealerId, StationKind.Mainline)
        .map(({ id }) => layout.mainlineSpecs(id))
    return specsOf((dimension: Dimension) =>
        mainlines.length === 0 ? 0 : Math.min(...mainlines.map((specs) => specs[dimension]))
    )
}

export function brochureOf(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    layout: FactoryLayout,
    dealer: PlacedStation
): Brochure {
    const mainlines = layout.stationsBeside(dealer.id, StationKind.Mainline)
    const marketing = layout
        .stationsBeside(dealer.id, StationKind.Department)
        .filter(({ type }) => type === StationType.Marketing).length
    const specs = dealerSpecs(layout, dealer.id)
    return {
        dealerId: dealer.id,
        type: dealer.type,
        specs,
        makes: vehicleCounts(
            (vehicle) =>
                mainlines.filter((mainline) => vehicleOf(state, mainline) === vehicle).length *
                player.assembly
        ),
        window: windowFor(marketing),
        meetsMinimums: DIMENSIONS.every(
            (dimension) => specs[dimension] >= state.minimums[dimension]
        )
    }
}

/** How many vehicles of each type a player has for sale this year, through whichever dealership. */
export function waresOf(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState
): VehicleCounts {
    const layout = player.layout()
    const open = brochuresOf(state, player, layout).filter(({ meetsMinimums }) => meetsMinimums)
    const lines = new Map(
        open
            .flatMap(({ dealerId }) => layout.stationsBeside(dealerId, StationKind.Mainline))
            .map((mainline) => [mainline.id, vehicleOf(state, mainline)])
    )
    return vehicleCounts(
        (vehicle) => [...lines.values()].filter((made) => made === vehicle).length * player.assembly
    )
}

export function brochuresOf(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    layout: FactoryLayout = player.layout()
): Brochure[] {
    return layout
        .stationsOf(StationKind.Dealer)
        .map((dealer) => brochureOf(state, player, layout, dealer))
}
