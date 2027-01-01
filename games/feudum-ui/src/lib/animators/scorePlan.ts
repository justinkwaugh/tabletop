import type { Point } from '@tabletop/common'
import { sum, type HydratedFeudumGameState } from '@tabletop/feudum'
import type { DawnRecord, Score } from '$lib/model/dawnScores.js'
import { ViewSlideSeconds, type ViewAlong } from '$lib/model/dawnView.js'
import { unionOfBoxes } from '$lib/model/packedChips.js'
import {
    scoreSteps,
    type ScoreStep,
    type ScoreStepKind,
    type ScoreTab,
    type TabGroup,
    type TabTable
} from './scoreTabs.js'

export interface ScoreStage extends TabTable {
    readonly sideways?: boolean
    readonly view?: ViewAlong
}

export interface ScoreStop {
    readonly step: ScoreStepKind
    readonly at: number
    readonly showsAt: number
    readonly seconds: number
    readonly corner?: Point
    readonly tabs: readonly ScoreTab[]
    readonly scores: readonly Score[]
    readonly last: boolean
}

export interface ScorePlan {
    readonly record: DawnRecord
    readonly opensAt: number
    readonly stops: readonly ScoreStop[]
    readonly endsAt: number
}

const StopSeconds = { ranks: 1.3, fill: 0.85, other: 1, sideways: 1 } as const
const Longest = { sideways: 9, other: 6.5 } as const

function secondsOf(step: ScoreStepKind, sideways: boolean): number {
    if (step === 'fill') {
        return StopSeconds.fill
    }
    return sideways
        ? StopSeconds.sideways
        : step === 'ranks'
          ? StopSeconds.ranks
          : StopSeconds.other
}

type Stop = Pick<ScoreStop, 'step' | 'corner' | 'tabs' | 'scores' | 'last'>

function stopsAt(
    groups: readonly TabGroup[],
    view: ViewAlong | undefined
): readonly { readonly corner?: Point; readonly groups: readonly TabGroup[] }[] {
    if (!view || groups.length === 0) {
        return [{ groups }]
    }
    return view
        .stops(groups.map(({ seen }) => seen))
        .map(({ corner, shows }) => ({ corner, groups: shows.map((index) => groups[index]) }))
}

function sidesOf({ step, groups }: ScoreStep, view: ViewAlong | undefined) {
    const sides = [groups.filter(({ west }) => west), groups.filter(({ west }) => !west)].filter(
        (side) => side.length > 0
    )
    const whole = !view || view.holds(unionOfBoxes(groups.map(({ seen }) => seen)))
    return step !== 'ranks' || sides.length < 2 || whole ? [groups] : sides
}

function stopsOf(one: ScoreStep, view: ViewAlong | undefined): readonly Stop[] {
    const stops = (one.groups.length > 0 ? sidesOf(one, view) : [one.groups]).flatMap((side) =>
        stopsAt(side, view)
    )
    return stops.map(({ corner, groups }, index) => ({
        step: one.step,
        ...(corner ? { corner } : {}),
        tabs: groups.flatMap(({ tabs }) => tabs),
        scores: [...groups.flatMap(({ scores }) => scores), ...(index === 0 ? one.unplaced : [])],
        last: index === stops.length - 1
    }))
}

/** R-4.12.1 to R-4.12.3 */
export function planScores(
    state: HydratedFeudumGameState,
    record: DawnRecord,
    stage: ScoreStage,
    startsAt: number,
    opensAt = startsAt
): ScorePlan {
    const sideways = stage.sideways ?? false
    const stops = scoreSteps(state, record, stage).flatMap((step) => stopsOf(step, stage.view))
    const wanted = stops.map(({ step }) => secondsOf(step, sideways))
    const all = sum(wanted)
    const pace = Math.min(1, Longest[sideways ? 'sideways' : 'other'] / Math.max(all, 1))
    let at = startsAt
    const timed = stops.map((stop, index): ScoreStop => {
        const seconds = wanted[index] * pace
        const slides = stop.corner !== undefined || (index === 0 && stage.view !== undefined)
        const showsAt = slides ? at + ViewSlideSeconds : at
        const timedStop = { ...stop, at, showsAt, seconds }
        at += seconds
        return timedStop
    })
    return { record, opensAt, stops: timed, endsAt: at }
}
