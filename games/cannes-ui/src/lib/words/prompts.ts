import {
    countItems,
    MachineState,
    RODS_PER_TURN,
    TILES_DRAWN,
    tileDefinition,
    type HydratedCannesGameState
} from '@tabletop/cannes'
import type { CannesGameSession } from '$lib/model/session.svelte.js'

function layingWords(session: CannesGameSession): string {
    const { tile, site, siteTurns, closesTurn, mayLeaveTiles, me } = session
    if (tile !== undefined) {
        const name = tileDefinition(tile).name.toLowerCase()
        if (!site) return `Choose where to lay the ${name}.`
        const then = closesTurn ? 'confirm to end your turn' : 'confirm'
        return siteTurns.length > 1
            ? `Turn the ${name} as you like, then ${then}.`
            : `Lay the ${name} here? This ends your turn.`
    }
    if (!mayLeaveTiles) return 'Choose a tile to lay.'
    const more = session.tilesToLay
    if (more === 0 || session.lifted) return networkWords(session)
    const rods = !session.rodsOpen
        ? 'Produce'
        : me && me.rodsLeft() > 0
          ? 'Place rods'
          : 'Move rods'
    if (closesTurn) return `${rods}, or lay a last tile.`
    return `${rods}, or lay ${more === 1 ? 'one more tile' : `up to ${more} more tiles`}.`
}

function networkWords({ me, lifted, gameState }: CannesGameSession): string {
    if (lifted) return 'Choose where the rod goes.'
    const { rods } = gameState.turn
    if (me?.rodsLeft() === 0) {
        return rods === 0
            ? `Choose up to ${RODS_PER_TURN} rods to move, or produce.`
            : 'Choose one more rod to move, or produce.'
    }
    return rods === 0
        ? `Place up to ${RODS_PER_TURN} rods, or produce.`
        : 'Place one more rod, or produce.'
}

function producingWords(session: CannesGameSession): string {
    if (session.chosen('cigar')) return 'Choose where to place the cigar.'
    const { me, tooMany } = session
    if (session.packing && me) return `Choose ${me.goodsRoom()} goods to keep.`
    if (session.choosesMovies) return 'Choose the movies to release.'
    if (tooMany > 0 && me) {
        return `Make what you like. You can keep ${me.goodsRoom()} of ${countItems(me.schedule)}.`
    }
    if (session.canRelease || session.workshops.some(({ ready }) => ready !== undefined)) {
        return 'Make what you like, then end your turn.'
    }
    return 'Nothing more to make. End your turn.'
}

export function promptFor(session: CannesGameSession): string {
    switch (session.machineState) {
        case MachineState.LayingTiles:
            return layingWords(session)
        case MachineState.Networking:
            return networkWords(session)
        case MachineState.Producing:
            return producingWords(session)
        case MachineState.MovingShip:
            return 'Choose the party the pirate ship sails to.'
        default:
            return ''
    }
}

export function waitingWords({ machineState, turn }: HydratedCannesGameState): string {
    switch (machineState) {
        case MachineState.DrawingTiles:
            return `Draws ${TILES_DRAWN} tiles.`
        case MachineState.LayingTiles:
            return turn.tiles === 0 ? 'Is choosing a tile to lay.' : 'Has laid a tile.'
        case MachineState.Networking:
            return 'Is seeing to the network.'
        case MachineState.Producing:
            return 'Is producing.'
        case MachineState.MovingShip:
            return 'Is sending the pirate ship to another party.'
        default:
            return ''
    }
}

export function lastTurnWords(
    state: HydratedCannesGameState,
    { isBrief }: { isBrief: boolean }
): string | undefined {
    if (state.result !== undefined || !state.endsThisTurn()) return undefined
    if (isBrief) return 'Final turn'
    return state.cigarsLeft() === 0
        ? 'Final turn: the last cigar is out'
        : 'Final turn: every tile is laid'
}
