// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Each is the first in a run of bot games to show what its name says, with the real actions that
// led there, so Undo and the history work.
// Build the logic package first: node scripts/build-scenarios.mjs [slug…]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GameResult, PlayerStatus, Prng, scenarioJson } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ActionType,
    AskKind,
    BAGGAGE_COST,
    Capability,
    Definition,
    Empire,
    FinaleReason,
    Headline,
    HydratedPaxGameState,
    MachineState,
    Mode,
    PaxRuntime,
    PieceKind,
    Region,
    SpecialAction,
    StandingOrder,
    TargetKind,
    TaskKind,
    UnitKind,
    askProblem,
    assassinationProblem,
    asCapability,
    asHeadline,
    availablePowers,
    availableSpecials,
    badalUsable,
    bribeProblem,
    buyProblem,
    cardDefinition,
    dearestCounterOffer,
    endTurnEndsGame,
    giftProblem,
    hasIntel,
    isTopple,
    isWhereItGoes,
    lapsingCards,
    marketSlots,
    musteringRegions,
    mustAct,
    neighborsOf,
    possibleDefenders,
    rightmostDue,
    rulesOf,
    sourcesFor,
    supremeEmpire,
    taxBase,
    taxProblem,
    tollTotal,
    topplesGone,
    travelDestinations,
    wazirsOf
} from '@tabletop/pax-pamir'
import { botAction, engine, lay, masterSeed, openTable, spy } from '@tabletop/pax-pamir/testing'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const NAMES = [
    'MargaretThistlewood',
    'the_railroad_baron_42',
    'Bartholomew K.',
    'Aoife',
    'dmitri_from_accounting'
]
const SEEDS = 260
const FULL = { khyberKnives: 'full', badalTokens: true }

