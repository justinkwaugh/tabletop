import type { AnimationContext } from '@tabletop/frontend-components'
import { sum, type FinalSheetRow, type ScoreGame } from '@tabletop/feudum'
import type { EndColumn } from './endTable.js'
import { seatsAhead } from './leaders.js'

export type EndRecord = NonNullable<ScoreGame['metadata']>

/** R-6.2 In the order they are scored. */
const Sources = [
    { stage: 'voyage', paysOf: ({ voyage }: FinalSheetRow) => voyage.vp },
    { stage: 'empire', paysOf: ({ largeEmpire }: FinalSheetRow) => largeEmpire.vp },
    { stage: 'shillings', paysOf: ({ shillings }: FinalSheetRow) => shillings.vp },
    {
        stage: 'charters',
        paysOf: ({ charters }: FinalSheetRow) => sum(charters.map(({ vp }) => vp))
    }
] as const
export type EndSource = (typeof Sources)[number]['stage']
/** R-6.3 */
export type EndStage = EndSource | 'tie'

export interface EndSum {
    readonly playerId: string
    readonly vp: number
}

/** In seconds of its Action's own timeline. */
export interface EndStop {
    readonly stage: EndStage
    readonly at: number
    readonly dropsAt: number
    readonly fliesAt: number
    readonly landsAt: number
    readonly countedAt: number
    readonly endsAt: number
    readonly sums: readonly EndSum[]
}

export interface EndRunPlan {
    readonly record: EndRecord
    readonly startsAt: number
    readonly stops: readonly EndStop[]
    readonly endsAt: number
}

/** In seconds from its start. */
const StageTimes = { drops: 0.3, flies: 1.4, lands: 1.8, counted: 1.95, ends: 2 } as const
/** R-6.3 */
const TieSeconds = 1.6
/** In seconds. */
const DropSeconds = 0.2
const DropRise = 34
const DropStep = 0.015
const DropLast = 0.1

export function dropOf(seconds: number, index: number): number | undefined {
    const gone = seconds - Math.min(DropLast, index * DropStep)
    if (gone < 0) {
        return undefined
    }
    const left = Math.max(0, 1 - gone / DropSeconds)
    return -DropRise * left * left
}

export const TurnSeconds = DropSeconds + DropLast

export function turnOf(seconds: number): { readonly width: number; readonly faceUp: boolean } {
    const turned = Math.min(1, Math.max(0, seconds / TurnSeconds))
    return { width: Math.abs(Math.cos(turned * Math.PI)), faceUp: turned >= 0.5 }
}

/** R-6.2 */
export function sumsOf(source: EndSource, { sheet }: EndRecord): readonly EndSum[] {
    const pays = Sources.find(({ stage }) => stage === source)
    return sheet
        .map((row) => ({ playerId: row.playerId, vp: pays?.paysOf(row) ?? 0 }))
        .filter(({ vp }) => vp !== 0)
}

/** R-4.4.3 A charter that pays nothing turns up with the rest. */
const turnsUp = ({ charters }: FinalSheetRow) => charters.length > 0

/** R-6.2, R-6.3 */
export function planEndRun(record: EndRecord, startsAt: number): EndRunPlan {
    let at = startsAt
    const stops: EndStop[] = []
    for (const { stage } of Sources) {
        const sums = sumsOf(stage, record)
        if (sums.length > 0 || (stage === 'charters' && record.sheet.some(turnsUp))) {
            stops.push({
                stage,
                at,
                dropsAt: at + StageTimes.drops,
                fliesAt: at + StageTimes.flies,
                landsAt: at + StageTimes.lands,
                countedAt: at + StageTimes.counted,
                endsAt: at + StageTimes.ends,
                sums
            })
            at += StageTimes.ends
        }
    }
    if (record.barrelTieBreak) {
        const endsAt = at + TieSeconds
        stops.push({
            stage: 'tie',
            at,
            dropsAt: at + StageTimes.drops,
            fliesAt: endsAt,
            landsAt: endsAt,
            countedAt: endsAt,
            endsAt,
            sums: []
        })
        at = endsAt
    }
    return { record, startsAt, stops, endsAt: at }
}

