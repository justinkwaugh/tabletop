// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Each hand is dealt to order, its history restarted there, and then played on with real actions,
// so the history and Undo work back to the start of the hand. The last-deal scenario instead plays
// a whole short game from the start, so the score sheet has its earlier rows.
// Build the logic package first: node scripts/build-scenarios.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GameEngine, scenarioJson } from '@tabletop/common'
import { startingPosition } from '@tabletop/common/testing'
import {
    ActionType,
    BidColour,
    Contract,
    Deals,
    MachineState,
    Rank,
    ViraRuntime,
    Suit,
    cardId,
    isEndHand
} from '@tabletop/vira'
import {
    cards,
    createGame,
    createTestSession,
    opponentsKeepTheirCards,
    seats,
    stackDeal,
    startTestGame
} from '@tabletop/vira/testing'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const NAMES = ['Anna', 'Björn', 'Cecilia']
const ALL_CARDS = Object.values(Suit).flatMap((suit) =>
    Object.values(Rank).map((rank) => cardId(suit, rank))
)

function check(condition, message) {
    if (!condition) {
        throw new Error(message)
    }
}

// A small seeded shuffle, so the cards not fixed by a scenario fall the same way every run.
function shuffled(items, seed) {
    let a = seed >>> 0
    const random = () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const result = [...items]
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[result[i], result[j]] = [result[j], result[i]]
    }
    return result
}

// Hands from Forehand, then the stock. Seats given cards keep them; the rest are filled, in seat
// order and then the stock, from the remaining cards shuffled by `seed`.
function deal(fixed, seed) {
    const placed = new Set(Object.values(fixed).flat())
    const rest = shuffled(
        ALL_CARDS.filter((card) => !placed.has(card)),
        seed
    )
    const fill = (given = []) => [...given, ...rest.splice(0, 13 - given.length)]
    const hands = [fill(fixed.forehand), fill(fixed.middle), fill(fixed.dealer)]
    const stock = fill(fixed.stock)
    check(rest.length === 0, 'Every card is dealt')
    return { hands, stock }
}

// Names the players in `order` (by default the order they joined) Anna, Björn and Cecilia.
function named(game, order = game.players.map((player) => player.id)) {
    return {
        ...game,
        players: game.players.map((player) => ({
            ...player,
            name: NAMES[order.indexOf(player.id)]
        }))
    }
}

/**
 * A new hand dealt as `cardsDealt` says (Preference by `preferenceCard`), with its history
 * restarted there. Returns the session to play on, with the seats from Forehand.
 */
function handStart(slug, name, cardsDealt, preferenceCard = cardId(Suit.Hearts, Rank.Two)) {
    const dealt = startTestGame()
    stackDeal(dealt, cardsDealt.hands, cardsDealt.stock, preferenceCard)
    // Anna is Forehand, Björn Middlehand and Cecilia the dealer.
    const start = startingPosition({
        slug,
        name,
        game: named(dealt.game, seats(dealt)),
        state: dealt.state
    })
    const session = createTestSession(start.game, start.state)
    const [forehand, middle, dealer] = seats(session)
    return { session, forehand, middle, dealer }
}

function write(slug, session) {
    writeFileSync(
        join(OUT, `${slug}.json`),
        scenarioJson({
            game: { ...session.game, activePlayerIds: [...session.state.activePlayerIds] },
            state: session.state,
            actions: session.actions
        })
    )
}

const plain = (contract) => ({ bid: { contract, colour: BidColour.Plain } })
const passBoth = (session) => {
    session.act(session.activePlayerId(), ActionType.Pass)
    session.act(session.activePlayerId(), ActionType.Pass)
}

mkdirSync(OUT, { recursive: true })

// 1. Forehand opened begär, Middlehand bid 7-spel, the dealer passed: Forehand may hold 7-spel.
{
    const slug = 'holding-a-bid'
    const { session, forehand, middle, dealer } = handStart(slug, 'Holding a bid', deal({}, 1))
    session.act(forehand, ActionType.Bid, plain(Contract.Begar))
    session.act(middle, ActionType.Bid, plain(Contract.SevenSpel))
    session.act(dealer, ActionType.Pass)
    check(session.activePlayerId() === forehand, 'Forehand to bid')
    write(slug, session)
}

