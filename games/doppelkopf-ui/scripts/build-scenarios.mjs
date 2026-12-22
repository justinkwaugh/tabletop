// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    GameKind,
    HydratedDoppelkopfGameState,
    MachineState,
    winningPlay
} from '@tabletop/doppelkopf'
import { setHands, startReserving } from '@tabletop/doppelkopf/testing'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
// Named in seat order from Forehand.
const Names = ['Anna', 'Bert', 'Cora', 'Dirk']

const copies = (face) => [`${face}-1`, `${face}-2`]

function write(slug, name, session) {
    const seats = new HydratedDoppelkopfGameState(structuredClone(session.state)).seats()
    const file = startingPositionFile({
        slug,
        name,
        game: {
            ...session.game,
            players: session.game.players.map((player) => ({
                ...player,
                name: Names[seats.indexOf(player.id)]
            }))
        },
        state: session.state
    })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

// The seats from Forehand get these hands, filled from the rest of the pack.
function dealt(config, hands) {
    const session = startReserving(config)
    setHands(session, hands)
    return session
}

function answer(session, reservations) {
    for (const reservation of reservations) {
        session.reserve(reservation)
    }
}

// Three trumps, the rest plain.
const PoorHand = [
    'hearts-10-1',
    'diamonds-A-1',
    'clubs-J-1',
    ...['clubs-A', 'clubs-10', 'clubs-K', 'clubs-9'].flatMap(copies),
    'spades-A-1'
]

// Plain cards, so nobody holds both Queens of Clubs by chance.
const besides = (cards, faces) => [...cards, ...faces.flatMap(copies)].slice(0, 12)

// Forehand has a Hochzeit, already named; the next player holds both Dullen.
{
    const session = dealt({}, [
        besides(
            ['clubs-Q-1', 'clubs-Q-2'],
            ['clubs-A', 'clubs-10', 'clubs-K', 'spades-A', 'spades-10']
        ),
        copies('hearts-10')
    ])
    answer(session, [GameKind.Hochzeit, undefined, undefined, undefined])
    write('hochzeit', 'Hochzeit', session)
}

// Forehand holds three trumps, as the reservation round starts.
write('armut', 'Armut', dealt({}, [PoorHand]))

// Forehand holds five nines and three trumps: Armut or a Misdeal.
write(
    'five-nines',
    'Five nines',
    dealt({}, [
        [
            ...['clubs-9', 'spades-9'].flatMap(copies),
            'hearts-9-1',
            'hearts-10-1',
            'diamonds-A-1',
            'clubs-J-1',
            ...['clubs-A', 'clubs-10'].flatMap(copies)
        ]
    ])
)

// Schweine and Hyperschweine on, a normal game in play: Forehand holds both Aces of Diamonds and
// leads, the next player both Nines of Diamonds.
{
    const session = dealt({ schweine: true, hyperschweine: true }, [
        besides(copies('diamonds-A'), ['clubs-A', 'clubs-10', 'clubs-K', 'clubs-9', 'spades-A']),
        besides(copies('diamonds-9'), ['spades-10', 'spades-K', 'spades-9', 'hearts-A', 'hearts-K'])
    ])
    answer(session, [undefined, undefined, undefined, undefined])
    write('schweine', 'Schweine', session)
}

// Two cards left each. Anna and Cora hold the Dullen, and showed themselves Re with the Queens of
// Clubs; Anna leads.
{
    const session = startReserving({})
    answer(session, [undefined, undefined, undefined, undefined])
    const state = new HydratedDoppelkopfGameState(structuredClone(session.state))
    const seats = state.seats()
    const [anna, bert, cora, dirk] = seats
    const kept = {
        [anna]: ['hearts-10-1', 'spades-A-1'],
        [bert]: ['spades-10-1', 'spades-K-1'],
        [cora]: ['hearts-10-2', 'clubs-9-1'],
        [dirk]: ['spades-9-1', 'spades-K-2']
    }
    const held = new Set([...Object.values(kept).flat(), 'clubs-Q-1', 'clubs-Q-2'])
    const rest = state.players
        .flatMap((player) => player.hand ?? [])
        .filter((cardId) => !held.has(cardId))
        .sort()
    // Ten tricks played: Cora's Queen of Clubs in the first, Anna's in the last, which she wins.
    const pools = Object.fromEntries(seats.map((playerId) => [playerId, []]))
    rest.forEach((cardId, i) => pools[seats[i % 4]].push(cardId))
    const extra = (playerId) => (playerId === anna || playerId === cora ? 1 : 0)
    seats.forEach((playerId) => (pools[playerId] = pools[playerId].slice(0, 10 - extra(playerId))))
    const spare = rest.filter((cardId) => !Object.values(pools).flat().includes(cardId))
    seats
        .filter((playerId) => pools[playerId].length < 10 - extra(playerId))
        .forEach((playerId) => {
            while (pools[playerId].length < 10 - extra(playerId))
                pools[playerId].push(spare.shift())
        })
    pools[cora].unshift('clubs-Q-2')
    pools[anna].push('clubs-Q-1')
    const tricks = []
    let leaderId = anna
    for (let t = 0; t < 10; t++) {
        const order = [0, 1, 2, 3].map((step) => seats[(seats.indexOf(leaderId) + step) % 4])
        const plays = order.map((playerId) => ({ playerId, cardId: pools[playerId][t] }))
        const { playerId: winnerId } = winningPlay(plays, { secondDulleWins: true })
        tricks.push({ plays, winnerId })
        leaderId = winnerId
    }
    session.edit((draft) => {
        for (const player of draft.players) {
            player.hand = [...kept[player.playerId]]
            player.handCount = 2
        }
        draft.tricks = tricks
        draft.trick = { leaderId, plays: [] }
        draft.activePlayerIds = [leaderId]
    })
    if (session.state.machineState !== MachineState.Playing || leaderId !== anna) {
        throw new Error(`The Dullen position is wrong: ${leaderId} leads`)
    }
    write('last-trick-dullen', 'Last trick Dullen', session)
}
