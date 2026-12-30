import type { Color, Point } from '@tabletop/common'
import {
    LargeEmpireVp,
    locationKindOf,
    sum,
    type BarrelTieBreak,
    type FinalSheetRow,
    type HydratedFeudumGameState
} from '@tabletop/feudum'
import { dawnTabsTogether, stageTabShape, tabWidth } from '$lib/animators/scoreTabs.js'
import {
    BarrelCentres,
    BarrelSize,
    DiscFrame,
    seatBarrelCentre,
    spaceGeometry
} from '$lib/utils/boardGeometry.js'
import { boardMarks } from './boardMarks.js'
import { boxAround, middleOf, overlapOf, squareAround } from './boxes.js'
import type { DawnRecord } from './dawnScores.js'
import { empireSets } from './empireSets.js'
import { unionOfBoxes } from './packedChips.js'
import type { StageScore, StageTab, StageTable } from './stageTabs.js'

export interface StageGround extends Pick<StageTable, 'around' | 'spared'> {
    readonly scores: readonly StageScore[]
}

/**
 * R-6.2 The record has only counts, so they are read from the final board, which nothing changes
 * after the scoring; none where the two disagree for any seat.
 */
export function empireStage(
    state: HydratedFeudumGameState,
    sheet: readonly FinalSheetRow[]
): StageGround | undefined {
    const seats = sheet.map(({ playerId, largeEmpire }) => {
        const ruled = state.ruledSpaceIds(playerId).map((spaceId) => ({
            spaceId,
            kind: locationKindOf(state.spaces[spaceId].location),
            at: spaceGeometry(spaceId).centre
        }))
        const locations = ruled.map(({ spaceId, kind, at }) => ({
            playerId,
            vp: kind === 'feudum' ? LargeEmpireVp.feudum : LargeEmpireVp.location,
            by: squareAround(at, DiscFrame),
            key: spaceId,
            round: true
        }))
        const sets = empireSets(ruled).map(({ three, middle }) => ({
            playerId,
            vp: LargeEmpireVp.set,
            by: squareAround(middle.at, DiscFrame),
            key: `set ${middle.spaceId}`,
            three: three.map(({ kind }) => kind)
        }))
        const pays = sum([...locations, ...sets].map(({ vp }) => vp))
        return {
            locations,
            sets,
            agrees: sets.length === largeEmpire.sets && pays === largeEmpire.vp
        }
    })
    if (seats.some(({ agrees }) => !agrees)) {
        return undefined
    }
    const { kept, spared } = boardMarks(state)
    return {
        scores: [
            ...seats.flatMap(({ locations }) => locations),
            ...seats.flatMap(({ sets }) => sets)
        ],
        around: kept,
        spared
    }
}

/** In board units. */
const BarrelStep = 136
/** In px. */
const BarrelGap = { few: 6, many: 3 } as const

const barrelsMiddle = middleOf(
    unionOfBoxes(Object.values(BarrelCentres).map((at) => squareAround(at, BarrelSize)))
)

/** R-6.3 */
export function barrelTabs(
    tie: BarrelTieBreak,
    winners: readonly string[],
    barrelOf: (playerId: string) => Point,
    { scale, phone }: Pick<StageTable, 'scale' | 'phone'>
): readonly StageTab[] {
    const unit = 1 / scale
    const shape = stageTabShape(phone, 'barrel')
    const width = Math.max(...tie.map(({ barrel }) => tabWidth(shape, `${barrel}`)))
    const size = { width: width * unit, height: shape.height * unit }
    const own = tie.map(({ playerId }) => boxAround(barrelOf(playerId), size))
    const isApart = own.length === 2 && overlapOf(own[0], own[1]) === 0
    const step =
        tie.length > 3
            ? (width + BarrelGap.many) * unit
            : Math.max(BarrelStep, (width + BarrelGap.few) * unit)
    const inARow = tie.map((_, index) =>
        boxAround(
            { x: barrelsMiddle.x + (index - (tie.length - 1) / 2) * step, y: barrelsMiddle.y },
            size
        )
    )
    return tie.map(({ playerId, barrel }, index) => {
        const box = (isApart ? own : inARow)[index]
        const by = squareAround(barrelOf(playerId), BarrelSize)
        return {
            key: playerId,
            playerId,
            vp: barrel,
            text: `${barrel}`,
            shape,
            width,
            unit,
            box,
            seen: unionOfBoxes([box, by]),
            by,
            barrel: winners.includes(playerId) ? 'full' : 'less'
        }
    })
}

/** R-4.10.2 */
export const barrelsOf =
    (state: HydratedFeudumGameState, colourOf: (playerId: string) => Color) =>
    (playerId: string): Point =>
        seatBarrelCentre(colourOf(playerId), state.getPlayerState(playerId).color)

/** R-6.1 */
export function lastDawnTabs(
    state: HydratedFeudumGameState,
    record: DawnRecord,
    table: Pick<StageTable, 'scale' | 'phone' | 'shown'>
): readonly StageTab[] {
    return dawnTabsTogether(state, record, table).flatMap(({ tabs, by }, group) =>
        tabs.flatMap(({ of, vp, text, shape, unit, box }, index) =>
            'playerId' in of
                ? {
                      key: `${group} ${index}`,
                      playerId: of.playerId,
                      vp,
                      text,
                      shape,
                      width: box.width * table.scale,
                      unit,
                      box,
                      seen: unionOfBoxes([box, ...(by ? [by] : [])]),
                      ...(by ? { by } : {})
                  }
                : []
        )
    )
}
