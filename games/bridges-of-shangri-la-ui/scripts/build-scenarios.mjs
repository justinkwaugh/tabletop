// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultGameConfig, GameEngine, PlayerStatus, Prng } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ActionType,
    BridgesInfo,
    BridgesRuntime,
    Definition,
    Discipline,
    HydratedBeginJourney,
    HydratedBridgesGameState,
    HydratedPlaceMaster,
    HydratedRecruitStudents
} from '@tabletop/bridges-of-shangri-la'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(BridgesRuntime)
const NAMES = ['Alice', 'Bob', 'Carol', 'Dave']
const { Book, Mask, Claw, Eye, Mushroom, Candle, Moon } = Discipline
const [ALICE, BOB, CAROL, DAVE] = NAMES.map((_, index) => `player-${index + 1}`)

function newGame(count, config = {}) {
    const playerIds = [ALICE, BOB, CAROL, DAVE].slice(0, count)
    const game = BridgesRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'bridges',
            ownerId: 'owner',
            seed: 7,
            config: { ...defaultGameConfig(BridgesInfo.configurator?.options ?? []), ...config },
            players: playerIds.map((id, index) => ({
                id,
                name: NAMES[index],
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    const { startedGame, initialState: state } = engine.startGame(game, {
        startingPositions: { playerIds }
    })
    return { game: startedGame, state }
}

function legalActions(state, playerId, types) {
    const placements = state.board.villages.flatMap((_, village) =>
        Object.values(Discipline).map((masterType) => ({ village, masterType }))
    )
    const choices = []
    for (const type of types) {
        if (type === ActionType.PlaceMaster || type === ActionType.RecruitStudents) {
            const rule =
                type === ActionType.PlaceMaster ? HydratedPlaceMaster : HydratedRecruitStudents
            for (const placement of placements) {
                if (rule.isValidPlacement(state, playerId, placement).valid) {
                    choices.push({ type, placement })
                }
            }
        } else if (type === ActionType.BeginJourney) {
            for (const [from, village] of state.board.villages.entries()) {
                if (!HydratedBeginJourney.isValidSourceVillage(state, playerId, from).valid)
                    continue
                for (const to of village.neighbors) choices.push({ type, from, to })
            }
        }
    }
    return choices
}

// Plays legally, recruiting more than anything else, until `done` says to stop.
function play({ game, state }, seed, done) {
    const random = new Prng({ seed, invocations: 0 }).random
    for (let index = 0; !done(state) && !state.result; index++) {
        const hydrated = BridgesRuntime.hydrator.hydrateState(state)
        const playerId = hydrated.activePlayerIds[0]
        const types = engine.getValidActionTypesForPlayer(game, state, playerId)
        const journeys = types.includes(ActionType.BeginJourney) && random() < 0.28
        const recruits = types.includes(ActionType.RecruitStudents) && random() < 0.75
        const wanted = journeys
            ? [ActionType.BeginJourney]
            : recruits
              ? [ActionType.RecruitStudents]
              : types
        const choices = legalActions(hydrated, playerId, wanted)
        const choice = choices[Math.floor(random() * choices.length)] ?? { type: ActionType.Pass }
        const action = {
            ...choice,
            id: `scenario-${index}`,
            gameId: state.gameId,
            source: 'user',
            playerId
        }
        state = engine.executeCanonicalAction({ game, state, action }).updatedState
    }
    return { game, state }
}

// Tries seed after seed for a game that reaches the position before it ends.
function playUntil(count, done) {
    for (let seed = 1; seed < 200; seed++) {
        const played = play(newGame(count, { standardDeployment: true }), seed, done)
        if (!played.state.result) return played
    }
    throw Error('No game reached the position')
}

function arrange({ game, state }, villages, peaceBetween = []) {
    const hydrated = new HydratedBridgesGameState(state)
    hydrated.standardDeployment = true
    for (const [village, scholars] of Object.entries(villages)) {
        for (const [discipline, playerId, count] of scholars) {
            const player = hydrated.getPlayerState(playerId)
            hydrated.board.villages[village].addMaster(discipline, playerId)
            player.removePiece(discipline)
            if (count === 2) {
                hydrated.board.villages[village].addStudent(discipline, playerId)
                player.removePiece(discipline)
            }
        }
    }
    for (const [a, b] of peaceBetween) {
        for (const [end, other] of [
            [a, b],
            [b, a]
        ]) {
            const village = hydrated.board.villages[end]
            village.neighbors = village.neighbors.filter((neighbor) => neighbor !== other)
            if (village.neighbors.length === 0) {
                village.stone = true
                hydrated.stones--
            }
        }
    }
    hydrated.score()
    return { game, state: hydrated.dehydrate() }
}

function write(slug, name, scenario) {
    const file = startingPositionFile({ slug, name, ...scenario })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

const peaceMarkers = (state) => state.board.villages.filter(({ stone }) => stone).length
const aliceToAct = (state) =>
    state.activePlayerIds[0] === ALICE && state.machineState === 'StartOfTurn'

write(
    'four-guilds-midgame',
    'Four guilds, midgame',
    play(newGame(4, { standardDeployment: true }), 11, (state) => {
        return peaceMarkers(state) >= 3 && aliceToAct(state)
    })
)
write(
    'two-guilds-midgame',
    'Two guilds, midgame',
    play(newGame(2, { standardDeployment: true }), 5, (state) => {
        return peaceMarkers(state) >= 4 && aliceToAct(state)
    })
)
write(
    'last-peace-marker',
    'Last Peace marker',
    playUntil(3, (state) => {
        return state.stones <= 1 && aliceToAct(state)
    })
)
write(
    'deploying',
    'Deploying',
    play(newGame(3), 3, (state) => {
        return state.players.every(({ score }) => score === 3) && aliceToAct(state)
    })
)
write(
    'rulebook-migrations',
    'Rulebook migrations',
    arrange(
        newGame(4),
        {
            1: [
                [Book, DAVE, 1],
                [Mask, DAVE, 1],
                [Eye, BOB, 1],
                [Moon, BOB, 2]
            ],
            2: [
                [Book, CAROL, 2],
                [Mask, DAVE, 2],
                [Claw, ALICE, 2],
                [Mushroom, CAROL, 1],
                [Moon, ALICE, 2]
            ],
            7: [
                [Mask, DAVE, 2],
                [Eye, BOB, 2],
                [Candle, BOB, 2],
                [Moon, ALICE, 2]
            ],
            8: [
                [Book, CAROL, 2],
                [Mask, CAROL, 2],
                [Claw, ALICE, 1],
                [Candle, ALICE, 2],
                [Moon, ALICE, 1]
            ]
        },
        [
            [7, 4],
            [7, 10],
            [7, 11]
        ]
    )
)