function newGame(count, seed, config) {
    return PaxRuntime.initializer.initializeGame(
        {
            id: `scenario-${seed}`,
            typeId: Definition.info.id,
            ownerId: 'p1',
            seed,
            config,
            players: NAMES.slice(0, count).map((name, index) => ({
                id: `p${index + 1}`,
                name,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

const acting = (state) => state.machineState === MachineState.Acting
const fresh = (state) =>
    acting(state) && state.turn.actionsLeft === 2 && state.turn.used.length === 0
const me = (state) => state.getPlayerState(state.turnPlayerId())
const cardWith = (state, action) =>
    fresh(state)
        ? availableSpecials(state, me(state).playerId).find((each) => each.action === action)
        : undefined
const task = (state, kind) => (state.tasks[0]?.kind === kind ? state.tasks[0] : undefined)
const inTableaus = (state) => state.players.reduce((sum, player) => sum + player.tableau.length, 0)
const mySpies = (state) => state.spySeats(me(state).playerId)
const topples = (state) => marketSlots(state.market).filter(({ card }) => isTopple(card.cardId))
const buyableTopple = (state) =>
    acting(state) &&
    topples(state).some(({ card }) => !buyProblem(state, me(state).playerId, card.cardId))

// A campaign with a march, a choice of targets and a road or a tribe behind the armies.
function richCampaign(state) {
    if (!cardWith(state, SpecialAction.Campaign) || me(state).rupees < BAGGAGE_COST) return false
    const empire = me(state).loyalty
    return musteringRegions(state, me(state)).some((from) =>
        neighborsOf(from).some(
            (to) =>
                possibleDefenders(state, to, empire).length > 1 &&
                state.armies(from, empire) > 1 &&
                hasIntel(state, me(state).playerId, to)
        )
    )
}

const POSITIONS = {
    'choosing-loyalties': {
        count: 4,
        stop: (s) => s.machineState === MachineState.ChoosingLoyalty
    },
    'first-turn': { count: 4, stop: fresh },
    'mid-game': {
        count: 4,
        stop: (s) =>
            fresh(s) &&
            inTableaus(s) >= 13 &&
            me(s).hand.length >= 2 &&
            me(s).tableau.length >= 3 &&
            me(s).rupees >= 4 &&
            marketSlots(s.market).some(
                ({ card, column }) =>
                    column > 0 &&
                    !isTopple(card.cardId) &&
                    !buyProblem(s, me(s).playerId, card.cardId)
            )
    },
    'five-players': {
        count: 5,
        stop: (s) => fresh(s) && inTableaus(s) >= 19 && me(s).hand.length > 0
    },
    'two-players': {
        count: 2,
        stop: (s) => fresh(s) && inTableaus(s) >= 7 && me(s).hand.length > 0
    },
    campaign: { count: 4, stop: richCampaign },
    travel: {
        count: 4,
        stop: (s) =>
            cardWith(s, SpecialAction.Travel) &&
            cardDefinition(cardWith(s, SpecialAction.Travel).cardId).rank > 1 &&
            mySpies(s).length >= 2 &&
            mySpies(s).some(({ card, post }) =>
                travelDestinations(s, me(s).playerId, { cardId: card.cardId, post }, 2).some(
                    ({ place }) => place.post !== 'card'
                )
            )
    },
    'counter-espionage': {
        count: 4,
        stop: (s) =>
            cardWith(s, SpecialAction.CounterEspionage) &&
            mySpies(s).filter(({ card }) =>
                card.spies.some((spy) => spy.playerId !== me(s).playerId)
            ).length >= 2
    },
    bribe: {
        count: 4,
        stop: (s) =>
            cardWith(s, SpecialAction.Bribe) &&
            mySpies(s).some(({ card }) => !bribeProblem(s, me(s).playerId, card.cardId))
    },
    assassinate: {
        count: 4,
        stop: (s) =>
            cardWith(s, SpecialAction.Assassinate) &&
            mySpies(s).some(
                ({ card }) =>
                    cardDefinition(card.cardId).prize &&
                    !assassinationProblem(s, me(s).playerId, card.cardId)
            )
    },
    tax: {
        count: 4,
        stop: (s) => {
            const card = cardWith(s, SpecialAction.Tax)
            if (!card || taxProblem(s, me(s).playerId, card.cardId)) return false
            const { players, cards } = taxBase(
                s,
                me(s).playerId,
                cardDefinition(card.cardId).region
            )
            return players.length > 0 && cards.length > 0
        }
    },
    commerce: {
        count: 4,
        stop: (s) =>
            cardWith(s, SpecialAction.Commerce) &&
            marketSlots(s.market).filter(({ card }) => card.rupees > 0).length >= 3
    },
    // A card is gone from the market, so that two are level for the last rupee of a cost.
    'last-rupee': {
        count: 4,
        stop: (s) => {
            if (!acting(s) || s.turn.actionsLeft === 0 || me(s).rupees < 2) return false
            const { playerId } = me(s)
            const can = availableSpecials(s, playerId).map(({ action }) => action)
            return (
                rightmostDue(s.market, 2).either.length > 0 &&
                can.includes(SpecialAction.Gift) &&
                can.includes(SpecialAction.Assassinate) &&
                !giftProblem(s, playerId, 2) &&
                mySpies(s).some(({ card }) => !assassinationProblem(s, playerId, card.cardId))
            )
        }
    },
    gifts: { count: 4, stop: (s) => cardWith(s, SpecialAction.Gift) && me(s).rupees >= 4 },
    'toll-for-a-card': {
        count: 4,
        stop: (s) =>
            fresh(s) &&
            me(s).hand.some((cardId) => {
                const toll = tollTotal(s, me(s).playerId, cardDefinition(cardId).region)
                return toll >= 2 && toll <= me(s).rupees
            })
    },
    'building-roads': {
        count: 4,
        stop: (s) =>
            task(s, TaskKind.Place)?.unit === UnitKind.Road &&
            task(s, TaskKind.Place).count > 1 &&
            sourcesFor(s, task(s, TaskKind.Place)).length === 0
    },
    'no-cubes-left': {
        count: 4,
        stop: (s) => {
            const placing = task(s, TaskKind.Place)
            if (placing?.unit !== UnitKind.Tribe) return false
            const cubes = sourcesFor(s, placing)
            const spies = cubes.filter(({ kind }) => kind === PieceKind.Spy)
            return spies.length > 1 && cubes.some((cube) => isWhereItGoes(cube, placing))
        }
    },
    'leveraged-debt': { count: 4, stop: (s) => task(s, TaskKind.Debt) },
    overthrown: { count: 4, stop: (s) => task(s, TaskKind.Overthrow) },
    'two-discards': { count: 4, stop: (s) => task(s, TaskKind.Rupee) },
    purge: { count: 4, stop: (s) => task(s, TaskKind.Keep) },
    'hand-limit': {
        count: 4,
        stop: (s) =>
            task(s, TaskKind.Shed) &&
            s.getPlayerState(s.tasks[0].playerId).hand.length >
                s.getPlayerState(s.tasks[0].playerId).handSize()
    },
    'tableau-limit': { count: 4, stop: (s) => task(s, TaskKind.Trim) },
    'asked-for-a-card': {
        count: 4,
        stop: (s) => {
            const { ask } = task(s, TaskKind.Answer) ?? {}
            return ask?.kind === AskKind.Card && dearestCounterOffer(s, ask) > ask.rupees + 1
        }
    },
    'counter-offer': {
        count: 4,
        stop: (s) =>
            acting(s) &&
            s.turn.offers.some(
                (ask) => ask.kind === AskKind.Card && !askProblem(s, me(s).playerId, ask)
            )
    },
    'topple-would-win': { count: 4, stop: (s) => buyableTopple(s) && supremeEmpire(s) },
    'topple-would-fail': { count: 4, stop: (s) => buyableTopple(s) && !supremeEmpire(s) },
    'after-a-failed-topple': {
        count: 4,
        stop: (s) => fresh(s) && topplesGone(s) > 0 && !s.lastSupreme
    },
    // Ending the turn drops a Patriot from the market, or the last Topple and the game with it.
    'patriot-slipping-away': {
        count: 4,
        stop: (s) =>
            acting(s) &&
            !mustAct(s, me(s).playerId) &&
            lapsingCards(s.market).length > 0 &&
            topples(s).length === 0
    },
    'last-topple-slipping-away': {
        count: 4,
        stop: (s) => acting(s) && !mustAct(s, me(s).playerId) && endTurnEndsGame(s)
    },
    'game-end': {
        count: 4,
        stop: (s) => s.finale?.reason === FinaleReason.Supremacy && s.result === GameResult.Win
    },
    'game-end-on-stars': {
        count: 4,
        stop: (s) => s.finale?.reason === FinaleReason.LastToppleFailed
    },
    'nation-building': {
        count: 3,
        config: { nationBuilding: true },
        stop: (s) => fresh(s) && s.lastSupreme
    },
    'nation-building-end': {
        count: 3,
        config: { nationBuilding: true },
        stop: (s) => s.finale !== undefined
    },
    // Two Wazirs of one's own, one with a Regime Change that can be paid for, and one of another's.
    wazirs: {
        count: 4,
        config: { khyberKnives: 'wazirs' },
        stop: (s) => {
            if (!fresh(s) || me(s).tableau.length < 3) return false
            const mine = wazirsOf(s, me(s).playerId)
            const lent = availableSpecials(s, me(s).playerId).filter(({ wazir }) => wazir)
            return (
                mine.length > 1 &&
                lent.some(({ action }) => action === SpecialAction.RegimeChange) &&
                s.players.some(
                    ({ playerId }) =>
                        playerId !== me(s).playerId && wazirsOf(s, playerId).length > 0
                )
            )
        }
    },
    'wazir-without-cubes': {
        count: 4,
        config: { khyberKnives: 'wazirs' },
        stop: (s) => task(s, TaskKind.PlaceBought)
    },
    // A token to spend on a campaign that has more to eliminate than its card has stars for.
    'badal-tokens': {
        count: 4,
        config: { badalTokens: true },
        stop: (s) => {
            const card = cardWith(s, SpecialAction.Campaign)
            if (!card || badalUsable(s, me(s).playerId, card.cardId) === 0) return false
            const { rank } = cardDefinition(card.cardId)
            const empire = me(s).empire()
            return musteringRegions(s, me(s)).some(
                (region) =>
                    s.armies(region, empire) > rank &&
                    possibleDefenders(s, region, empire).some(
                        (rival) => s.armies(region, rival) > rank
                    )
            )
        }
    },
    // Capabilities kept, active and not, one of them tucked behind a card, a Headline in force, and
    // more of both to buy.
    'khyber-knives': {
        count: 4,
        config: FULL,
        stop: (s) => {
            if (!fresh(s) || !s.headlines?.length) return false
            const { capabilities = [], tableau, playerId, hand } = me(s)
            const buys = marketSlots(s.market)
                .map(({ card }) => card.cardId)
                .filter((cardId) => !buyProblem(s, playerId, cardId))
            return (
                hand.length > 0 &&
                availablePowers(s, playerId).length > 0 &&
                capabilities.some(({ awake }) => !awake) &&
                tableau.some(({ augments }) => augments?.length) &&
                buys.some((cardId) => asHeadline(cardId) !== undefined) &&
                buys.some((cardId) => asCapability(cardId) !== undefined)
            )
        }
    },
    'units-to-remove': { count: 4, config: FULL, stop: (s) => task(s, TaskKind.Withdraw) },
    'half-a-hand': { count: 4, config: FULL, stop: (s) => task(s, TaskKind.Drop)?.count > 1 },
    'armies-for-persia': { count: 4, config: FULL, stop: (s) => task(s, TaskKind.Reinforce) },
    'terror-tactics': {
        count: 4,
        config: FULL,
        stop: (s) =>
            acting(s) && availablePowers(s, me(s).playerId).includes(Capability.TerrorTactics)
    }
}

const only = process.argv.slice(2)
const isWanted = ([slug]) => only.length === 0 || only.includes(slug)
const wanted = Object.entries(POSITIONS).filter(isWanted)

function rename(game, state, actions, slug) {
    const id = `scenario-${slug}`
    return {
        game: { ...game, id },
        state: { ...state, gameId: id },
        actions: actions.map((action) => ({ ...action, gameId: id }))
    }
}

function search(count, config, positions) {
    const left = new Map(positions)
    for (let seed = 1; seed <= SEEDS && left.size > 0; seed++) {
        const game = newGame(count, seed, config)
        const { startedGame, initialState } = engine.startGame(game, { masterSeed })
        let state = initialState
        const random = new Prng({ seed, invocations: 0 })
        const actions = []
        for (let step = 0; step < 5000; step++) {
            const hydrated = new HydratedPaxGameState(structuredClone(state))
            for (const [slug, { stop }] of left) {
                if (!stop(hydrated)) continue
                const file = rename(startedGame, state, actions, slug)
                writeFileSync(join(OUT, `${slug}.json`), scenarioJson(file))
                console.log(slug, 'seed', seed, state.machineState, actions.length)
                left.delete(slug)
            }
            if (state.result !== undefined || left.size === 0) break
            const [playerId] = state.activePlayerIds
            const action = botAction(hydrated, playerId, random, rulesOf(game.config))
            const result = engine.executeCanonicalAction({ game, state, action })
            state = result.updatedState
            actions.push(...result.processedActions)
        }
    }
    for (const slug of left.keys()) {
        console.error(`${slug}: position not reached`)
        process.exitCode = 1
    }
}

const groups = Map.groupBy(wanted, ([, { count, config }]) => `${count}-${JSON.stringify(config)}`)
for (const positions of groups.values()) {
    const [[, { count, config = {} }]] = positions
    search(count, config, positions)
}

// What the bots play too poorly to reach, set up by hand with no actions behind it.
const ARRANGED = {
    capabilities: capabilitiesAtWork,
    'supply-raid': () => planToStop(Capability.SupplyRaid),
    'man-on-the-inside': () => planToStop(Capability.ManOnTheInside)
}

// Takes the cards on the table out of the deck.
function clearDeck(state) {
    const placed = new Set([
        ...marketSlots(state.market).map(({ card }) => card.cardId),
        ...state.players.flatMap(({ tableau, capabilities = [] }) =>
            [...tableau, ...capabilities].map(({ cardId }) => cardId)
        )
    ])
    state.deck.items = state.deck.items.filter((cardId) => !placed.has(cardId))
    state.deck.remaining = state.deck.items.length
}

// A turn with capabilities to use, Headlines that ask for a choice, and a purse that cannot keep
// everything under Increasing Overhead.
function capabilitiesAtWork() {
    const { British, Russian, Afghan } = Empire
    const table = openTable([British, British, Russian, Afghan], {
        config: FULL,
        regime: Mode.Intelligence,
        market: [
            [Headline.EuropeFrustrated, Capability.SupplyRaid, 4, Capability.Harem, 27, 62],
            [Headline.IncreasingOverhead, 16, 22, 71, 34, 91]
        ]
    })
    table.edit((state) => {
        const [mine, second, third, fourth] = state.turnManager.turnOrder
        const player = state.getPlayerState(mine)
        lay(state, mine, 57, 14, 8, 79, 43)
        lay(state, second, 24, 46)
        lay(state, third, 9, 92)
        lay(state, fourth, 30, 5)
        player.rupees = 5
        player.gifts = [2]
        player.capabilities = [
            { cardId: Capability.Dungeon, awake: true },
            { cardId: Capability.SpyRecruiter, awake: true },
            { cardId: Capability.Hiding, awake: true },
            { cardId: Capability.GhilzaiOutreach, awake: true },
            { cardId: Capability.SafeHouse, awake: true },
            { cardId: Capability.KohINoor, awake: false }
        ]
        player.prisoners = [third]
        spy(state, second, 14)
        spy(state, fourth, 14)
        spy(state, third, 79)
        spy(state, mine, 46)
        spy(state, mine, 9)
        state.addTribes(Region.Kabul, mine, 1)
        state.addTribes(Region.Herat, fourth, 2)
        state.addArmies(Region.Punjab, British, 3)
        state.addArmies(Region.Persia, Russian, 2)
        state.addArmies(Region.Kabul, Afghan, 1)
        clearDeck(state)
    })
    return table
}

// Another player's campaign, or assassination, that the owner of the capability asked to be told of.
function planToStop(capability) {
    const { British, Russian, Afghan } = Empire
    const table = openTable([British, Russian, Russian, Afghan], {
        config: FULL,
        regime: Mode.Military,
        market: [
            [Headline.LadySaleCaptured, Capability.Jihad, 4, 26, 27, 62],
            [Headline.BenignNeglect, 16, 22, 71, 34]
        ]
    })
    const [mine, rival, third, fourth] = table.state.turnManager.turnOrder
    table.edit((state) => {
        lay(state, mine, 57, 1, 24)
        lay(state, rival, 9, 92, 63)
        lay(state, third, 14, 79)
        lay(state, fourth, 30, 5)
        state.getPlayerState(rival).capabilities = [
            { cardId: Capability.SupplyRaid, awake: true },
            { cardId: Capability.ManOnTheInside, awake: true }
        ]
        spy(state, mine, 92)
        spy(state, rival, 57)
        spy(state, rival, 14)
        spy(state, fourth, 9)
        state.addTribes(Region.Kabul, mine, 1)
        state.addTribes(Region.Kabul, rival, 1)
        state.addArmies(Region.Punjab, British, 4)
        state.addArmies(Region.Kabul, Russian, 2)
        state.addArmies(Region.Kandahar, Afghan, 2)
        clearDeck(state)
    })
    const order = { type: ActionType.OrderCapability, outOfTurn: true, order: StandingOrder.Mine }
    table.act(rival, { ...order, capability })
    table.act(
        mine,
        capability === Capability.SupplyRaid
            ? {
                  type: ActionType.Campaign,
                  cardId: 24,
                  from: Region.Punjab,
                  to: Region.Kabul,
                  armies: 3,
                  payeeId: 27,
                  defender: Russian,
                  targets: [{ kind: TargetKind.Army }, { kind: TargetKind.Army }]
              }
            : {
                  type: ActionType.Assassinate,
                  cardId: 1,
                  targetId: 92,
                  takePrize: false,
                  payeeId: 27
              }
    )
    return table
}

for (const [slug, arrange] of Object.entries(ARRANGED).filter(isWanted)) {
    const { startedGame, state } = arrange()
    const players = startedGame.players.map((player, index) => ({ ...player, name: NAMES[index] }))
    const { fileName, contents } = startingPositionFile({
        slug,
        name: slug,
        game: { ...startedGame, players },
        state
    })
    writeFileSync(join(OUT, fileName), contents)
    console.log(slug, 'arranged')
}