export interface EndRunMoment {
    readonly now: EndStage
    readonly paid: readonly EndColumn[]
    readonly scores: Readonly<Record<string, number>>
    readonly leading: readonly string[]
    /** R-6.3 */
    readonly told: boolean
}

interface Stand {
    readonly stop: EndStop
    readonly landed: boolean
    readonly share: number
}

/**
 * R-6.2, R-6.3 A batch publishes only its last state, so the table, the panels and the band read
 * this till the state shows.
 */
export class EndRun {
    private plan: EndRunPlan | undefined = $state.raw()
    private stand: Stand | undefined = $state.raw()
    over = $state.raw(false)
    shows: EndStage | undefined = $state.raw()
    /** In seconds since the first dropped. */
    tabs: { readonly stop: EndStop; readonly seconds: number } | undefined = $state.raw()

    plays: boolean = $derived(this.stand !== undefined)

    /** R-4.4.3 */
    dark: boolean = $derived(this.stand?.stop.stage === 'charters' && !this.stand.landed)

    moment: EndRunMoment | undefined = $derived.by(() => {
        const { plan, stand } = this
        return plan && stand && momentOf(plan, stand)
    })

    /** What an earlier run's timeline still calls is not this one's. */
    private round = 0

    play(
        timeline: AnimationContext['actionTimeline'],
        plan: EndRunPlan,
        begins: (stop: EndStop) => void = () => {}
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
        for (const stop of plan.stops) {
            const { stage, at, dropsAt, fliesAt, landsAt, countedAt } = stop
            inTurn(at, () => {
                this.plan = plan
                this.stand = { stop, landed: false, share: 0 }
                this.shows = stage
                begins(stop)
            })
            this.follow(timeline, dropsAt, TurnSeconds, (seconds) => {
                this.tabs = { stop, seconds }
            })
            if (stage === 'tie') {
                continue
            }
            inTurn(fliesAt, () => {
                this.shows = undefined
                this.tabs = undefined
            })
            this.follow(timeline, landsAt, countedAt - landsAt, (seconds) => {
                this.stand = { stop, landed: true, share: seconds / (countedAt - landsAt) }
            })
        }
        inTurn(plan.endsAt, () => this.showWhole())
    }

    showWhole() {
        this.round += 1
        this.plan = undefined
        this.stand = undefined
        this.shows = undefined
        this.tabs = undefined
        this.over = true
    }

    clear() {
        this.round += 1
        this.plan = undefined
        this.stand = undefined
        this.shows = undefined
        this.tabs = undefined
        this.over = false
    }

    private follow(
        timeline: AnimationContext['actionTimeline'],
        at: number,
        seconds: number,
        change: (gone: number) => void
    ) {
        const { round } = this
        const clock = { gone: 0 }
        const tell = () => {
            if (round === this.round) {
                change(clock.gone)
            }
        }
        timeline.to(
            clock,
            { gone: seconds, duration: seconds, ease: 'none', onStart: tell, onUpdate: tell },
            at
        )
    }
}

function momentOf({ record, stops }: EndRunPlan, { stop, landed, share }: Stand): EndRunMoment {
    const before = stops.slice(0, stops.indexOf(stop))
    const paidTo = ({ playerId, score, total }: FinalSheetRow, earlier: readonly EndStop[]) =>
        score -
        total +
        sum(
            earlier.flatMap(({ sums }) =>
                sums.filter((one) => one.playerId === playerId).map(({ vp }) => vp)
            )
        )
    const counted = landed ? [...before, stop] : before
    const standing = record.sheet.map((row) => ({
        playerId: row.playerId,
        was: paidTo(row, before),
        has: paidTo(row, counted)
    }))
    const place = Sources.findIndex(({ stage }) => stage === stop.stage)
    const told = landed && stop === stops.at(-1)
    // Told, the table is finished: a source after the last that pays has its dots with the winner.
    const past = told || place === -1 ? Sources : Sources.slice(0, place + (landed ? 1 : 0))
    return {
        now: stop.stage,
        paid: past.map(({ stage }) => stage),
        scores: Object.fromEntries(
            standing.map(({ playerId, was, has }) => [
                playerId,
                Math.round(was + (has - was) * share)
            ])
        ),
        leading: told
            ? record.winners
            : seatsAhead(standing.map(({ playerId, has }) => ({ playerId, score: has }))),
        told
    }
}
