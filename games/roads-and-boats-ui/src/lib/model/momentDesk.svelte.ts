import { untrack } from 'svelte'
import { happenedIn } from '$lib/history/happened.js'
import { historyEntries } from '$lib/history/historyEntries.js'
import { Reading, linesOf, type HistoryLine } from '$lib/history/lines.js'
import { momentOf, type Moment } from '$lib/history/moment.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

// A line of the history that the player reads, and the map as it was right after it.
export class MomentDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    private wanted: { key: string; reading: Reading } | undefined = $state.raw()

    lines: HistoryLine[] = $derived.by(() => linesOf(historyEntries(this.session.actions)))
    // Only somebody who reads a line needs them all.
    line: HistoryLine | undefined = $derived.by(
        () => this.wanted && this.lines.find(({ key }) => key === this.wanted?.key)
    )

    // What others do meanwhile changes nothing about it, so it is drawn once.
    private readonly told: string = $derived.by(() => this.line?.actionIds.join() ?? '')
    moment: Moment | undefined = $derived.by(() => {
        this.shown = this.told === '' ? undefined : untrack(() => this.look())
        return this.shown
    })
    // From one line to the next everything stands where it stood, but for what came and went.
    private shown: Moment | undefined

    private look(): Moment | undefined {
        const { gameState, actions, map } = this.session
        if (!this.line) return undefined
        const happened = happenedIn(gameState.dehydrate(), actions, this.line.actionIds)
        return momentOf(happened, this.shown?.past ?? map.arrangement)
    }

    // Those that are read the same way, in the order of the history.
    private peers: HistoryLine[] = $derived.by(() =>
        this.lines.filter(({ reading }) => !reading || reading === this.wanted?.reading)
    )
    private at: number = $derived.by(() =>
        this.peers.findIndex(({ key }) => key === this.wanted?.key)
    )
    earlier: HistoryLine | undefined = $derived.by(() =>
        this.at > 0 ? this.peers[this.at - 1] : undefined
    )
    later: HistoryLine | undefined = $derived.by(() =>
        this.at < 0 ? undefined : this.peers[this.at + 1]
    )

    read({ key, reading }: HistoryLine) {
        this.wanted = { key, reading: reading ?? this.wanted?.reading ?? Reading.Lines }
    }

    toggle(key: string) {
        const line = this.lines.find((one) => one.key === key)
        if (!line || key === this.line?.key) this.close()
        else this.read(line)
    }

    close() {
        this.wanted = undefined
    }
}
