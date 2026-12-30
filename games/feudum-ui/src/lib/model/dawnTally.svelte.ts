import type { AnimationContext } from '@tabletop/frontend-components'
import { sunray, type Epoch, type SunrayId } from '@tabletop/feudum'
import type { ScorePlan } from '$lib/animators/scorePlan.js'
import {
    dawnTableRows,
    ScoreColumns,
    scoresIn,
    type DawnRecord,
    type DawnTableRow,
    type Score,
    type ScoreColumn
} from './dawnScores.js'

/** R-4.12 */
export interface DawnTableView {
    readonly epoch: Epoch
    readonly rows: readonly DawnTableRow[]
    readonly now?: ScoreColumn
}

const TableSeconds = 2
const SeenSeconds = 0.5

/** R-4.12 Read from the steps that play: a batch publishes only its last state. */
export class DawnTally {
    plays: Epoch | undefined = $state.raw()
    placed = $state.raw(false)
    isSkipped = $state.raw(false)
    private record: DawnRecord | undefined = $state.raw()
    private counted: readonly Score[] = $state.raw([])
    private begun: readonly ScoreColumn[] = $state.raw([])
    private now: ScoreColumn | undefined = $state.raw()

    table: DawnTableView | undefined = $derived(
        this.record && {
            epoch: sunray(this.record.epoch).epoch,
            rows: dawnTableRows(this.record, this.counted, this.begun),
            ...(this.now ? { now: this.now } : {})
        }
    )

    /**
     * R-4.12.3 A press right after the one that ended the steps puts the table away and answers
     * nothing that opens under it.
     */
    holds: boolean = $derived(this.isSkipped && this.table !== undefined)

    justGone = $state.raw(false)
    private seen: ReturnType<typeof setTimeout> | undefined

    /** What an earlier dawn's steps still call is not this one's. */
    private round = 0
    private timer: ReturnType<typeof setTimeout> | undefined
    private standsUntil = 0

    get secondsLeft(): number {
        return this.record ? Math.max(0, this.standsUntil - performance.now()) / 1000 : 0
    }

    /** R-4.12 */
    begin(sunrayId: SunrayId) {
        this.plays = sunray(sunrayId).epoch
        this.isSkipped = false
    }

    play(
        timeline: AnimationContext['actionTimeline'],
        { record, opensAt, stops, endsAt }: ScorePlan
    ) {
        const { round } = this
        const inTurn = (at: number, change: () => void) =>
            timeline.call(
                () => {
                    if (round === this.round) {
                        change()
                    }
                },
                undefined,
                at
            )
        inTurn(opensAt, () => this.open(record))
        for (const { at, showsAt, step, scores } of stops) {
            inTurn(at, () => {
                this.now = step === 'fill' ? undefined : step
            })
            inTurn(showsAt, () => {
                this.begun = step === 'fill' ? ScoreColumns : columnsTo(step)
                this.counted = [...this.counted, ...scores]
            })
        }
        inTurn(endsAt, () => this.showWhole(record))
    }

    showWhole(record: DawnRecord) {
        this.open(record)
        this.now = undefined
        this.begun = ScoreColumns
        this.counted = ScoreColumns.flatMap((column) => scoresIn(record, column))
        if (this.timer === undefined) {
            this.standsUntil = performance.now() + TableSeconds * 1000
            this.timer = setTimeout(() => this.timeIsUp(), TableSeconds * 1000)
        }
    }

    close() {
        if (this.holds) {
            this.goes()
        }
        clearTimeout(this.timer)
        this.timer = undefined
        this.record = undefined
    }

    settle() {
        if (this.plays !== undefined && !this.isSkipped) {
            this.goes()
        }
        this.round += 1
        this.plays = undefined
        this.placed = false
        if (this.record) {
            this.showWhole(this.record)
            if (this.secondsLeft === 0) {
                this.close()
            }
        }
    }

    clear() {
        this.round += 1
        this.plays = undefined
        this.placed = false
        this.close()
        clearTimeout(this.seen)
        this.justGone = false
    }

    private goes() {
        clearTimeout(this.seen)
        this.justGone = true
        this.seen = setTimeout(() => {
            this.justGone = false
        }, SeenSeconds * 1000)
    }

    private timeIsUp() {
        if (this.plays === undefined) {
            this.close()
        }
    }

    private open(record: DawnRecord) {
        if (this.record !== record) {
            this.close()
            this.counted = []
            this.begun = []
            this.now = undefined
            this.record = record
            this.placed = true
        }
    }
}

const columnsTo = (column: ScoreColumn) => ScoreColumns.slice(0, ScoreColumns.indexOf(column) + 1)
