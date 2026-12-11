// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Each is a bot game played with real actions up to the position, so Undo and the history work.
// Build the logic package first: node scripts/build-scenarios.mjs [slug]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PlayerStatus, Prng, scenarioJson } from '@tabletop/common'
import { Definition, MachineState, UrRuntime } from '@tabletop/ur-1830-bc'
import { SEATS, botAction, engine, masterSeed } from '@tabletop/ur-1830-bc/testing'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')

function newGame(slug, count) {
    return UrRuntime.initializer.initializeGame(
        {
            id: `scenario-${slug}`,
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed: 11,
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

// Plays bots until `stop` holds for the state, at or after the given round.
const only = process.argv[2]

function play(slug, { count = 4, round = 1, stop, botSeed = 7 }) {
    if (only && only !== slug) return
    const game = newGame(slug, count)
    let state = engine.startGame(game, { masterSeed }).initialState
    const random = new Prng({ seed: botSeed, invocations: 0 })
    const actions = []
    for (let step = 0; step < 6000; step++) {
        if (state.rounds.series.length >= round && stop(state)) break
        if (state.result !== undefined) throw Error(`${slug}: the game ended before the position`)
        const [playerId] = state.activePlayerIds
        const action = botAction(
            UrRuntime.hydrator.hydrateState(structuredClone(state)),
            playerId,
            random
        )
        const result = engine.executeCanonicalAction({ game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
    }
    if (state.rounds.series.length < round || !stop(state))
        throw Error(`${slug}: position not reached`)
    writeFileSync(join(OUT, `${slug}.json`), scenarioJson({ game, state, actions }))
    console.log(
        slug,
        'round',
        state.rounds.series.length,
        state.machineState,
        actions.length,
        'actions'
    )
}

const at = (machineState) => (state) => state.machineState === machineState

play('settlement-second-round', { round: 2, stop: at(MachineState.Settlement) })
play('state-turn-mid-game', {
    round: 8,
    stop: (state) =>
        state.machineState === MachineState.StateTurn &&
        state.kingdoms.some((kingdom) => kingdom.crews.length > 0 && kingdom.treasury > 100)
})
play('water-to-distribute', { round: 8, stop: at(MachineState.DistributingWater) })
play('harvest-to-use', { round: 8, stop: at(MachineState.ChoosingHarvestUse) })
play('game-end', { botSeed: 11, stop: (state) => state.result !== undefined })
