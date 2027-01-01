/// <reference types="node" />
import { ActionSource, GameEngine, type Game } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { describe, expect, it, vi } from 'vitest'
import { ActionType } from '../definition/actions.js'
import { FeudumRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import { FeudumGameStateValidator, type FeudumGameState } from '../model/gameState.js'
import { testGame } from '../testing/state.js'
import { withoutRowId } from '../testing/walk.js'

/**
 * Games recorded on the engine before a tile could ride on a card play's payment and before every
 * serf was asked to collect at once must reach the same State (`docs/game-rehearsals.md`).
 */
const engine = new GameEngine(FeudumRuntime)

const Input = Type.Object({
    type: Type.String(),
    playerId: Type.String(),
    toBarrel: Type.Optional(Type.Number())
})
type Input = Type.Static<typeof Input>

const CorpusRecord = Type.Object({
    seed: Type.String(),
    numPlayers: Type.Number(),
    inputs: Type.Array(Input),
    /** The State the earlier engine stored mid-collect, a serf asked in a turn of its own. */
    stop: Type.Optional(Type.Object({ after: Type.Number(), state: Type.Unknown() })),
    final: Type.String(),
    scores: Type.Array(Type.Number())
})
const CorpusRecordValidator = Compile(CorpusRecord)

/** A game recorded only to a point: the State it reached there, and where play stood. */
const PartRecord = Type.Object({
    seed: Type.String(),
    numPlayers: Type.Number(),
    inputs: Type.Array(Input),
    final: Type.String(),
    scores: Type.Array(Type.Number()),
    machineState: Type.String()
})
const PartRecordValidator = Compile(PartRecord)

const PaymentRecords = Type.Array(
    Type.Object({
        name: Type.String(),
        numPlayers: Type.Number(),
        start: Type.Unknown(),
        inputs: Type.Array(Input),
        final: Type.String()
    })
)
const PaymentRecordsValidator = Compile(PaymentRecords)

const CorpusFiles = [
    'corpus-3-1',
    'corpus-3-2',
    'corpus-4-1',
    'corpus-4-3',
    'corpus-4-c',
    'corpus-5-1',
    'corpus-5-2',
    'corpus-5-3',
    'corpus-5-b'
]

async function readRecord(name: string): Promise<unknown> {
    const fs = await vi.importActual<typeof import('node:fs')>('node:fs')
    const text = fs.readFileSync(
        new URL(`../testing/recorded/${name}.json`, import.meta.url),
        'utf8'
    )
    return JSON.parse(text)
}

async function corpusRecord(name: string) {
    const record = await readRecord(name)
    if (!CorpusRecordValidator.Check(record)) {
        throw Error(`${name} is not a recorded game`)
    }
    return record
}

function storedState(value: unknown): FeudumGameState {
    if (!FeudumGameStateValidator.Check(value)) {
        throw Error('A recorded State is canonical')
    }
    return value
}

/** Keys in order and absent fields dropped, as storage keeps a State. */
function stable(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(stable)
    }
    if (value !== null && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value)
                .filter(([, field]) => field !== undefined)
                .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
                .map(([key, field]) => [key, stable(field)])
        )
    }
    return value
}

async function digestOf(state: FeudumGameState): Promise<string> {
    const crypto = await vi.importActual<typeof import('node:crypto')>('node:crypto')
    return crypto
        .createHash('sha256')
        .update(JSON.stringify(stable(withoutRowId(state))))
        .digest('hex')
}

/**
 * R-4.10-H2 The earlier engine asked nobody and kept a drawn sulfur in the supply. In corpus-4-3 and
 * corpus-5-1 these answers move the Action counts and nothing else, so their `final` counts them.
 */
function keptInSupply(from: FeudumGameState): Input[] {
    return (from.flow.sulfurToStore ?? []).map(({ playerId }) => ({
        type: ActionType.StoreSulfur,
        playerId,
        toBarrel: 0
    }))
}

function play(game: Game, from: FeudumGameState, inputs: readonly Input[]): FeudumGameState {
    const send = (state: FeudumGameState, id: string, input: Input) =>
        storedState(
            engine.executeCanonicalAction({
                game,
                state,
                // A recorded id, where the record kept one, stands over the made-up one.
                action: { id, gameId: game.id, source: ActionSource.User, ...input }
            }).updatedState
        )
    return inputs.reduce((state, input, index) => {
        const after = send(state, `r${index}`, input)
        return keptInSupply(after).reduce(
            (asked, answer) => send(asked, `r${index}-${answer.playerId}`, answer),
            after
        )
    }, from)
}

