import recorded from '../../../../feudum/src/testing/recorded/corpus-5-b.json'
import { FeudumHost } from './sessionHarness.js'

const Names = ['Ana', 'Bram', 'Cleo', 'Dov', 'Esme'] as const

/** Two thirds in, so every kind of turn is behind it and most of the log is still to come. */
const WellIn = 250

/** In ms, so each entry of its log tells a time of its own. */
const Apart = 100_000

/** Recorded to its end (`docs/game-rehearsals.md`), played up to an input. */
export function recordedTable(until?: 'Move' | 'KeepWrits', names: readonly string[] = Names) {
    const stop =
        until === undefined
            ? recorded.inputs.length
            : recorded.inputs.findIndex(({ type }, index) => index > WellIn && type === until)
    const host = new FeudumHost(recorded.numPlayers, names, recorded.seed)
    host.playRecorded(recorded.inputs.slice(0, stop), Apart)
    return { host, next: recorded.inputs.at(stop)?.playerId ?? host.order[0] }
}