// The opening of a 7-spel in colour: Forehand declares with a fair hand of hearts (Preference)
// and names hearts. Shared by the next two scenarios.
function sevenSpelInColour(slug, name) {
    const hand = deal(
        {
            forehand: [
                ...cards(Suit.Hearts, 'A', 'K', 'J', '9', '6'),
                ...cards(Suit.Spades, 'A', 'Q', '4'),
                ...cards(Suit.Diamonds, 'K', '7', '3'),
                ...cards(Suit.Clubs, '8', '2')
            ]
        },
        2
    )
    const table = handStart(slug, name, hand)
    const { session, forehand } = table
    session.act(forehand, ActionType.Bid, {
        bid: { contract: Contract.SevenSpel, colour: BidColour.Colour }
    })
    passBoth(session)
    session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
    return table
}

// 2. The declarer's exchange, trumps named.
{
    const slug = 'declarers-exchange'
    const { session, forehand } = sevenSpelInColour(slug, "Declarer's exchange")
    check(session.state.machineState === MachineState.Exchanging, 'Exchanging')
    check(session.activePlayerId() === forehand, 'Forehand to exchange')
    write(slug, session)
}

// 3. After a first exchange of three: Forehand may play, surrender or buy again.
{
    const slug = 'buy-again'
    const { session, forehand } = sevenSpelInColour(slug, 'Buy again (omköp)')
    session.act(forehand, ActionType.Exchange, {
        cardIds: [...cards(Suit.Diamonds, '3'), ...cards(Suit.Clubs, '8', '2')]
    })
    check(session.state.machineState === MachineState.Deciding, 'Deciding')
    check(session.state.stockCount === 10, 'Ten cards left in the stock')
    write(slug, session)
}

// 4. A begär whose declarer bought eight, leaving five: Middlehand buys first.
{
    const slug = 'opponents-buy'
    const { session, forehand, middle } = handStart(slug, 'Opponents buy', deal({}, 4))
    session.act(forehand, ActionType.Bid, plain(Contract.Begar))
    passBoth(session)
    session.act(forehand, ActionType.NameTrump, { suit: Suit.Spades })
    const spades = session.hand(forehand).filter((card) => card.startsWith(Suit.Spades))
    const others = session.hand(forehand).filter((card) => !card.startsWith(Suit.Spades))
    check(others.length >= 8, 'Forehand has eight cards that are not spades')
    session.act(forehand, ActionType.Exchange, { cardIds: others.slice(0, 8) })
    session.act(forehand, ActionType.Stand)
    check(session.state.machineState === MachineState.OpponentsExchanging, 'Opponents exchanging')
    check(session.activePlayerId() === middle, 'Middlehand buys first')
    check(session.state.stockCount === 5, 'Five cards left in the stock')
    check(spades.length > 0, 'Forehand kept some spades')
    write(slug, session)
}

// 5. Vira: Forehand has picked up the whole stock and holds 26 cards.
{
    const slug = 'vira-with-26-cards'
    const { session, forehand } = handStart(slug, 'Vira with 26 cards', deal({}, 5))
    session.act(forehand, ActionType.Bid, plain(Contract.Vira))
    passBoth(session)
    check(session.state.machineState === MachineState.Discarding, 'Discarding')
    check(session.hand(forehand).length === 26, 'Forehand holds 26 cards')
    write(slug, session)
}

// 6. Solo grande misär ouverte royale: Forehand's low hand lies open while they decide.
{
    const slug = 'ouverte-royale'
    const lowHand = [
        ...cards(Suit.Hearts, '2', '3', '4'),
        ...cards(Suit.Spades, '2', '3', '4', '5'),
        ...cards(Suit.Diamonds, '2', '3', '4'),
        ...cards(Suit.Clubs, '2', '3', '6')
    ]
    const { session, forehand } = handStart(slug, 'Ouverte royale', deal({ forehand: lowHand }, 6))
    session.act(forehand, ActionType.Bid, {
        bid: { contract: Contract.SoloGrandeMisarOuverteRoyale }
    })
    passBoth(session)
    check(session.state.machineState === MachineState.Deciding, 'Deciding')
    check(session.state.shownHandId === forehand, "Forehand's hand is open")
    write(slug, session)
}

