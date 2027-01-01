import type { Color, GameAction } from '@tabletop/common'
import {
    isScoreGame,
    sum,
    type FinalSheetRow,
    type HydratedFeudumGameState,
    type WritId
} from '@tabletop/feudum'
import type { DawnRecord } from './dawnScores.js'
import { sumsOf, type EndRecord, type EndSource, type EndStage } from './endRun.svelte.js'
import { barrelsOf, barrelTabs, empireStage, lastDawnTabs, type StageGround } from './endStages.js'
import type { EndPurse, PressedColumn } from './endTable.js'
import { lastDawnOf } from './gameEnd.js'
import { stageTabs, voyageStage, type StageTab, type StageTable } from './stageTabs.js'

/** R-4.4.3 */
export interface TurnedCharter {
    readonly playerId: string
    readonly writId: WritId
    readonly vp: number
}

/** R-6.1, R-6.2, R-6.3 */
export interface EndCounted {
    readonly state: HydratedFeudumGameState
    readonly record: EndRecord
    /** R-6.1 None where the game keeps none of its last dawn. */
    readonly dawn?: DawnRecord
    readonly colourOf: (playerId: string) => Color
}

export interface StageShown {
    readonly tabs: readonly StageTab[]
    /** R-6.2 */
    readonly purses?: readonly EndPurse[]
    readonly charters?: readonly TurnedCharter[]
}

type TableNow = Pick<StageTable, 'scale' | 'phone' | 'shown'>
const Nothing: StageShown = { tabs: [] }

/** R-6.2 */
const chartersOf = (sheet: readonly FinalSheetRow[]): readonly TurnedCharter[] =>
    sheet.flatMap(({ playerId, charters }) => charters.map((one) => ({ playerId, ...one })))

function voyageShown({ state, record }: EndCounted, table: TableNow): StageShown {
    const { scores, around } = voyageStage(state, sumsOf('voyage', record))
    return { tabs: stageTabs(scores, { ...table, around }) }
}

/**
 * R-6.1 Where the record tells no place for some of it, what the dawn paid each seat stands alone.
 */
function dawnShown({ state, dawn }: EndCounted, table: TableNow): StageShown {
    if (!dawn) {
        return Nothing
    }
    const tabs = lastDawnTabs(state, dawn, table)
    const paid = dawn.sheet.map(({ playerId, total }) => ({ playerId, vp: total }))
    const addsUp = paid.every(
        ({ playerId, vp }) =>
            sum(tabs.filter((tab) => tab.playerId === playerId).map((tab) => tab.vp)) === vp
    )
    return addsUp ? { tabs } : { tabs: [], purses: paid.filter(({ vp }) => vp !== 0) }
}

/** By the count: one press asks for them in many views. */
const empireGrounds = new WeakMap<
    EndCounted,
    Pick<TableNow, 'scale' | 'phone'> & {
        readonly ground: StageGround | undefined
        readonly plain: readonly StageTab[]
    }
>()

function empireWithNoView(counted: EndCounted, { scale, phone }: TableNow) {
    const kept = empireGrounds.get(counted)
    if (kept?.scale === scale && kept.phone === phone) {
        return kept
    }
    const ground = empireStage(counted.state, counted.record.sheet)
    const plain = ground ? stageTabs(ground.scores, { scale, phone, ...ground }) : []
    const made = { scale, phone, ground, plain }
    empireGrounds.set(counted, made)
    return made
}

/** R-6.2 Where the board and the record disagree, what the record pays each seat stands alone. */
function empireShown(counted: EndCounted, table: TableNow): StageShown {
    const { ground, plain } = empireWithNoView(counted, table)
    if (!ground) {
        return { tabs: [], purses: sumsOf('empire', counted.record) }
    }
    return { tabs: table.shown ? stageTabs(ground.scores, { ...table, ...ground }, plain) : plain }
}

const Shown: Record<EndSource, (counted: EndCounted, table: TableNow) => StageShown> = {
    voyage: voyageShown,
    empire: empireShown,
    shillings: ({ record }) => ({
        tabs: [],
        purses: record.sheet.map(({ playerId, shillings }) => ({ playerId, ...shillings }))
    }),
    charters: ({ record }) => ({ tabs: [], charters: chartersOf(record.sheet) })
}

export function stageShown(
    stage: EndStage | 'dawn',
    counted: EndCounted,
    table: TableNow
): StageShown {
    const { state, record, colourOf } = counted
    if (stage === 'dawn') {
        return dawnShown(counted, table)
    }
    if (stage === 'tie') {
        const tie = record.barrelTieBreak
        return tie
            ? { tabs: barrelTabs(tie, record.winners, barrelsOf(state, colourOf), table) }
            : Nothing
    }
    return Shown[stage](counted, table)
}

export function pressedColumns(counted: EndCounted): ReadonlySet<PressedColumn> {
    const columns = [
        'dawn',
        'voyage',
        'empire',
        'shillings',
        'charters',
        'tie'
    ] as const satisfies readonly PressedColumn[]
    const table = { scale: 1, phone: false }
    return new Set(
        columns.filter((column) => {
            const { tabs, purses = [], charters = [] } = stageShown(column, counted, table)
            return tabs.length > 0 || purses.some(({ vp }) => vp !== 0) || charters.length > 0
        })
    )
}

export function endCountedOf(
    actions: readonly GameAction[],
    state: HydratedFeudumGameState,
    colourOf: EndCounted['colourOf']
): EndCounted | undefined {
    const score = actions.findLast((action) => isScoreGame(action))
    const record = isScoreGame(score) ? score.metadata : undefined
    const dawn = lastDawnOf(actions)
    return record && { state, record, ...(dawn ? { dawn } : {}), colourOf }
}
