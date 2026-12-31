// Writes the harness's scenarios: `node scripts/build-scenarios.mjs` after building
// `@tabletop/zark-city`. Each position is set out by hand on a started game; the README says what
// each one is for.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GameEngine, PlayerStatus } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ACE,
    ALL_CARDS,
    cardOf,
    Definition,
    isNumberCard,
    JACK,
    KING,
    MachineState,
    QUEEN,
    rankOf,
    suitOf,
    ZarkCityGameStateValidator,
    ZarkCityRuntime,
    ZarkSuit
} from '@tabletop/zark-city'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(ZarkCityRuntime)
const NAMES = ['Alice', 'Bob', 'Cleo', 'Dan', 'Eve']
const MASTER_SEED = '8b3e1d2b4a69788796a5b4c3d2e1f003'
const { Stars, Spades, Hearts, Clubs, Diamonds } = ZarkSuit

// A piece id from its colour (0, 1, …), size (1–3) and which of the three.
const piece = (faction, size, index = 0) => faction * 9 + (size - 1) * 3 + index

// A game of `players` just started, every player to bid.
function started(players = 2) {
    const game = ZarkCityRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'zark-city',
            ownerId: 'owner',
            config: {},
            players: NAMES.slice(0, players).map((name, index) => ({
                id: `player-${index + 1}`,
                name,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    const { startedGame, initialState } = engine.startGame(game, { masterSeed: MASTER_SEED })
    return { game: startedGame, state: initialState }
}

// A game of `players` set out as given, colour `turn` about to take its option; the cards not set out
// are in the deck, but for all over `inDeck`, which are discarded.
function position({ players = 2, territories, pyramids, hands, turn = 0, inDeck = Infinity }) {
    const { game, state } = started(players)
    const used = new Set([...territories.map((t) => t[2]), ...hands.flat()])
    state.board = {
        territories: territories.map(([x, y, cardId]) => ({ x, y, cardId })),
        pyramids: pyramids.map(([id, x, y]) => ({ id, x, y }))
    }
    state.factions.forEach((faction, index) => {
        faction.hand = [...(hands[index] ?? [])]
        faction.handCount = faction.hand.length
        delete faction.bid
        delete faction.starter
        delete faction.hasBid
    })
    const left = ALL_CARDS.filter((id) => !used.has(id))
    const deck = left.slice(0, inDeck)
    state.discard = left.slice(deck.length)
    state.deck = { items: deck, remaining: deck.length }
    const faction = state.factions[turn]
    const order = state.turnManager.turnOrder
    const at = order.indexOf(faction.playerId)
    state.turnManager.turnOrder = [...order.slice(at), ...order.slice(0, at)]
    state.turnManager.series = [{ type: 'turn', playerId: faction.playerId, start: 0 }]
    state.machineState = MachineState.ChoosingOption
    state.activePlayerIds = [faction.playerId]
    if (!ZarkCityGameStateValidator.Check(state)) throw Error('A scenario state is invalid')
    return { game, state }
}

function write(slug, name, { game, state }) {
    const file = startingPositionFile({ slug, name, game, state })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

write(
    'near-a-win',
    'Near a win',
    position({
        territories: [
            [0, 0, cardOf(Hearts, 7)],
            [1, 0, cardOf(Clubs, 7)],
            [1, 1, cardOf(Stars, 7)],
            [0, 1, cardOf(Spades, 4)],
            [2, 0, cardOf(Diamonds, 9)],
            [-1, 0, cardOf(Hearts, 5)]
        ],
        pyramids: [
            [piece(0, 1), 0, 0],
            [piece(0, 2), 1, 0],
            [piece(0, 1, 1), 1, 0],
            [piece(1, 2), 2, 0],
            [piece(1, 1), -1, 0]
        ],
        hands: [
            [cardOf(Diamonds, 3), cardOf(Stars, KING), cardOf(Hearts, ACE)],
            [cardOf(Clubs, 2), cardOf(Spades, QUEEN)]
        ]
    })
)

write(
    'crowded-card',
    'Crowded card',
    position({
        players: 3,
        territories: [
            [0, 0, cardOf(Spades, 8)],
            [1, 0, cardOf(Spades, 9)],
            [0, 1, cardOf(Diamonds, 2)]
        ],
        pyramids: [
            [piece(0, 1), 0, 0],
            [piece(0, 2), 0, 0],
            [piece(0, 3), 0, 0],
            [piece(1, 1), 0, 0],
            [piece(1, 3), 0, 0],
            [piece(2, 2), 0, 0],
            [piece(2, 1), 1, 0],
            [piece(1, 2), 0, 1]
        ],
        hands: [
            [cardOf(Spades, 10), cardOf(Clubs, JACK), cardOf(Clubs, QUEEN)],
            [cardOf(Hearts, 6)],
            [cardOf(Stars, 4)]
        ]
    })
)

write(
    'court-cards',
    'Court cards',
    position({
        territories: [
            [0, 0, cardOf(Hearts, KING)],
            [1, 0, cardOf(Clubs, QUEEN)],
            [2, 0, cardOf(Spades, JACK)],
            [0, 1, cardOf(Stars, QUEEN)],
            [1, 1, cardOf(Diamonds, KING)],
            [2, 1, cardOf(Hearts, JACK)],
            [-1, 0, cardOf(Hearts, 10)],
            [3, 0, cardOf(Clubs, 9)]
        ],
        pyramids: [
            [piece(0, 1), 0, 0],
            [piece(0, 3), 1, 0],
            [piece(1, 2), 1, 0],
            [piece(1, 1), 2, 0],
            [piece(1, 3), 1, 1]
        ],
        hands: [
            [
                cardOf(Stars, KING),
                cardOf(Spades, QUEEN),
                cardOf(Clubs, JACK),
                cardOf(Diamonds, 10),
                cardOf(Hearts, QUEEN)
            ],
            [cardOf(Clubs, 2)]
        ]
    })
)

write('opening-bids', 'Opening bids', started(3))

write(
    'attack-every-size',
    'Attack every size',
    position({
        territories: [
            [0, 0, cardOf(Hearts, 7)],
            [-1, 0, cardOf(Clubs, 3)],
            [1, 0, cardOf(Diamonds, 8)],
            [0, 1, cardOf(Spades, 4)],
            [1, 1, cardOf(Stars, 2)]
        ],
        pyramids: [
            [piece(0, 2), 0, 0],
            [piece(1, 1), -1, 0],
            [piece(1, 2), 1, 0],
            [piece(1, 3), 0, 1]
        ],
        hands: [
            [
                cardOf(Stars, KING),
                cardOf(Hearts, QUEEN),
                cardOf(Spades, JACK),
                cardOf(Clubs, JACK),
                cardOf(Hearts, ACE),
                cardOf(Stars, 8)
            ],
            [cardOf(Clubs, 2), cardOf(Spades, QUEEN)]
        ]
    })
)

write(
    'hatch',
    'Hatch',
    position({
        territories: [
            [0, 0, cardOf(Hearts, 7)],
            [1, 0, cardOf(Clubs, 7)],
            [0, 1, cardOf(Spades, 4)]
        ],
        pyramids: [
            [piece(1, 2), 1, 0],
            [piece(1, 1), 0, 1]
        ],
        hands: [
            [cardOf(Spades, 9), cardOf(Stars, 7), cardOf(Clubs, QUEEN)],
            [cardOf(Clubs, 2), cardOf(Spades, QUEEN)]
        ]
    })
)

write(
    'fly',
    'Fly',
    position({
        territories: [
            [0, 0, cardOf(Hearts, 5)],
            [1, 0, cardOf(Hearts, 6)],
            [2, 0, cardOf(Clubs, 9)],
            [2, 1, cardOf(Hearts, 7)],
            [1, -1, cardOf(Diamonds, 3)]
        ],
        pyramids: [
            [piece(0, 1), 0, 0],
            [piece(0, 2), 1, 0],
            [piece(0, 1, 1), 2, 1],
            [piece(1, 2), 2, 0],
            [piece(1, 1), 1, -1]
        ],
        hands: [
            [cardOf(Hearts, ACE), cardOf(Clubs, ACE), cardOf(Stars, 4)],
            [cardOf(Clubs, 2), cardOf(Spades, QUEEN)]
        ]
    })
)

write(
    'down-to-six',
    'Down to six',
    position({
        territories: [
            [0, 0, cardOf(Hearts, 7)],
            [1, 0, cardOf(Clubs, 7)]
        ],
        pyramids: [
            [piece(0, 1), 0, 0],
            [piece(1, 1), 1, 0]
        ],
        hands: [
            [
                cardOf(Stars, KING),
                cardOf(Hearts, 2),
                cardOf(Spades, 5),
                cardOf(Clubs, JACK),
                cardOf(Hearts, ACE),
                cardOf(Stars, 8)
            ],
            [cardOf(Clubs, 2)]
        ]
    })
)

write(
    'five-players',
    'Five players',
    position({
        players: 5,
        territories: [
            [0, 0, cardOf(Diamonds, 4)],
            [1, 0, cardOf(Hearts, 7)],
            [0, 1, cardOf(Stars, 9)],
            [1, 1, cardOf(Hearts, 6)],
            [2, 1, cardOf(Stars, 5)],
            [3, 1, cardOf(Hearts, 9)],
            [0, 2, cardOf(Stars, 8)],
            [1, 2, cardOf(Spades, 9)],
            [2, 2, cardOf(Clubs, 6)],
            [0, 3, cardOf(Stars, 7)],
            [1, 3, cardOf(Spades, 8)],
            [2, 3, cardOf(Diamonds, 9)],
            [3, 3, cardOf(Stars, 3)],
            [0, 4, cardOf(Clubs, 8)],
            [1, 4, cardOf(Diamonds, 5)],
            [2, 4, cardOf(Spades, 4)],
            [1, 5, cardOf(Hearts, 2)]
        ],
        pyramids: [
            [piece(0, 1), 0, 2],
            [piece(0, 2), 0, 1],
            [piece(0, 3), 1, 1],
            [piece(1, 1), 1, 1],
            [piece(1, 2), 2, 1],
            [piece(1, 1, 1), 0, 1],
            [piece(2, 1), 2, 3],
            [piece(2, 3), 2, 2],
            [piece(3, 2), 1, 4],
            [piece(3, 1), 2, 4],
            [piece(4, 1), 2, 4],
            [piece(4, 3), 1, 3]
        ],
        hands: [
            [
                cardOf(Stars, 6),
                cardOf(Clubs, KING),
                cardOf(Hearts, ACE),
                cardOf(Diamonds, 7),
                cardOf(Spades, JACK)
            ],
            [cardOf(Clubs, 2), cardOf(Spades, QUEEN), cardOf(Hearts, 10)],
            [cardOf(Clubs, 3), cardOf(Hearts, QUEEN)],
            [cardOf(Clubs, 4), cardOf(Stars, KING), cardOf(Diamonds, 2), cardOf(Spades, 2)],
            [cardOf(Clubs, 5), cardOf(Hearts, 3)]
        ]
    })
)

// Thirty-five number cards laid in rows of seven, no two side by side alike enough to make a power set
// with a third.
const alike = (a, b) =>
    rankOf(a) === rankOf(b) || (suitOf(a) === suitOf(b) && Math.abs(rankOf(a) - rankOf(b)) < 3)
const laid = []
for (let index = 0; index < 35; index++) {
    const beside = [index % 7 > 0 ? laid.at(-1) : undefined, laid[index - 7]]
    const cardId = ALL_CARDS.map((_, turn) => (turn * 17) % ALL_CARDS.length).find(
        (id) =>
            isNumberCard(id) &&
            !laid.includes(id) &&
            !beside.some((other) => other !== undefined && alike(id, other))
    )
    laid.push(cardId)
}
// Every other card but one is in a hand.
write(
    'last-card',
    'Last card',
    (() => {
        const held = ALL_CARDS.filter((cardId) => !laid.includes(cardId))
        return position({
            players: 5,
            territories: laid.map((id, index) => [(index % 7) - 3, Math.floor(index / 7) - 2, id]),
            pyramids: [
                [piece(0, 1), 0, 0],
                [piece(0, 2), -2, -1],
                [piece(1, 1), 1, 0],
                [piece(1, 2), 2, 1],
                [piece(2, 1), -1, 1],
                [piece(2, 3), 0, 2],
                [piece(3, 2), 3, -1],
                [piece(4, 1), -3, 2]
            ],
            hands: [0, 1, 2, 3, 4].map((index) =>
                held.slice(0, 29).filter((_, at) => at % 5 === (index + 4) % 5)
            )
        })
    })()
)

write(
    'reshuffle',
    'Reshuffle',
    position({
        inDeck: 1,
        territories: [
            [0, 0, cardOf(Hearts, 7)],
            [1, 0, cardOf(Clubs, 9)],
            [0, 1, cardOf(Spades, 4)],
            [1, 1, cardOf(Stars, 2)]
        ],
        pyramids: [
            [piece(0, 1), 0, 0],
            [piece(0, 2), 0, 1],
            [piece(1, 2), 1, 0]
        ],
        hands: [
            [cardOf(Diamonds, 3), cardOf(Stars, KING)],
            [cardOf(Clubs, 2), cardOf(Spades, QUEEN)]
        ]
    })
)

write(
    'hemmed-in',
    'Hemmed in',
    position({
        territories: [
            [0, 0, cardOf(Hearts, 2)],
            [1, 0, cardOf(Clubs, 3)],
            [-1, 0, cardOf(Stars, 5)],
            [0, 1, cardOf(Spades, 6)],
            [0, -1, cardOf(Diamonds, 8)],
            [2, 1, cardOf(Hearts, 10)]
        ],
        pyramids: [
            [piece(0, 1), 0, 0],
            [piece(1, 1), 1, 0],
            [piece(1, 3), 2, 1]
        ],
        hands: [
            [cardOf(Hearts, 9), cardOf(Clubs, 4), cardOf(Hearts, KING)],
            [cardOf(Clubs, 2), cardOf(Spades, QUEEN)]
        ]
    })
)