// 7. Petite misär: Forehand, on 12 cards, is about to play their last.
{
    const slug = 'petite-misar-last-card'
    const { session, forehand } = handStart(slug, 'Petite misär, last card', {
        hands: [
            [
                ...cards(Suit.Hearts, '2', '3', '4', '5', '6', '7', '8'),
                ...cards(Suit.Spades, '2', '3', '4', '5', '6', '7')
            ],
            [
                ...cards(Suit.Hearts, '9', '10', 'J', 'Q', 'K', 'A'),
                ...cards(Suit.Spades, '8', '9', '10', 'J', 'Q', 'K', 'A')
            ],
            cards(Suit.Diamonds, 'A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2')
        ],
        stock: cards(Suit.Clubs, 'A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2')
    })
    session.act(forehand, ActionType.Bid, { bid: { contract: Contract.SoloPetiteMisar } })
    passBoth(session)
    session.act(forehand, ActionType.Discard, { cardIds: cards(Suit.Hearts, '8') })
    session.act(forehand, ActionType.Stand)
    opponentsKeepTheirCards(session)
    while (!(session.activePlayerId() === forehand && session.hand(forehand).length === 1)) {
        const playerId = session.activePlayerId()
        const [card] = session.hydrated().legalPlays(playerId)
        session.act(playerId, ActionType.PlayCard, { cardId: card })
    }
    check(session.state.machineState === MachineState.Playing, 'Playing')
    write(slug, session)
}

// 8. A 7-spel in hearts: Forehand has six tricks and leads for the seventh.
{
    const slug = 'early-end'
    const { session, forehand } = handStart(
        slug,
        'Early end',
        deal(
            {
                forehand: [
                    ...cards(Suit.Hearts, 'A', 'K', 'Q', 'J', '10', '9', '8'),
                    ...cards(Suit.Spades, 'A', 'K'),
                    ...cards(Suit.Diamonds, 'A', '5'),
                    ...cards(Suit.Clubs, 'K', '3')
                ]
            },
            8
        )
    )
    session.act(forehand, ActionType.Bid, plain(Contract.SevenSpel))
    passBoth(session)
    session.act(forehand, ActionType.NameTrump, { suit: Suit.Hearts })
    session.act(forehand, ActionType.Exchange, { cardIds: [] })
    session.act(forehand, ActionType.Stand)
    opponentsKeepTheirCards(session)
    const hearts = cards(Suit.Hearts, 'A', 'K', 'Q', 'J', '10', '9')
    for (const lead of hearts) {
        session.act(forehand, ActionType.PlayCard, { cardId: lead })
        for (let i = 0; i < 2; i++) {
            const playerId = session.activePlayerId()
            const [card] = session.hydrated().legalPlays(playerId)
            session.act(playerId, ActionType.PlayCard, { cardId: card })
        }
    }
    check(session.hydrated().declarerTricks() === 6, 'Forehand has six tricks')
    check(session.activePlayerId() === forehand, 'Forehand leads')
    write(slug, session)
}

// 9. The last hand of a six-deal game, one card from its end, with a pool that doesn't share out
// evenly. Played from the first deal under the scenario's own id, so nothing is rewritten; every
// hand is a begär by Forehand, played out with the first legal card.
{
    const slug = 'last-deal'
    function playGame(masterSeed, stopAfter = Infinity) {
        const created = {
            ...named(createGame({ deals: Deals.Short })),
            id: `scenario-${slug}`,
            name: 'Last deal'
        }
        const { startedGame, initialState } = new GameEngine(ViraRuntime).startGame(created, {
            masterSeed
        })
        const session = createTestSession(startedGame, initialState)
        let moves = 0
        // Plays one move unless the stop has been reached.
        const move = (playerId, type, payload) => {
            if (moves >= stopAfter) {
                return false
            }
            moves++
            session.act(playerId, type, payload)
            return true
        }
        const playHand = () => {
            const forehand = session.activePlayerId()
            if (!move(forehand, ActionType.Bid, plain(Contract.Begar))) return false
            if (!move(session.activePlayerId(), ActionType.Pass)) return false
            if (!move(session.activePlayerId(), ActionType.Pass)) return false
            const [suit] = session.hydrated().trumpChoices()
            if (!move(forehand, ActionType.NameTrump, { suit })) return false
            if (!move(forehand, ActionType.Exchange, { cardIds: [] })) return false
            if (!move(forehand, ActionType.Stand)) return false
            while (session.state.machineState === MachineState.OpponentsExchanging) {
                if (!move(session.activePlayerId(), ActionType.Exchange, { cardIds: [] })) {
                    return false
                }
            }
            while (session.state.machineState === MachineState.Playing) {
                const playerId = session.activePlayerId()
                const [card] = session.hydrated().legalPlays(playerId)
                if (!move(playerId, ActionType.PlayCard, { cardId: card })) return false
            }
            return true
        }
        while (session.state.machineState !== MachineState.EndOfGame && playHand()) {}
        return { session, moves }
    }

    let chosen
    for (let n = 1; n < 200 && !chosen; n++) {
        const seed = n.toString(16).padStart(32, '0')
        const { session, moves } = playGame(seed)
        const shares = session.actions.findLast(isEndHand)?.metadata?.poolShares ?? []
        if (shares.some((share) => share.pinnar !== shares[0].pinnar)) {
            chosen = { seed, moves }
        }
    }
    check(chosen, 'A game whose pool does not share out evenly')
    // One move short of the end: the last card of the last hand.
    const { session } = playGame(chosen.seed, chosen.moves - 1)
    check(session.state.machineState === MachineState.Playing, 'Playing the last hand')
    check(session.hydrated().isLastDeal(), 'The last deal')
    write(slug, session)
}

