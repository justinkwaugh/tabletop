import { countItems, MachineState, tileDefinition } from '@tabletop/cannes'
import { placingRods, playOn, producing, Table } from '@tabletop/cannes/testing'

const PLAYERS = ['ann', 'bob', 'cas', 'dee']
const BOTH = { pirateShip: true, storedTiles: true }

// Bots play from the start until the position shows what it is for. The first game that gets there
// is taken.
function find(isShown, { count = 4, config = {}, from = 1 } = {}) {
    for (let seed = from; seed < from + 60; seed++) {
        const table = new Table(PLAYERS.slice(0, count), { config, seed })
        playOn(table, seed, (now) => isShown(now.hydrated))
        if (table.state.machineState !== MachineState.EndOfGame) return table
    }
    throw Error('No game got there')
}

const inState = (machineState, more) => (state) =>
    state.machineState === machineState && more(state, state.turnHolder())

export const POSITIONS = {
    'first-turn': () => new Table(PLAYERS, { seed: 3 }),
    'two-players': () =>
        find(
            inState(MachineState.LayingTiles, ({ tiles }) => tiles.length === 12),
            { count: 2 }
        ),
    'lay-a-party': () =>
        find(
            inState(
                MachineState.LayingTiles,
                ({ tiles, turn }, { hand }) =>
                    tiles.length > 9 &&
                    turn.tiles === 0 &&
                    hand.filter((id) => (tileDefinition(id).invitations ?? []).length > 0).length >
                        1
            )
        ),
    'lay-another-or-place-rods': () =>
        find(
            inState(
                MachineState.LayingTiles,
                ({ tiles, turn }, { rods }) =>
                    tiles.length > 11 && turn.tiles === 1 && rods.length === 3
            )
        ),
    'move-rods': () =>
        find(
            inState(
                MachineState.LayingTiles,
                ({ tiles, turn }, { rods }) =>
                    tiles.length > 22 && turn.tiles === 1 && rods.length === 5
            )
        ),
    'real-estate-agent': () =>
        find(
            inState(
                MachineState.LayingTiles,
                (state, { playerId }) =>
                    state.tiles.length > 14 && state.turn.tiles === 0 && state.agents(playerId) > 0
            )
        ),
    'rulebook-placing-rods': () => placingRods().table,
    'rulebook-producing': () => producing().table,
    'release-movies': () =>
        find(
            inState(
                MachineState.Producing,
                (state, { playerId }) =>
                    state.tiles.length > 24 &&
                    countItems(state.moviesReady(playerId)) > 1 &&
                    state.canReleaseMovies(playerId, state.moviesReady(playerId))
            )
        ),
    'too-much-for-the-week': () =>
        find(
            inState(
                MachineState.Producing,
                (state, player) =>
                    countItems(player.schedule) > 7 &&
                    state.network(player.playerId).lots().length > 7
            )
        ),
    'golf-club': () =>
        find(
            inState(
                MachineState.Producing,
                (state, { playerId }) =>
                    state.tiles.length > 18 &&
                    state.cigars.length > 2 &&
                    state.mayPlaceCigar(playerId) &&
                    state.cigarPlaces(playerId).length > 3
            )
        ),
    'pirate-ship': () =>
        find(
            inState(
                MachineState.Producing,
                (state, { playerId, schedule }) =>
                    state.isAboard(playerId) &&
                    state.shipDestinations().length > 1 &&
                    schedule.star + schedule.script + schedule.effects > 0
            ),
            { config: BOTH }
        ),
    'send-the-pirate-ship': () =>
        find((state) => state.machineState === MachineState.MovingShip, { config: BOTH }),
    'store-a-tile': () =>
        find(
            inState(
                MachineState.LayingTiles,
                (state, { playerId, hand }) =>
                    state.tiles.length > 10 &&
                    state.turn.tiles === 0 &&
                    state.canStoreTile(playerId, hand[0])
            ),
            { config: BOTH }
        ),
    'last-tile': () =>
        find(
            inState(
                MachineState.LayingTiles,
                ({ drawPile, discardPile, turn }, { handCount }) =>
                    drawPile.isEmpty() &&
                    discardPile.isEmpty() &&
                    handCount === 1 &&
                    turn.tiles === 0
            )
        ),
    'game-over': () => playOn(new Table(PLAYERS, { seed: 11 }), 11)
}
