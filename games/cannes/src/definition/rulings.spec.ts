import { describe, expect, it } from 'vitest'
import { emptyStock, Good } from '../components/goods.js'
import { type Link, linkFrom, neighborAt, type Side } from '../components/hexes.js'
import type { CannesProjectedState } from '../model/gameState.js'
import { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const PLAYERS = ['ann', 'bob', 'cas']
const EAST = { q: 2, r: 0 }

function table(change: (state: CannesProjectedState) => void, config = {}): Table {
    return new Table(PLAYERS, {
        config,
        startingPositions: { playerIds: PLAYERS }
    }).arrange(change)
}

function hold(state: CannesProjectedState, tileIds: string[], seat = 0) {
    const player = state.players[seat]
    player.hand = tileIds
    player.handCount = tileIds.length
}

const lay = (tileId: string, q: number, r: number, turns: Side = 0) => ({
    tileId,
    hex: { q, r },
    turns
})

describe('laying tiles', () => {
    it('ends the turn with a second tile, or lets the player see to the network after one', () => {
        const start = table((state) => hold(state, ['chip-1.1', 'beer-1.1', 'people-1.1']))
        start.act(ActionType.LayTile, lay('chip-1.1', 2, 0))
        expect(start.accepts(ActionType.StartProducing)).toBe(true)
        start.act(ActionType.LayTile, lay('beer-1.1', 3, 0))
        expect(start.actor).toBe('bob')
        expect(start.hydrated.getPlayerState('ann').handCount).toBe(0)
        expect(start.state.discardPile.items).toEqual(['people-1.1'])
    })

    it('makes a player lay at least one tile', () => {
        const start = table((state) => hold(state, ['chip-1.1', 'beer-1.1', 'people-1.1']))
        expect(start.accepts(ActionType.StartProducing)).toBe(false)
        const link = { q: 0, r: 0, side: 0 }
        expect(start.accepts(ActionType.PlaceRod, { link })).toBe(false)
    })

    it('needs a neighbor that is already there', () => {
        const start = table((state) => hold(state, ['chip-1.1']))
        expect(start.accepts(ActionType.LayTile, lay('chip-1.1', 3, 0))).toBe(false)
        expect(start.accepts(ActionType.LayTile, lay('chip-1.1', 1, 0))).toBe(false)
    })

    it('gives another tile for a real estate agent with a rod on it', () => {
        const agent = linkFrom(EAST, 3)
        const start = table((state) => {
            hold(state, ['chip-1.1', 'beer-1.1', 'people-1.1'])
            state.tiles = [lay('for-sale.1', 2, 0)]
            state.players[0].rods = [agent]
        })
        start.act(ActionType.LayTile, lay('chip-1.1', 3, 0))
        start.act(ActionType.LayTile, lay('beer-1.1', 4, 0))
        expect(start.actor).toBe('ann')
        expect(start.accepts(ActionType.StartProducing)).toBe(true)
        start.act(ActionType.LayTile, lay('people-1.1', 5, 0))
        expect(start.actor).toBe('bob')
    })

    // BGG 1137562: the phone line alone does not give the agent's tile.
    it('gives nothing for an agent reached only by phone', () => {
        const start = table((state) => {
            hold(state, ['chip-1.1', 'beer-1.1', 'people-1.1'])
            state.tiles = [lay('contract.1', 2, 0), lay('for-sale.1', -1, 0)]
            state.players[0].rods = [linkFrom(EAST, 3)]
        })
        expect(start.hydrated.agents('ann')).toBe(0)
    })

    it('never lays a party with an invitation to another party', () => {
        const start = table((state) => {
            state.tiles = [lay('party-0-invites.1', 2, 0)]
            hold(state, ['party-1-invite-a.1'])
        })
        const turns = start.hydrated.town().turnsAllowed('party-1-invite-a.1', { q: 3, r: 0 })
        // The invitation is on side 2 as printed; the other party lies on side 3.
        expect(turns).toEqual([0, 2, 3, 4, 5])
    })

    it('shuffles the discarded tiles once the draw pile is empty', () => {
        const start = table((state) => {
            hold(state, ['chip-1.1', 'chip-1.2', 'chip-1.3'])
            state.drawPile = { items: ['beer-1.1'], remaining: 1 }
            state.discardPile = { items: ['people-1.1', 'people-1.2'], remaining: 2 }
        })
        start.act(ActionType.LayTile, lay('chip-1.1', 2, 0))
        start.act(ActionType.LayTile, lay('chip-1.2', 3, 0))
        const bob = start.hydrated.getPlayerState('bob')
        expect(bob.handCount).toBe(3)
        expect(bob.knownHand()).toContain('beer-1.1')
        expect(start.state.drawPile.remaining).toBe(1)
        expect(start.state.discardPile.remaining).toBe(0)
    })
})

describe('the network', () => {
    const networking = (change: (state: CannesProjectedState) => void) =>
        table((state) => {
            state.tiles = [lay('chip-1.1', 2, 0), lay('beer-1.1', 3, 0), lay('people-1.1', -1, 0)]
            state.turn.tiles = 1
            state.machineState = MachineState.Networking
            change(state)
        })

    it('goes on to producing after two rods', () => {
        const start = networking(() => undefined)
        start.act(ActionType.PlaceRod, { link: linkFrom(EAST, 3) })
        start.act(ActionType.PlaceRod, { link: linkFrom(EAST, 0) })
        expect(start.state.machineState).toBe(MachineState.Producing)
        expect(start.hydrated.getPlayerState('ann').schedule).toMatchObject({ chip: 1, beer: 1 })
    })

    it('lets a later rod start anywhere the network reaches, and nowhere else', () => {
        const start = networking((state) => {
            state.players[0].rods = [linkFrom(EAST, 0)]
        })
        expect(start.accepts(ActionType.PlaceRod, { link: linkFrom({ q: -1, r: 0 }, 0) })).toBe(
            false
        )
        expect(start.accepts(ActionType.PlaceRod, { link: linkFrom(EAST, 3) })).toBe(true)
    })

    it('never puts two rods between the same hexes', () => {
        const start = networking((state) => {
            state.players[1].rods = [linkFrom(EAST, 0)]
        })
        expect(start.accepts(ActionType.PlaceRod, { link: linkFrom(EAST, 0) })).toBe(false)
    })

    it('moves a rod only once all five are out, and only one the network can spare', () => {
        const line = Array.from({ length: 6 }, (_, step) => ({ q: 2 + step, r: 0 }))
        const rods: Link[] = line.slice(0, 5).map((hex) => linkFrom(hex, 0))
        const start = networking((state) => {
            state.tiles = line.map((hex, index) => ({
                tileId: `chip-1.${index + 1}`,
                hex,
                turns: 0
            }))
            state.tiles[4].tileId = 'beer-1.1'
            state.tiles[5].tileId = 'beer-1.2'
            state.players[0].rods = rods.slice(0, 4)
        })
        const west = linkFrom(EAST, 3)
        expect(start.accepts(ActionType.MoveRod, { from: rods[3], to: west })).toBe(false)
        start.arrange((state) => {
            state.players[0].rods = rods
        })
        expect(start.accepts(ActionType.PlaceRod, { link: west })).toBe(false)
        expect(start.accepts(ActionType.MoveRod, { from: rods[2], to: west })).toBe(false)
        expect(start.accepts(ActionType.MoveRod, { from: rods[4], to: west })).toBe(true)
        // It may not hang from where it was taken.
        const beyond = neighborAt(line[5], 1)
        start.arrange((state) => {
            state.tiles.push({ tileId: 'people-1.1', hex: beyond, turns: 0 })
        })
        const loose = linkFrom(line[5], 1)
        expect(start.accepts(ActionType.MoveRod, { from: rods[4], to: loose })).toBe(false)
    })
})

describe('producing', () => {
    const producing = (change: (state: CannesProjectedState) => void, config = {}) =>
        table((state) => {
            state.turn.tiles = 1
            state.machineState = MachineState.Producing
            change(state)
        }, config)

    it('takes each supplier once a turn', () => {
        const start = table((state) => {
            state.tiles = [lay('people-2.1', 2, 0), lay('golf-left.1', 1, 1), lay('beer-2.1', 3, 0)]
            state.players[0].rods = [linkFrom(EAST, 2)]
            state.turn.tiles = 1
            state.machineState = MachineState.Networking
        })
        start.act(ActionType.StartProducing)
        expect(start.hydrated.getPlayerState('ann').schedule.people).toBe(2)
        start.act(ActionType.PlaceCigar, { link: linkFrom(EAST, 0) })
        expect(start.hydrated.getPlayerState('ann').schedule).toMatchObject({ people: 0, beer: 2 })
    })

    it('keeps cigars off tiles with a phone', () => {
        const start = producing((state) => {
            state.tiles = [lay('contract.1', 2, 0), lay('golf-left.1', 1, 1)]
            state.players[0].rods = [linkFrom({ q: 1, r: 1 }, 5)]
            state.players[0].schedule.people = 2
        })
        expect(start.accepts(ActionType.PlaceCigar, { link: linkFrom(EAST, 3) })).toBe(false)
    })

    it('stops the reviewer at 15 and the drop at 6', () => {
        const start = producing((state) => {
            state.tiles = [lay('contract.1', 2, 0)]
            state.players[0].rods = [linkFrom(EAST, 3)]
            state.players[0].schedule = { ...emptyStock(), beer: 2, action: 3 }
            state.popularity = { action: 7, girlie: 15, sciFi: 13 }
        })
        expect(start.accepts(ActionType.TreatReviewer, { genre: 'girlie' })).toBe(false)
        start.act(ActionType.ReleaseMovies, { movies: { action: 3, girlie: 0, sciFi: 0 } })
        expect(start.hydrated.getPlayerState('ann').score).toBe(21)
        expect(start.state.popularity.action).toBe(6)
    })

    it('keeps five things at the end of the turn', () => {
        const start = producing((state) => {
            state.players[0].schedule = { ...emptyStock(), beer: 4, chip: 2, action: 1 }
        })
        expect(start.accepts(ActionType.EndTurn, { discards: { beer: 1 } })).toBe(false)
        expect(start.accepts(ActionType.EndTurn, { discards: { star: 2 } })).toBe(false)
        start.act(ActionType.EndTurn, { discards: { beer: 1, chip: 1 } })
        expect(start.hydrated.getPlayerState('ann').schedule).toMatchObject({ beer: 3, chip: 1 })
    })

    it('ends the game with the turn in which the tenth cigar is placed', () => {
        const start = producing((state) => {
            state.tiles = [lay('golf-left.1', 2, 0), lay('beer-1.1', 3, 0)]
            state.players[0].rods = [linkFrom(EAST, 3)]
            state.players[0].schedule.people = 2
            state.cigars = Array.from({ length: 9 }, (_, index) => ({
                q: 20 + index,
                r: 9,
                side: 0
            }))
        })
        start.act(ActionType.PlaceCigar, { link: linkFrom(EAST, 0) })
        expect(start.state.machineState).toBe(MachineState.Producing)
        start.act(ActionType.EndTurn, { discards: {} })
        expect(start.state.machineState).toBe(MachineState.EndOfGame)
    })

    it('gives a tie to the tied player who would have had the next turn', () => {
        const start = producing((state) => {
            state.drawPile = { items: [], remaining: 0 }
            hold(state, [])
            state.players.forEach((player) => (player.score = 13))
        })
        start.act(ActionType.EndTurn, { discards: {} })
        expect(start.state.winningPlayerIds).toEqual(['bob'])
    })
})

describe('the pirate ship', () => {
    const config = { pirateShip: true }

    it('comes to the second party and leaves when parties join', () => {
        const start = table((state) => {
            state.tiles = [lay('party-0-invites.1', 2, 0)]
            hold(state, ['party-beer.1', 'party-0-invites.2', 'chip-1.1'])
        }, config)
        start.act(ActionType.LayTile, lay('party-beer.1', -1, 0))
        expect(start.state.shipAt).toBe('party-beer.1')
        start.arrange((state) => {
            state.tiles = [lay('party-0-invites.1', 2, 0), lay('party-beer.1', 2, -2)]
        })
        start.act(ActionType.LayTile, lay('party-0-invites.2', 2, -1))
        expect(start.state.shipAt).toBeUndefined()
    })

    it('earns 4 million a pre-release, and the player to the left moves the ship', () => {
        const start = table((state) => {
            state.tiles = [
                lay('party-2-invites-b.1', 2, 0),
                lay('party-beer.1', -1, 0),
                lay('party-people.1', 0, 1)
            ]
            state.tiles[2] = lay('party-people.1', 1, -2)
            state.shipAt = 'party-2-invites-b.1'
            state.players[0].rods = [linkFrom(EAST, 3)]
            state.players[0].schedule = { ...emptyStock(), [Good.Star]: 1, [Good.Script]: 1 }
            state.turn.tiles = 1
            state.machineState = MachineState.Producing
        }, config)
        start.act(ActionType.ShowPreRelease, { good: Good.Star })
        expect(start.hydrated.getPlayerState('ann').score).toBe(4)
        expect(start.actor).toBe('bob')
        expect(start.accepts(ActionType.MoveShip, { tileId: 'party-2-invites-b.1' })).toBe(false)
        start.act(ActionType.MoveShip, { tileId: 'party-people.1' })
        expect(start.actor).toBe('ann')
        expect(start.accepts(ActionType.ShowPreRelease, { good: Good.Script })).toBe(false)
    })

    it('sails by itself to the only other party', () => {
        const start = table((state) => {
            state.tiles = [lay('party-2-invites-b.1', 2, 0), lay('party-beer.1', -1, 0)]
            state.shipAt = 'party-2-invites-b.1'
            state.players[0].rods = [linkFrom(EAST, 3)]
            state.players[0].schedule = { ...emptyStock(), [Good.Star]: 1 }
            state.turn.tiles = 1
            state.machineState = MachineState.Producing
        }, config)
        start.act(ActionType.ShowPreRelease, { good: Good.Star })
        expect(start.actor).toBe('ann')
        expect(start.state.shipAt).toBe('party-beer.1')
    })
})

describe('stored tiles', () => {
    const storing = (change: (state: CannesProjectedState) => void) =>
        table(
            (state) => {
                state.tiles = [lay('chip-1.1', 2, 0)]
                state.players[0].rods = [linkFrom(EAST, 3)]
                hold(state, ['beer-1.1', 'people-1.1', 'star.1'])
                change(state)
            },
            { storedTiles: true }
        )

    it('takes a tile from the hand onto the schedule as one of the tiles laid', () => {
        const start = storing(() => undefined)
        start.act(ActionType.StoreTile, { tileId: 'star.1' })
        expect(start.state.players[0]).toMatchObject({ storedTile: 'star.1', handCount: 2 })
        expect(start.accepts(ActionType.StoreTile, { tileId: 'beer-1.1' })).toBe(false)
        start.act(ActionType.StartProducing)
        start.arrange((state) => {
            state.players[0].schedule = { ...emptyStock(), beer: 4 }
        })
        expect(start.accepts(ActionType.EndTurn, { discards: {} })).toBe(false)
        expect(start.accepts(ActionType.EndTurn, { discards: { beer: 1 } })).toBe(true)
    })

    it('needs a rod on the map and two free days', () => {
        const without = storing((state) => {
            state.players[0].rods = []
        })
        expect(without.accepts(ActionType.StoreTile, { tileId: 'star.1' })).toBe(false)
        const full = storing((state) => {
            state.players[0].schedule.beer = 4
        })
        expect(full.accepts(ActionType.StoreTile, { tileId: 'star.1' })).toBe(false)
    })

    it('lays a stored tile later', () => {
        const start = storing((state) => {
            state.players[0].storedTile = 'script.1'
        })
        start.act(ActionType.LayTile, lay('script.1', 3, 0))
        expect(start.state.players[0].storedTile).toBeUndefined()
        expect(start.state.players[0].handCount).toBe(3)
    })
    it('lays a stored tile in the turn it was stored, as another of the tiles laid', () => {
        const start = storing(() => undefined)
        start.act(ActionType.StoreTile, { tileId: 'star.1' })
        start.act(ActionType.LayTile, lay('star.1', 3, 0))
        expect(start.state.tiles.map(({ tileId }) => tileId)).toContain('star.1')
        expect(start.state.players[0].storedTile).toBeUndefined()
        expect(start.state.activePlayerIds).toEqual([start.state.players[1].playerId])
    })
})