// 10. Anna won the auction with solo 7: she keeps it or upgrades it to a higher solo.
{
    const slug = 'upgrading-a-solo'
    const strong = [
        ...cards(Suit.Hearts, 'A', 'K', 'Q', 'J', '10'),
        ...cards(Suit.Spades, 'A', 'K', 'Q'),
        ...cards(Suit.Clubs, 'A', 'K')
    ]
    const { session, forehand } = handStart(
        slug,
        'Upgrading a solo',
        deal({ forehand: strong }, 10)
    )
    session.act(forehand, ActionType.Bid, plain(Contract.Solo7))
    passBoth(session)
    check(session.state.machineState === MachineState.Upgrading, 'Upgrading')
    write(slug, session)
}

// 11. Vingel 6: the king of spades and nine of hearts are turned; Anna names trumps from them.
{
    const slug = 'vingel'
    const { session, forehand } = handStart(
        slug,
        'Vingel, two suits turned',
        deal(
            {
                forehand: [...cards(Suit.Hearts, 'A', 'Q', '10'), ...cards(Suit.Spades, 'A', 'Q')],
                stock: [...cards(Suit.Spades, 'K'), ...cards(Suit.Hearts, '9')]
            },
            11
        )
    )
    session.act(forehand, ActionType.Bid, { bid: { contract: Contract.Vingel6 } })
    passBoth(session)
    check(session.state.machineState === MachineState.NamingTrump, 'Naming trumps')
    check(session.state.turned.length === 2, 'Two cards turned')
    write(slug, session)
}

// 12. Turné 7: the five of clubs turned clubs trumps; Anna has exchanged three and may turn again.
{
    const slug = 'turning-again'
    const hearts = cards(Suit.Hearts, 'A', 'K', 'Q', 'J', '10', '9')
    const { session, forehand } = handStart(
        slug,
        'Turning again',
        deal(
            {
                forehand: [...hearts, ...cards(Suit.Spades, '2', '3', '4')],
                stock: cards(Suit.Clubs, '5')
            },
            12
        )
    )
    session.act(forehand, ActionType.Bid, { bid: { contract: Contract.Turne7 } })
    passBoth(session)
    check(session.state.trump === Suit.Clubs, 'Clubs turned')
    session.act(forehand, ActionType.Exchange, { cardIds: cards(Suit.Spades, '2', '3', '4') })
    check(session.validActions(forehand).includes(ActionType.TurnAgain), 'May turn again')
    write(slug, session)
}

// 13. Köpmisär 3, kept: Anna has bought three and may play, surrender or buy three again; playing,
// she discards one more before the opponents buy.
{
    const slug = 'kopmisar'
    const low = [
        ...cards(Suit.Hearts, '2', '3', '5'),
        ...cards(Suit.Spades, '2', '4', '6'),
        ...cards(Suit.Diamonds, '3', '4', 'K'),
        ...cards(Suit.Clubs, '2', '3', 'A', 'Q')
    ]
    const { session, forehand } = handStart(slug, 'Köpmisär', deal({ forehand: low }, 13))
    session.act(forehand, ActionType.Bid, { bid: { contract: Contract.KopMisar3 } })
    passBoth(session)
    session.act(forehand, ActionType.Upgrade, { bid: { contract: Contract.KopMisar3 } })
    session.act(forehand, ActionType.Exchange, {
        cardIds: [...cards(Suit.Diamonds, 'K'), ...cards(Suit.Clubs, 'A', 'Q')]
    })
    check(session.state.machineState === MachineState.Deciding, 'Deciding')
    write(slug, session)
}

