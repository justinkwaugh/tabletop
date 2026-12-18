// Writes the games the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Each is a game played with the first contract and the first legal card each time, saved
// with its whole Action History so the history and hand summaries work.
// Build the logic package first: node scripts/build-scenarios.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ActionSource, GameEngine, PlayerStatus } from '@tabletop/common'
import {
    ActionType,
    CoiffeurJassRuntime,
    declarationsFor,
    Definition,
    GameLength,
    MachineState,
    TieBreak
} from '@tabletop/coiffeur-jass'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(CoiffeurJassRuntime)

function nextAction(state, gameId, index) {
    const hydrated = CoiffeurJassRuntime.hydrator.hydrateState(structuredClone(state))
    const [playerId] = state.activePlayerIds
    const base = { id: `scenario-${index}`, gameId, playerId, source: ActionSource.User }
    if (state.machineState === MachineState.ChoosingContract) {
        const [contract] = hydrated.remainingContracts(playerId)
        const [declaration] = declarationsFor(contract)
        return { ...base, type: ActionType.ChooseContract, contract, declaration }
    }
    const [cardId] = hydrated.legalPlays(playerId)
    return { ...base, type: ActionType.PlayCard, cardId }
}

/** Plays a game from `masterSeed` until `stop(state, game)` holds or the game ends. */
function play(slug, masterSeed, config, stop) {
    const game = CoiffeurJassRuntime.initializer.initializeGame(
        {
            id: `scenario-${slug}`,
            typeId: Definition.info.id,
            ownerId: 'p0',
            config,
            players: ['Ana', 'Bruno', 'Carmen'].map((name, index) => ({
                id: `p${index}`,
                name,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    const { startedGame, initialState } = engine.startGame(game, { masterSeed })
    let state = initialState
    const actions = []
    while (state.machineState !== MachineState.EndOfGame && !stop(state, startedGame)) {
        const result = engine.executeCanonicalAction({
            game: startedGame,
            state,
            action: nextAction(state, startedGame.id, actions.length)
        })
        state = result.updatedState
        actions.push(...result.processedActions)
    }
    return { game: startedGame, state, actions }
}

function write(slug, scenario) {
    writeFileSync(join(OUT, `${slug}.json`), JSON.stringify(scenario))
}

// A seed whose game leaves the Obenabe row tied, to be settled after the last deal.
const TiedSeed = '0000000000000000000000000000000c'
const shortGame = { length: GameLength.ShortRoses, tieBreak: TieBreak.OtherContracts }
const lastDeal = (state) =>
    state.machineState === MachineState.ChoosingContract &&
    state.roundManager.series.length === state.totalDeals

// A seed whose first hand ends with a card that is dealt straight back to the player who played it.
const DealtAgainSeed = '00000000000000000000000000000001'
const fullGame = { length: GameLength.Full, tieBreak: TieBreak.Random }
const lastCard = (state) =>
    state.machineState === MachineState.Playing &&
    state.players.reduce((cards, player) => cards + player.handCount, 0) === 1

// The last card of a hand whose end cuts cards for a tied row, under Pagat's cut.
const CutSeed = '0000000000000000000000000000000c'
const cutGame = { length: GameLength.ShortRoses, tieBreak: TieBreak.Random }
function cutsNext(state, game) {
    if (!lastCard(state)) {
        return false
    }
    const { processedActions } = engine.executeCanonicalAction({
        game,
        state: structuredClone(state),
        action: nextAction(state, game.id, 0)
    })
    return processedActions.some(
        (action) => action.type === ActionType.EndHand && action.metadata?.cut !== undefined
    )
}

mkdirSync(OUT, { recursive: true })
write('last-card-dealt-again', play('last-card-dealt-again', DealtAgainSeed, fullGame, lastCard))
write('tie-cut-for', play('tie-cut-for', CutSeed, cutGame, cutsNext))
write('short-game-last-hand', play('short-game-last-hand', TiedSeed, shortGame, lastDeal))
write(
    'short-game-over',
    play('short-game-over', TiedSeed, shortGame, () => false)
)
