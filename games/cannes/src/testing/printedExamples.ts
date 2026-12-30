import { emptyStock, Genre } from '../components/goods.js'
import { type Hex, type Link, linkFrom, neighborAt, type Side } from '../components/hexes.js'
import { MachineState } from '../definition/states.js'
import { Table } from './table.js'

export const BLACK = 'ann'
const RED = 'bob'

// The sides of a hex as the rulebook draws it, standing on a flat edge.
interface Compass {
    up: Side
    upRight: Side
    downRight: Side
    down: Side
    downLeft: Side
    upLeft: Side
}

export interface Place {
    hex: Hex
    to(side: Side): Place
    link(side: Side): Link
}

function placeAt(hex: Hex): Place {
    return {
        hex,
        to: (side) => placeAt(neighborAt(hex, side)),
        link: (side) => linkFrom(hex, side)
    }
}

// "Example placing rods", pages 26 and 27 of the rulebook. Red has two rods where they are drawn.
export function placingRods() {
    const side: Compass = { up: 1, upRight: 2, downRight: 3, down: 4, downLeft: 5, upLeft: 0 }
    const cannesA = placeAt({ q: 1, r: 0 })
    const cannesB = placeAt({ q: 0, r: 0 })
    const cannesD = placeAt({ q: -1, r: 1 })
    const agent = cannesA.to(side.downLeft)
    const beer = agent.to(side.up)
    const people = agent.to(side.down)
    const partyLeft = people.to(side.down)
    const computer = partyLeft.to(side.down)
    const chip = cannesA.to(side.down)
    const golf = chip.to(side.down)
    const actionStudio = golf.to(side.down)
    const chipBelow = actionStudio.to(side.down)
    const partyMiddle = cannesB.to(side.down)
    const script = partyMiddle.to(side.down)
    const girlieStudio = script.to(side.down)
    const effects = cannesD.to(side.up)
    const partyRight = cannesD.to(side.down)
    const crowd = partyRight.to(side.down)
    const reviewer = crowd.to(side.down)
    const star = reviewer.to(side.down)

    const table = new Table(['ann', 'bob', 'cas', 'dee'], {
        startingPositions: { playerIds: ['ann', 'bob', 'cas', 'dee'] }
    }).arrange((state) => {
        const lay = (tileId: string, { hex }: Place, turns: Side = 0) =>
            state.tiles.push({ tileId, hex, turns })
        lay('for-sale.1', agent)
        lay('beer-1.1', beer)
        lay('people-1.1', people)
        lay('party-1-invite-a.1', partyLeft, 2)
        lay('computer.1', computer)
        lay('chip-2.1', chip)
        lay('golf-left.1', golf)
        lay('studio-action.1', actionStudio)
        lay('chip-1.1', chipBelow)
        lay('party-2-invites-b.1', partyMiddle)
        lay('script.1', script)
        lay('studio-girlie.1', girlieStudio)
        lay('special-effects.1', effects)
        lay('party-1-invite-b.1', partyRight)
        lay('people-1.2', crowd)
        lay('contract.1', reviewer)
        lay('star.1', star)
        const rods = (playerId: string, links: Link[]) => {
            const player = state.players.find((one) => one.playerId === playerId)
            if (player) player.rods = links
        }
        rods(BLACK, [
            chip.link(side.upLeft),
            chip.link(side.upRight),
            chip.link(side.downRight),
            chip.link(side.downLeft)
        ])
        rods(RED, [girlieStudio.link(side.up), girlieStudio.link(side.upLeft)])
        state.cigars = [
            people.link(side.downRight),
            golf.link(side.down),
            girlieStudio.link(side.downRight)
        ]
        state.machineState = MachineState.Networking
        state.turn.tiles = 1
    })
    const allowed = {
        A: [
            agent.link(side.up),
            agent.link(side.upRight),
            agent.link(side.down),
            chip.link(side.up),
            chip.link(side.down)
        ],
        B: [cannesA.link(side.upLeft), effects.link(side.downLeft), effects.link(side.down)],
        C: [crowd.link(side.up), crowd.link(side.upLeft)],
        D: [
            reviewer.link(side.up),
            reviewer.link(side.upLeft),
            reviewer.link(side.downLeft),
            reviewer.link(side.down)
        ],
        E: [script.link(side.upLeft), script.link(side.downLeft), chipBelow.link(side.up)],
        F: [computer.link(side.upRight)]
    }
    return { table, allowed }
}

export function producing() {
    const side: Compass = { up: 5, upRight: 0, downRight: 1, down: 2, downLeft: 3, upLeft: 4 }
    const cannes = placeAt({ q: 1, r: 0 })
    const partyRight = cannes.to(side.up)
    const partyChip = cannes.to(side.upLeft)
    const partyPeople = partyChip.to(side.upLeft)
    const partyMiddle = partyChip.to(side.up)
    const star = partyMiddle.to(side.upLeft)
    const computer = star.to(side.upLeft)
    const script = star.to(side.downLeft)
    const golf = partyMiddle.to(side.up)
    const girlieStudio = partyMiddle.to(side.upRight)
    const reviewer = golf.to(side.upRight)
    const beer = script.to(side.down)
    const beers = beer.to(side.downRight)
    const chip = beers.to(side.downLeft)
    const beerBelow = chip.to(side.downRight)

    const table = new Table(['ann', 'bob', 'cas'], {
        startingPositions: { playerIds: ['ann', 'bob', 'cas'] }
    }).arrange((state) => {
        const lay = (tileId: string, { hex }: Place, turns: Side = 0) =>
            state.tiles.push({ tileId, hex, turns })
        lay('party-1-invite-a.1', partyRight)
        lay('party-chip.1', partyChip)
        lay('party-people.1', partyPeople)
        lay('party-2-invites-a.1', partyMiddle, 2)
        lay('star.1', star)
        lay('computer.1', computer)
        lay('script.1', script)
        lay('golf-left.1', golf)
        lay('studio-girlie.1', girlieStudio)
        lay('contract.1', reviewer)
        lay('beer-1.1', beer)
        lay('beer-2.1', beers)
        lay('chip-1.1', chip)
        lay('beer-1.2', beerBelow)
        const [black] = state.players
        black.rods = [
            computer.link(side.downRight),
            star.link(side.downRight),
            partyMiddle.link(side.upRight),
            girlieStudio.link(side.upLeft),
            golf.link(side.upRight)
        ]
        black.schedule = { ...emptyStock(), people: 3, star: 1, [Genre.Girlie]: 1 }
        state.cigars = [
            star.link(side.downLeft),
            script.link(side.down),
            beers.link(side.downLeft),
            chip.link(side.downRight)
        ]
        state.popularity = { action: 14, girlie: 13, sciFi: 13 }
        state.machineState = MachineState.Networking
        state.turn.tiles = 1
    })
    return { table, cigarA: beer.link(side.downRight), cigarB: cannes.link(side.up) }
}
