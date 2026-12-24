// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Each is the first in a run of bot games to show what its name says, with the real actions that
// led there, so Undo and the history work.
// Build the logic package first: node scripts/build-scenarios.mjs [slug…]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GameResult, PlayerStatus, Prng, scenarioJson } from '@tabletop/common'
import {
    AskKind,
    BAGGAGE_COST,
    Definition,
    FinaleReason,
    HydratedPaxGameState,
    MachineState,
    PaxRuntime,
    PieceKind,
    SpecialAction,
    TaskKind,
    UnitKind,
    askProblem,
    assassinationProblem,
    availableSpecials,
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
    mustAct,
    neighborsOf,
    possibleDefenders,
    regionsWithArmies,
    rightmostDue,
    rulesOf,
    sourcesFor,
    supremeEmpire,
    taxBase,
    taxProblem,
    tollTotal,
    topplesGone,
    travelDestinations
} from '@tabletop/pax-pamir'
import { botAction, engine, masterSeed } from '@tabletop/pax-pamir/testing'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const NAMES = [
    'MargaretThistlewood',
    'the_railroad_baron_42',
    'Bartholomew K.',
    'Aoife',
    'dmitri_from_accounting'
]
const SEEDS = 260

function newGame(count, seed, nationBuilding) {
    return PaxRuntime.initializer.initializeGame(
        {
            id: `scenario-${seed}`,
            typeId: Definition.info.id,
            ownerId: 'p1',
            seed,
            config: nationBuilding ? { nationBuilding } : {},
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
    return regionsWithArmies(state, empire).some((from) =>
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
        nationBuilding: true,
        stop: (s) => fresh(s) && s.lastSupreme
    },
    'nation-building-end': { count: 3, nationBuilding: true, stop: (s) => s.finale !== undefined }
}

const only = process.argv.slice(2)
const wanted = Object.entries(POSITIONS).filter(
    ([slug]) => only.length === 0 || only.includes(slug)
)

function rename(game, state, actions, slug) {
    const id = `scenario-${slug}`
    return {
        game: { ...game, id },
        state: { ...state, gameId: id },
        actions: actions.map((action) => ({ ...action, gameId: id }))
    }
}

function search(count, nationBuilding, positions) {
    const left = new Map(positions)
    for (let seed = 1; seed <= SEEDS && left.size > 0; seed++) {
        const game = newGame(count, seed, nationBuilding)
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

const groups = Map.groupBy(
    wanted,
    ([, { count, nationBuilding }]) => `${count}-${!!nationBuilding}`
)
for (const positions of groups.values()) {
    const [[, { count, nationBuilding = false }]] = positions
    search(count, nationBuilding, positions)
}