// 14. Gask 2, kept: Anna chooses the two cards she keeps before taking the whole stock.
{
    const slug = 'gask-keeping'
    const { session, forehand } = handStart(
        slug,
        'Gask, keeping cards',
        deal({ forehand: [...cards(Suit.Hearts, 'A', 'K'), ...cards(Suit.Spades, 'A')] }, 14)
    )
    session.act(forehand, ActionType.Bid, plain(Contract.Gask2))
    passBoth(session)
    session.act(forehand, ActionType.Upgrade, plain(Contract.Gask2))
    check(session.hydrated().choosesCardsToKeep(), 'Choosing cards to keep')
    write(slug, session)
}

// 15. Gask 1: Anna kept her ace of hearts and took the stock; she names trumps or plays misär.
{
    const slug = 'gask-trumps-or-misar'
    const { session, forehand } = handStart(
        slug,
        'Gask, trumps or misär',
        deal({ forehand: cards(Suit.Hearts, 'A') }, 15)
    )
    session.act(forehand, ActionType.Bid, plain(Contract.Gask1))
    passBoth(session)
    session.act(forehand, ActionType.Upgrade, plain(Contract.Gask1))
    const discards = session.hand(forehand).filter((card) => card !== cardId(Suit.Hearts, Rank.Ace))
    session.act(forehand, ActionType.Discard, { cardIds: discards })
    check(session.validActions(forehand).includes(ActionType.DeclareMisar), 'May play misär')
    write(slug, session)
}

// Anna holds every heart, Björn every spade, Cecilia every diamond, the stock every club. Anna
// opens begär and Björn bids gök; Cecilia, with a low guard only in diamonds, must pass as a thief
// or bid higher. Shared by the next two scenarios.
function gokOverBegar(slug, name) {
    const all = (suit) => Object.values(Rank).map((rank) => cardId(suit, rank))
    const started = handStart(slug, name, {
        hands: [all(Suit.Hearts), all(Suit.Spades), all(Suit.Diamonds)],
        stock: all(Suit.Clubs)
    })
    const { session, forehand, middle, dealer } = started
    session.act(forehand, ActionType.Bid, plain(Contract.Begar))
    session.act(middle, ActionType.Bid, { bid: { contract: Contract.Gok } })
    check(session.activePlayerId() === dealer, 'Cecilia to bid or pass')
    return started
}

// 16. Cecilia faces Björn's gök with a low guard in one suit of the two needed: a thief pass.
{
    const slug = 'gok-thief-pass'
    const { session, dealer } = gokOverBegar(slug, 'Gök, a thief pass')
    check(
        session.hydrated().lowGuardsToPass(dealer)?.held === 1,
        'Cecilia holds one low guard of two'
    )
    write(slug, session)
}

// 17. Cecilia passed Björn's gök as a thief, Anna honestly; Björn has lost every trick but the
// last. Anna leads her last heart: Björn wins the gök, and Cecilia pays Anna.
{
    const slug = 'gok-last-card'
    const { session, forehand, middle, dealer } = gokOverBegar(slug, 'Gök, the last card')
    session.act(dealer, ActionType.Pass)
    session.act(forehand, ActionType.Pass)
    const clubs = Object.values(Rank).map((rank) => cardId(Suit.Clubs, rank))
    session.act(middle, ActionType.Discard, { cardIds: clubs })
    session.act(middle, ActionType.Stand)
    while (session.state.tricks.length < 12 || session.state.trick?.plays.length !== 0) {
        const playerId = session.activePlayerId()
        const [card] = session.hydrated().legalPlays(playerId)
        session.act(playerId, ActionType.PlayCard, { cardId: card })
    }
    check(session.state.machineState === MachineState.Playing, 'The last trick to play')
    check(session.activePlayerId() === forehand, 'Anna leads the last trick')
    write(slug, session)
}