function started(game: Game, seed: string): FeudumGameState {
    return storedState(engine.startGame(game, { masterSeed: seed }).initialState)
}

describe('R-4.3-H3, R-4.12-H1 games recorded on the earlier engine replay to the State they reached', () => {
    it.each(CorpusFiles)('%s, played to its end', async (name) => {
        const record = await corpusRecord(name)
        const game = testGame(record.numPlayers)
        const final = play(game, started(game, record.seed), record.inputs)
        expect(final.machineState).toBe(MachineState.EndOfGame)
        expect(final.players.map((player) => player.score)).toEqual(record.scores)
        expect(await digestOf(final)).toBe(record.final)
    })

    it('R-3.9.1, R-3.9.3, R-3.15.2, R-3.16 Improve, Tend, Déjà Vu and Feast paid the old way: a tile spent, then the payment', async () => {
        const records = await readRecord('payments-old-way')
        if (!PaymentRecordsValidator.Check(records)) {
            throw Error('payments-old-way holds recorded plays')
        }
        expect(records.map(({ name }) => name)).toEqual(['improve', 'tend', 'feast', 'deja-vu'])
        const digests = await Promise.all(
            records.map(({ numPlayers, start, inputs }) =>
                digestOf(play(testGame(numPlayers), storedState(start), inputs))
            )
        )
        expect(digests).toEqual(records.map(({ final }) => final))
    })
})

describe('R-4.12-H1 a game the earlier engine stored mid-collect', () => {
    async function midCollect() {
        const record = await corpusRecord('corpus-3-2')
        const { stop } = record
        if (!stop) {
            throw Error('corpus-3-2 stops where two serfs are asked')
        }
        return { record, stop, stored: storedState(stop.state), game: testGame(record.numPlayers) }
    }

    it('with a writ discarded before the first Collect and between the two, it reaches the same State', async () => {
        const record = await readRecord('discard-mid-collect')
        if (!PartRecordValidator.Check(record)) {
            throw Error('discard-mid-collect is a recorded game to the dawn')
        }
        const game = testGame(record.numPlayers)
        expect(record.inputs.slice(-4).map(({ type }) => type)).toEqual([
            'DiscardWrit',
            'CollectLandscapes',
            'DiscardWrit',
            'CollectLandscapes'
        ])
        const final = play(game, started(game, record.seed), record.inputs)
        expect(final.machineState).toBe(record.machineState)
        expect(final.players.map((player) => player.score)).toEqual(record.scores)
        expect(await digestOf(final)).toBe(record.final)
    })

    it('plays on from its stored State, the serfs answering in the old order, to the same end', async () => {
        const { record, stop, stored, game } = await midCollect()
        const pending = stored.flow.landscapes?.pending ?? []
        expect(pending).toHaveLength(2)
        expect(stored.activePlayerIds).toEqual([pending[0]])

        const rest = record.inputs.slice(stop.after + 1)
        expect(rest.slice(0, 2).map(({ type, playerId }) => [type, playerId])).toEqual(
            pending.map((seat) => ['CollectLandscapes', seat])
        )
        const final = play(game, stored, rest)
        expect(final.players.map((player) => player.score)).toEqual(record.scores)
        expect(await digestOf(final)).toBe(record.final)
    })

    it('replayed to the stop, it differs only in who is asked and in keeping where, not an open turn', async () => {
        const { record, stop, stored, game } = await midCollect()
        const replayed = play(
            game,
            started(game, record.seed),
            record.inputs.slice(0, stop.after + 1)
        )
        const { series } = stored.turnManager
        const open = series.at(-1)
        expect(open?.end).toBeUndefined()

        const pending = stored.flow.landscapes?.pending ?? []
        const order = stored.turnManager.turnOrder
        expect(replayed.activePlayerIds).toEqual(order.filter((seat) => pending.includes(seat)))
        expect(replayed.flow.landscapes).toEqual({ pending, askedAt: open?.start })
        expect(withoutRowId(replayed)).toEqual(
            withoutRowId({
                ...stored,
                activePlayerIds: replayed.activePlayerIds,
                flow: { ...stored.flow, landscapes: replayed.flow.landscapes },
                turnManager: { ...stored.turnManager, series: series.slice(0, -1) }
            })
        )
    })
})
