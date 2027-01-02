// Writes the harness's scenarios: `node scripts/build-scenarios.mjs` after building
// `@tabletop/zarcana`. Each position is set out by hand on a started game; the README says what
// each one is for.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultGameConfig, GameEngine, PlayerStatus } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import { Facing, Major, minorCard, Suit } from '@tabletop/card-territory'
import {
    Definition,
    deckCards,
    DOPPELGANGER,
    PORTAL,
    MachineState,
    newTurn,
    ZarcanaGameStateValidator,
    ZarcanaInfo,
    ZarcanaRuntime
} from '@tabletop/zarcana'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(ZarcanaRuntime)
const NAMES = ['Alice', 'Bob', 'Cleo', 'Dan', 'Eve', 'Finn']
const MASTER_SEED = '7a3e1d2b4a69788796a5b4c3d2e1f002'

const { Up, North, East, South, West } = Facing
const C = (rank) => minorCard(Suit.Cups, rank)
const R = (rank) => minorCard(Suit.Rods, rank)
const D = (rank) => minorCard(Suit.Coins, rank)
const S = (rank) => minorCard(Suit.Swords, rank)

// A piece id from its colour (0, 1, …), size (1–3) and which of the five.
const piece = (faction, size, index = 0) => faction * 15 + (size - 1) * 5 + index

