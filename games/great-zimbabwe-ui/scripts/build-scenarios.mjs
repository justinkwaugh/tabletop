// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Most are bot games played with real actions up to the position, so Undo and the history work;
// the positions for the gods and specialists, one each, are arranged by hand on a bot game's map.
// Build the logic package first: node scripts/build-scenarios.mjs [slug]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ActionSource, PlayerStatus, Prng, scenarioJson } from '@tabletop/common'
import { startingPosition } from '@tabletop/common/testing'
import {
    ActionType,
    BASE_GOD_IDS,
    CraftsmanType,
    Definition,
    EKWENSU_CATTLE,
    GodId,
    MachineState,
    SCHISM_GOD_IDS,
    SpecialistId,
    ZimbabweRuntime,
    raisableMonuments,
    startGenerosity,
    technologyCardId
} from '@tabletop/great-zimbabwe'
import { SEATS, Table, botAction, engine, masterSeed } from '@tabletop/great-zimbabwe/testing'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')

function newGame(slug, count, seed) {
    return ZimbabweRuntime.initializer.initializeGame(
        {
            id: `scenario-${slug}`,
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed,
            config: {},
            players: SEATS.slice(0, count).map((name) => ({
                id: name.toLowerCase(),
                name,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

const only = process.argv[2]
const hydrate = (state) => ZimbabweRuntime.hydrator.hydrateState(structuredClone(state))
const turnPlayerId = (state) => hydrate(state).turnPlayerId()

// Plays bots until `stop` holds for the state, at or after the given round.
function play(slug, { count = 4, round = 0, stop, seed = 11, botSeed = 7, pastEnd = false }) {
    if (only && only !== slug) return
    const game = newGame(slug, count, seed)
    let state = engine.startGame(game, { masterSeed }).initialState
    const random = new Prng({ seed: botSeed, invocations: 0 })
    const actions = []
    for (let step = 0; step < 6000; step++) {
        if (state.rounds.series.length >= round && stop(state)) break
        if (state.result !== undefined && !pastEnd) {
            throw Error(`${slug}: the game ended before the position`)
        }
        const [playerId] = state.activePlayerIds
        const action = botAction(hydrate(state), playerId, random)
        const result = engine.executeCanonicalAction({ game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
    }
    if (state.rounds.series.length < round || !stop(state)) {
        throw Error(`${slug}: position not reached`)
    }
    writeFileSync(join(OUT, `${slug}.json`), scenarioJson({ game, state, actions }))
    console.log(slug, 'round', state.rounds.series.length, state.machineState, actions.length)
}

const at = (machineState) => (state) => state.machineState === machineState
const freshTurn = (state) =>
    state.machineState === MachineState.ReligionAndCulture && state.turn && !state.turn.started

play('first-monuments', { stop: at(MachineState.FirstMonuments) })
play('first-gifts', { stop: at(MachineState.Generosity) })
play('gifts-under-way', {
    count: 5,
    round: 4,
    stop: (state) =>
        state.machineState === MachineState.Generosity &&
        (state.generosity?.highestGift ?? 0) >= 2 &&
        (state.generosity?.passed.length ?? 0) >= 1
})
play('first-turn', { stop: freshTurn, round: 1 })
play('mid-game', {
    round: 5,
    stop: (state) =>
        freshTurn(state) &&
        hydrate(state).cattle(turnPlayerId(state)) >= 6 &&
        raisableMonuments(hydrate(state), turnPlayerId(state)).length > 0
})
play('late-game', {
    count: 5,
    round: 8,
    stop: (state) =>
        freshTurn(state) && raisableMonuments(hydrate(state), turnPlayerId(state)).length > 0
})
play('two-players', { count: 2, round: 4, stop: freshTurn })
play('three-players', { count: 3, round: 4, stop: freshTurn })
play('game-end', { stop: (state) => state.result !== undefined, pastEnd: true })

// ── Positions arranged by hand ──────────────────────────────────────────────────────────────
//
// The five-player map the bots lay out (seed 11), with w wood, c clay, i ivory, d diamonds,
// s a starting area and ~ water:
//
//       012345678901234567
//     0 ....~~.~~~..~.....
//     1 .i..~~~~~~c.~.....
//     2 .cc.~~~~....~.ww..
//     3 ~~~~~~~~....~.....
//     4 ..........w.~i..~~
//     5 ......c.........~~
//     6 ..~~..s..s..~..~~.
//     7 .w~~c.......~wd~~.
//     8 ........w..s~.....
//     9 ......s..c..~.....
//    10 ....w.......~...c.
//    11 ........s..s~.....
//    12 w.~~~.~~.....d..~~
//    13 ..~~~.~~i.......~~
//    14 ...i~...c......w~~
//    15 ....~...........~~
//    16 ..i.~..d..~~......
//    17 ....~.....~~.c....

// What an arrangement puts on the emptied map.
function pieces(state) {
    const tiles = {}
    return {
        monument: (playerId, cell, level = 1) => state.monuments.push({ cell, playerId, level }),
        // A technology card, and the craftsmen its holder has placed with it.
        technology(type, copy, playerId, price, ...cells) {
            state.technologies.push({
                cardId: technologyCardId(type, copy),
                playerId,
                price,
                cattle: 0
            })
            for (const cell of cells) {
                tiles[type] = (tiles[type] ?? 0) + 1
                state.craftsmen.push({
                    id: `${type}:${tiles[type]}`,
                    type,
                    playerId,
                    cell,
                    turned: false
                })
            }
        },
        god(id, playerId) {
            state.gods.push({ id, playerId, cattle: 0 })
            if (id === GodId.Ekwensu) state.ekwensuPlaque = EKWENSU_CATTLE
        },
        specialist: (id, playerId) => state.specialists.push({ id, playerId, cattle: 0 }),
        used: (cell) => (state.used[cell] = 1),
        cattle: (playerId, cattle) => (state.getPlayerState(playerId).cattle = cattle),
        // A monument for every empire that has none yet, each on its own part of the map.
        homes() {
            const homes = { shaka: '5,9', amina: '14,11', nyatsimba: '9,15', sundiata: '2,9' }
            for (const player of state.players) {
                const id = player.playerId
                if (state.monuments.some((monument) => monument.playerId === id)) continue
                const free = (cell) => !state.monuments.some((monument) => monument.cell === cell)
                const cell = [homes[id], '16,1', '5,9', '14,11'].find(
                    (home) => home !== undefined && free(home)
                )
                state.monuments.push({ cell, playerId: id, level: 1 })
            }
        }
    }
}

// A bot game played to `phase` and then cleared of everything but its map and its players, for
// `set` to arrange. `offered` gods are in the game for the taking. `play` may then take real
// actions, which are kept as the scenario's history.
function arrange(slug, options) {
    if (only && only !== slug) return
    const { count = 5, phase = MachineState.ReligionAndCulture, offered = [], set, play } = options
    const table = new Table(count)
    table.playBotUntil(phase, new Prng({ seed: 7, invocations: 0 }))
    table.edit((state) => {
        Object.assign(state, {
            monuments: [],
            craftsmen: [],
            waterTiles: [],
            resourceTiles: [],
            technologies: [],
            specialists: [],
            gods: [],
            ekwensuPlaque: undefined,
            used: {}
        })
        for (const player of state.players) player.cattle = 12
        set(pieces(state), state)
        // Every god of the position is in the game, with others of its kind to make up the eight.
        const named = [...state.gods.map((god) => god.id), ...offered]
        const kin = named.some((id) => SCHISM_GOD_IDS.includes(id))
            ? [...SCHISM_GOD_IDS, ...BASE_GOD_IDS]
            : BASE_GOD_IDS
        state.godsInPlay = [...named, ...kin.filter((id) => !named.includes(id))].slice(0, 8)
        if (state.generosity) {
            const [giverId] = state.activePlayerIds
            startGenerosity(state)
            const [firstId] = state.generosity.plaques.flatMap((plaque) => plaque.playerId ?? [])
            if (firstId !== giverId) throw Error(`${slug}: ${firstId} would give first`)
        }
    })
    const name = slug.charAt(0).toUpperCase() + slug.slice(1).replaceAll('-', ' ')
    const start = startingPosition({ slug, name, game: table.game, state: table.state })
    let state = start.state
    const actions = []
    play?.((playerId, fields) => {
        const action = {
            id: `a${state.actionCount}`,
            gameId: state.gameId,
            source: ActionSource.User,
            playerId,
            ...fields
        }
        const result = engine.executeCanonicalAction({ game: start.game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
    }, state)
    writeFileSync(join(OUT, `${slug}.json`), scenarioJson({ game: start.game, state, actions }))
    console.log(slug, state.machineState, state.activePlayerIds.join(), actions.length)
}

const { Potter, WoodCarver, IvoryCarver, VesselMaker, Blacksmith } = CraftsmanType

// Shaka plays first in every position of a turn, then Amina, Nyatsimba, Sundiata and Makeda.
// A position of the turn: Shaka's, with the god or specialist it is about.
function turn(slug, set, options = {}) {
    arrange(slug, {
        ...options,
        set(put, state) {
            set(put, state)
            put.homes()
        }
    })
}

// A position of the gifts: the first giver adores the god.
function gifts(slug, godId) {
    arrange(slug, {
        phase: MachineState.Generosity,
        set(put, state) {
            const [giverId] = state.activePlayerIds
            put.god(godId, giverId)
            for (const player of state.players) put.cattle(player.playerId, 8)
            put.homes()
        }
    })
}

// ── The gods of the game ────────────────────────────────────────────────────────────────────

// Pottery beside the monument and a wood carving by way of Sundiata's monument, each for 1.
turn('god-anansi', (put) => {
    put.god(GodId.Anansi, 'shaka')
    put.monument('shaka', '5,9', 2)
    put.technology(Potter, 1, 'nyatsimba', 3, '4,8')
    put.technology(WoodCarver, 1, 'sundiata', 3, '0,8')
})

// One clay in reach of the potter, and two monuments to raise with it.
turn('god-atete', (put) => {
    put.god(GodId.Atete, 'shaka')
    put.monument('shaka', '14,11')
    put.monument('shaka', '17,11')
    put.technology(Potter, 1, 'amina', 1, '15,9')
})

// Prices to change either way before anything else.
turn('god-dziva', (put) => {
    put.god(GodId.Dziva, 'shaka')
    put.technology(Potter, 1, 'shaka', 3, '4,8')
    put.technology(WoodCarver, 1, 'shaka', 1, '0,8')
})

gifts('god-elegua', GodId.Elegua)

// A monument of level 2 brings 4 cattle.
turn('god-engai', (put) => {
    put.god(GodId.Engai, 'shaka')
    put.monument('shaka', '5,9', 2)
    put.technology(Potter, 1, 'nyatsimba', 2, '4,8')
})

// The ivory carver is four steps from the monument.
turn('god-eshu', (put) => {
    put.god(GodId.Eshu, 'shaka')
    put.monument('shaka', '14,15')
    put.technology(IvoryCarver, 1, 'amina', 2, '9,12')
})

// Two technologies held at 1 each, and every further one at 1.
turn('god-gu', (put) => {
    put.god(GodId.Gu, 'shaka')
    put.technology(Potter, 1, 'shaka', 2, '4,8')
    put.technology(WoodCarver, 1, 'shaka', 2, '0,8')
})

turn('god-obatala', (put) => put.god(GodId.Obatala, 'shaka'))

// The pottery reaches the monument by way of Amina's, and the fee comes back.
turn('god-qamata', (put) => {
    put.god(GodId.Qamata, 'shaka')
    put.monument('shaka', '8,7')
    put.monument('amina', '5,9')
    put.technology(Potter, 1, 'nyatsimba', 2, '4,8')
})

gifts('god-shadipinyi', GodId.Shadipinyi)

// One wood carver with two woods, for a ritual of two goods.
turn('god-tsui-goab', (put) => {
    put.god(GodId.TsuiGoab, 'shaka')
    put.monument('shaka', '16,1', 2)
    put.technology(WoodCarver, 1, 'makeda', 2, '14,3')
})

// Two empires stand exactly at their requirements; the last turn of the round is Xango's.
arrange('god-xango', {
    count: 4,
    set(put, state) {
        const order = state.turnManager.turnOrder
        const [rivalId] = order
        const xangoId = order.at(-1)
        put.god(GodId.Xango, xangoId)
        put.monument(rivalId, '4,4', 4)
        put.monument(rivalId, '8,4', 3)
        put.monument(xangoId, '1,7', 4)
        put.monument(xangoId, '10,4', 2)
        put.monument(xangoId, '3,1')
        put.monument(xangoId, '9,0')
        for (const [index, playerId] of state.turnManager.turnOrder.slice(1, -1).entries()) {
            put.monument(playerId, ['14,7', '15,11'][index])
        }
    },
    play(act, state) {
        for (const playerId of state.turnManager.turnOrder.slice(0, -1)) {
            act(playerId, { type: ActionType.EndTurn })
        }
    }
})

// ── The specialists ─────────────────────────────────────────────────────────────────────────

turn('specialist-herd', (put) => put.specialist(SpecialistId.Herd, 'shaka'))
turn('specialist-builder', (put) => put.specialist(SpecialistId.Builder, 'shaka'))
turn('specialist-nomads', (put) => put.specialist(SpecialistId.Nomads, 'shaka'))
// A potter whose clay is all used up for the round, for the Shaman to supply.
turn('specialist-shaman', (put) => {
    put.specialist(SpecialistId.Shaman, 'shaka')
    put.technology(Potter, 1, 'nyatsimba', 2, '4,8')
    put.used('4,7')
    put.used('6,5')
})
turn('specialist-rain-ceremony', (put) => put.specialist(SpecialistId.RainCeremony, 'shaka'))

// ── The gods of Schism ──────────────────────────────────────────────────────────────────────

// The potter's clay is used up for the round; wood is in its reach.
turn('schism-agwu-nsi', (put) => {
    put.god(GodId.AgwuNsi, 'shaka')
    put.technology(Potter, 1, 'nyatsimba', 2, '4,8')
    put.used('4,7')
    put.used('6,5')
})

gifts('schism-aja', GodId.Aja)

// Shaka's own vessel maker works on Nyatsimba's pottery.
turn('schism-aje-shaluga', (put) => {
    put.god(GodId.AjeShaluga, 'shaka')
    put.technology(Potter, 1, 'nyatsimba', 3, '4,8')
    put.technology(VesselMaker, 1, 'shaka', 2, '6,7')
})

// Amina's requirement stands at 37, Nyatsimba's at 23.
turn(
    'schism-alajire',
    (put) => {
        put.technology(Potter, 1, 'amina', 2, '4,8')
        put.technology(Potter, 2, 'amina', 2, '15,9')
        put.technology(WoodCarver, 1, 'amina', 2, '0,8')
        put.technology(WoodCarver, 2, 'amina', 2, '14,3')
        put.technology(VesselMaker, 1, 'amina', 2, '6,7')
        put.technology(IvoryCarver, 2, 'nyatsimba', 2, '9,12')
    },
    { offered: [GodId.Alajire, GodId.Xango] }
)

// Two monuments below level 3 to choose between.
turn(
    'schism-anyanwu',
    (put) => {
        put.monument('shaka', '5,9')
        put.monument('shaka', '8,7', 2)
    },
    { offered: [GodId.Anyanwu] }
)

// Shaka holds 1 cattle; Amina's pottery costs 3.
turn('schism-ekwensu', (put) => {
    put.god(GodId.Ekwensu, 'amina')
    put.technology(Potter, 1, 'amina', 3, '4,8')
    put.cattle('shaka', 1)
})

// Ogun for the taking, with clay and wood by Shaka's monument for a Blacksmith.
turn('schism-ogun', () => {}, { offered: [GodId.Ogun] })

// A Blacksmith between clay and wood, beside the monument.
turn('schism-blacksmith', (put) => {
    put.god(GodId.Ogun, 'shaka')
    put.monument('shaka', '6,10')
    put.technology(Blacksmith, 1, 'shaka', 2, '4,8')
})

turn('schism-ovia', (put) => {
    put.god(GodId.Ovia, 'shaka')
    put.technology(Potter, 1, 'nyatsimba', 3, '4,8')
})

turn('schism-oya', (put) => {
    put.god(GodId.Oya, 'shaka')
    put.technology(Potter, 1, 'nyatsimba', 2, '4,8')
})

// Clay, potter, wood and wood carver touch in a line; the wood carver is five steps away.
turn('schism-simbi', (put) => {
    put.god(GodId.Simbi, 'shaka')
    put.monument('shaka', '5,5', 2)
    put.technology(Potter, 1, 'nyatsimba', 2, '4,8')
    put.technology(WoodCarver, 1, 'sundiata', 2, '3,10')
})

// A monument of level 2 with one good in reach.
turn('schism-tiurakh', (put) => {
    put.god(GodId.Tiurakh, 'shaka')
    put.monument('shaka', '5,9', 2)
    put.technology(Potter, 1, 'nyatsimba', 2, '4,8')
})

// Amina's monument stands beside the potter.
turn('schism-yemoja', (put) => {
    put.god(GodId.Yemoja, 'shaka')
    put.monument('shaka', '14,11')
    put.monument('amina', '5,9')
    put.technology(Potter, 1, 'nyatsimba', 2, '4,8')
})
