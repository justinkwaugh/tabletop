import { ActionSource, assert, assertExists } from '@tabletop/common'
import {
    TileEdges,
    continuePhaseChange,
    recordPrivatePowerUse,
    rotateTileFace,
    titleAction,
    type PhaseRules,
    type TileRotation
} from '@tabletop/18xx'
import { TasmanianRailwaysId } from './companies.js'
import { privatePowerCompany } from './privatePowers.js'
import * as Type from 'typebox'
import { TasmaniaHexIds1848, Map1848 } from './map.js'
import {
    TasmaniaPlacementState1848,
    requireState1848,
    type HydratedState1848,
    type StateHandler1848
} from './state.js'
import { TasmaniaTileId1848, TileSet1848 } from './tiles.js'

/** Whether the Tasmania tile lies on one of its two hexes. */
export function tasmaniaPlaced(state: Pick<HydratedState1848, 'tileInventory'>): boolean {
    return TasmaniaHexIds1848.some(
        (locationId) =>
            state.tileInventory.placements[locationId]?.definitionId === TasmaniaTileId1848
    )
}

/**
 * The ways the Tasmania tile may lie on a hex: its track may run neither off the map nor into the
 * other Tasmania hex (§7.4.7).
 */
export function tasmaniaRotations(locationId: string): TileRotation[] {
    const definition = TileSet1848.definitions.find((tile) => tile.id === TasmaniaTileId1848)
    assertExists(definition, 'The Tasmania tile is in the set')
    return TileEdges.filter((rotation) =>
        rotateTileFace(definition.face, rotation).paths.every((path) =>
            path.endpoints.every((end) => {
                if (end.kind !== 'edge') return true
                const neighbor = Map1848.neighbor(locationId, end.edge)
                return !!neighbor && !TasmaniaHexIds1848.includes(neighbor.id)
            })
        )
    )
}

const PlaceTasmaniaAction = titleAction('PlaceTasmania', {
    locationId: Type.String({ minLength: 1 }),
    rotation: Type.Integer({ minimum: 0, maximum: 5 })
})
export const PlaceTasmania = PlaceTasmaniaAction.schema
export type PlaceTasmania = Type.Static<typeof PlaceTasmania>
export const isPlaceTasmania = PlaceTasmaniaAction.is

/**
 * Whether the player may place the Tasmania tile now: as they must, once the first 5/5+ is bought
 * or its company goes into receivership, or for the operating company that holds it or whose
 * director does, besides its build, from the first 3-train (§4.1, §4.4).
 */
export function mayPlaceTasmania(state: HydratedState1848, playerId: string): boolean {
    if (tasmaniaPlaced(state)) return false
    if (state.machineState === TasmaniaPlacementState1848)
        return state.tasmaniaPlacerId === playerId
    return (
        state.machineState === 'LayingTrack' &&
        !!privatePowerCompany(state, TasmanianRailwaysId, playerId)
    )
}

/** The Tasmania tile goes on either light blue hex, its track facing the coast (§4.4, §7.4.7). */
export class HydratedPlaceTasmania extends PlaceTasmaniaAction.Base {
    declare playerId: string
    declare locationId: string
    declare rotation: number
    isValid(state: HydratedState1848): boolean {
        return (
            this.source === ActionSource.User &&
            mayPlaceTasmania(state, this.playerId) &&
            TasmaniaHexIds1848.includes(this.locationId) &&
            tasmaniaRotations(this.locationId).some((rotation) => rotation === this.rotation)
        )
    }
    apply(stateObject: object): void {
        const state = requireState1848(stateObject)
        assert(this.isValid(state), 'The Tasmania tile cannot be placed so')
        const [piece] = TileSet1848.availablePieces(state.tileInventory, TasmaniaTileId1848)
        assertExists(piece, 'The Tasmania tile is unplaced')
        const rotation = TileEdges.find((edge) => edge === this.rotation)
        assertExists(rotation, 'A rotation is a tile edge')
        state.tileInventory = TileSet1848.replace(state.tileInventory, {
            locationId: this.locationId,
            placement: { pieceId: piece.id, definitionId: TasmaniaTileId1848, rotation },
            returnPrevious: false
        })
        if (state.machineState !== TasmaniaPlacementState1848)
            recordPrivatePowerUse(state, TasmanianRailwaysId)
        delete state.tasmaniaPlacerId
    }
}

export function tasmaniaPlacementHandler(phaseRules: PhaseRules): StateHandler1848 {
    return {
        isValidAction: (action, context) =>
            action instanceof HydratedPlaceTasmania && action.isValid(context.gameState),
        validActionsForPlayer: (playerId, context) =>
            context.gameState.tasmaniaPlacerId === playerId ? [PlaceTasmaniaAction.type] : [],
        enter(context) {
            const playerId = context.gameState.tasmaniaPlacerId
            if (playerId) context.gameState.activePlayerIds = [playerId]
        },
        // A placement forced by a receivership resumes the round; one by a phase, its change.
        onAction: (_action, context) =>
            context.gameState.phaseChange
                ? continuePhaseChange(context.gameState, phaseRules)
                : 'OperatingSet'
    }
}

export const TasmaniaActions1848 = [
    PlaceTasmaniaAction.define((action) => new HydratedPlaceTasmania(action))
]