// A game of `players` set out as given, colour `turn` choosing its option.
function position({
    players = 2,
    config = {},
    territories,
    pyramids,
    hands,
    discard = [],
    turn = 0,
    reshuffled = false
}) {
    const game = ZarcanaRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'zarcana',
            ownerId: 'owner',
            config: { ...defaultGameConfig(ZarcanaInfo.configurator?.options ?? []), ...config },
            players: NAMES.slice(0, players).map((name, index) => ({
                id: `player-${index + 1}`,
                name,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    const { startedGame, initialState: state } = engine.startGame(game, { masterSeed: MASTER_SEED })
    const used = new Set([...territories.flatMap((t) => t.slice(2)), ...hands.flat(), ...discard])
    state.board = {
        territories: territories.map(([x, y, ...layers]) => ({ x, y, layers })),
        pyramids: pyramids.map(([id, x, y, facing]) => ({ id, x, y, facing }))
    }
    // The players in the order they are named, whatever the seed drew: Alice the first colour.
    state.players.forEach((player, index) => {
        player.playerId = startedGame.players[index].id
        state.factions[index].playerId = player.playerId
    })
    state.factions.forEach((faction, index) => {
        faction.hand = [...(hands[index] ?? [])]
        faction.handCount = faction.hand.length
        delete faction.bid
        delete faction.hasBid
    })
    state.discard = [...discard]
    const deck = deckCards(config.extraCards === true).filter((id) => !used.has(id))
    state.deck = { items: deck, remaining: deck.length }
    state.bidderIds = []
    state.mandatoryBids = false
    state.reshuffled = reshuffled
    const faction = state.factions[turn]
    state.turn = newTurn()
    const order = state.factions.map(({ playerId }) => playerId)
    state.turnManager.turnOrder = [...order.slice(turn), ...order.slice(0, turn)]
    state.turnManager.series = [{ type: 'turn', playerId: faction.playerId, start: 0 }]
    state.machineState = MachineState.ChoosingOption
    state.activePlayerIds = [faction.playerId]
    if (!ZarcanaGameStateValidator.Check(state)) throw Error('A scenario state is invalid')
    return { game: startedGame, state }
}

function write(slug, name, setup) {
    const { game, state } = position(setup)
    const file = startingPositionFile({ slug, name, game, state })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

const square = (cards) =>
    cards.map((cardId, index) => [(index % 3) - 1, Math.floor(index / 3) - 1, cardId])

write('middle-game', 'Middle game', {
    territories: [
        ...square([
            C(4),
            Major.Chariot,
            S(7),
            R(3),
            Major.Moon,
            D(9),
            Major.Lovers,
            C(11),
            Major.Tower
        ]),
        [2, 0, R(8), Major.Sun]
    ],
    pyramids: [
        [piece(0, 1), -1, -1, Up],
        [piece(0, 2), 0, -1, East],
        [piece(0, 3), 0, 0, Up],
        [piece(0, 1, 1), -1, 1, North],
        [piece(1, 2), 1, -1, West],
        [piece(1, 1), 1, 0, Up],
        [piece(1, 3), 1, 1, Up],
        [piece(1, 1, 1), 2, 0, South]
    ],
    hands: [
        [Major.Fool, Major.Emperor, S(12), C(2), Major.Judgement],
        [R(5), D(6), Major.Star]
    ],
    discard: [D(2), S(3), C(7)]
})

write('extra-cards', 'Portal and Doppelganger', {
    config: { extraCards: true },
    territories: square([
        PORTAL,
        C(3),
        R(9),
        D(4),
        Major.WheelOfFortune,
        S(5),
        C(6),
        R(2),
        Major.World
    ]),
    pyramids: [
        [piece(0, 1), -1, -1, Up],
        [piece(0, 2), 0, 0, East],
        [piece(0, 1, 1), 1, 1, Up],
        [piece(1, 3), 1, -1, Up],
        [piece(1, 1), 0, 1, Up]
    ],
    hands: [
        [DOPPELGANGER, Major.HighPriestess, R(10)],
        [C(9), S(2)]
    ],
    discard: [Major.Devil]
})

write('call-the-end', 'Ready to call the end', {
    players: 3,
    reshuffled: true,
    territories: square([
        C(10),
        Major.Judgement,
        S(7),
        R(3),
        Major.Hermit,
        D(9),
        Major.Death,
        C(11),
        R(6)
    ]),
    pyramids: [
        [piece(0, 2), -1, -1, Up],
        [piece(0, 1), 0, -1, Up],
        [piece(1, 3), 1, -1, Up],
        [piece(1, 1), 0, 0, West],
        [piece(2, 2), -1, 1, Up],
        [piece(2, 1), 1, 1, North]
    ],
    hands: [[S(13), C(5)], [R(1), D(3)], [Major.Tower]]
})

// One for each power, on its own: Alice's medium pyramid stands on the card in the middle, turned
// as the power asks, with Bob's small one east of it, his large one north, his medium one west and
// her own small one on the south-east corner. The space south has nobody on it.
const POWERS = [
    ['suit-cups', C(3), Up],
    ['suit-rods', R(4), South],
    ['suit-coins', D(3), South],
    ['suit-swords', S(3), North],
    ['suit-royalty', S(13), South],
    ['major-00-fool', Major.Fool, Up],
    ['major-01-magician', Major.Magician, Up],
    ['major-02-high-priestess', Major.HighPriestess, Up],
    ['major-03-empress', Major.Empress, Up],
    ['major-04-emperor', Major.Emperor, East],
    ['major-05-hierophant', Major.Hierophant, North],
    ['major-06-lovers', Major.Lovers, East],
    ['major-07-chariot', Major.Chariot, Up],
    ['major-08-strength', Major.Strength, Up],
    ['major-09-hermit', Major.Hermit, Up],
    ['major-10-wheel-of-fortune', Major.WheelOfFortune, South],
    ['major-11-justice', Major.Justice, Up],
    ['major-12-hanged-man', Major.HangedMan, Up],
    ['major-13-death', Major.Death, North],
    ['major-14-temperance', Major.Temperance, East],
    ['major-15-devil', Major.Devil, Up],
    ['major-16-tower', Major.Tower, East],
    ['major-17-star', Major.Star, Up],
    ['major-18-moon', Major.Moon, East],
    ['major-19-sun', Major.Sun, South],
    ['major-20-judgement', Major.Judgement, Up],
    ['major-21-world', Major.World, Up],
    ['extra-portal', PORTAL, East],
    ['extra-doppelganger', DOPPELGANGER, Up]
]

for (const [slug, cardId, facing] of POWERS) {
    write(slug, slug, {
        config: { extraCards: cardId === PORTAL || cardId === DOPPELGANGER },
        territories: square([C(8), S(8), D(8), R(7), cardId, C(7), D(7), S(6), R(6)]).map(
            // A second major for the World to copy.
            (territory) =>
                cardId === Major.World && territory[2] === C(8) ? [-1, -1, Major.Hermit] : territory
        ),
        pyramids: [
            [piece(0, 2), 0, 0, facing],
            [piece(0, 1), 1, 1, Up],
            [piece(1, 1), 1, 0, Up],
            [piece(1, 3), 0, -1, South],
            [piece(1, 2), -1, 0, Up]
        ],
        hands: [
            [C(5), D(5)],
            [S(5), R(5), S(4)]
        ],
        // The Doppelganger is the Star, last discarded.
        discard: [R(2), S(2), cardId === Major.Star ? Major.Sun : Major.Star]
    })
}
