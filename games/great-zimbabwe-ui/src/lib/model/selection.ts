import {
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionSource,
    type StagedSelectionState
} from '@tabletop/frontend-components'

// What the player is doing on the map before an action is sent.
export enum Tool {
    Monument = 'monument',
    Craftsman = 'craftsman',
    Raise = 'raise',
    Shaman = 'shaman',
    Rain = 'rain',
    Prices = 'prices',
    // A god whose card asks for something as it is taken.
    God = 'god'
}

export type ZimbabweSelectionValues = {
    tool: Tool
    // The craftsman type to place, the square of the monument to raise, or the god to take.
    subject: string
    // Where a tile is about to go: a craftsman's placement, or the first square of a water tile.
    site: string
    // One entry a press: goods a ritual must use or leave out, or prices to set.
    picks: string[]
}

export type ZimbabweSelection = StagedSelectionState<ZimbabweSelectionValues>

export const ZimbabweStageOrder = [
    'tool',
    'subject',
    'site',
    'picks'
] as const satisfies readonly (keyof ZimbabweSelectionValues)[]
type MissingStages = Exclude<keyof ZimbabweSelectionValues, (typeof ZimbabweStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function selectedTool(selection: ZimbabweSelection): Tool | undefined {
    return getStagedSelectionValue<ZimbabweSelectionValues, 'tool'>(selection, 'tool')
}

export function selectedSubject(selection: ZimbabweSelection): string | undefined {
    return getStagedSelectionValue<ZimbabweSelectionValues, 'subject'>(selection, 'subject')
}

export function selectedSite(selection: ZimbabweSelection): string | undefined {
    return getStagedSelectionValue<ZimbabweSelectionValues, 'site'>(selection, 'site')
}

export function selectedPicks(selection: ZimbabweSelection): string[] {
    return getStagedSelectionValue<ZimbabweSelectionValues, 'picks'>(selection, 'picks') ?? []
}

export function withTool(
    selection: ZimbabweSelection,
    tool: Tool,
    source: StagedSelectionSource = 'manual'
): ZimbabweSelection {
    return setStagedSelectionValue(selection, ZimbabweStageOrder, 'tool', tool, source)
}

export function withSubject(selection: ZimbabweSelection, subject: string): ZimbabweSelection {
    return setStagedSelectionValue(selection, ZimbabweStageOrder, 'subject', subject, 'manual')
}

export function withSite(selection: ZimbabweSelection, site: string): ZimbabweSelection {
    return setStagedSelectionValue(selection, ZimbabweStageOrder, 'site', site, 'manual')
}

export function withPick(selection: ZimbabweSelection, pick: string): ZimbabweSelection {
    return pushStagedSelectionValue(selection, ZimbabweStageOrder, 'picks', [
        ...selectedPicks(selection),
        pick
    ])
}

// A craftsman tile's placement, held as one value.
export function siteKey(cell: string, turned: boolean): string {
    return `${cell}|${turned ? 't' : 'u'}`
}

export function siteOf(key: string): { cell: string; turned: boolean } {
    const [cell, turn] = key.split('|')
    return { cell, turned: turn === 't' }
}

// The plan of rituals the player looks at before their turn. It is never sent, and it outlives
// the states it was made in.
export type PlanSelectionValues = {
    // One entry a press: a monument taken into the plan or out of it, or a part left out or
    // brought back.
    presses: string[]
}

export type PlanSelection = StagedSelectionState<PlanSelectionValues>

export const PlanStageOrder = ['presses'] as const satisfies readonly (keyof PlanSelectionValues)[]

export function planPresses(selection: PlanSelection): string[] {
    return getStagedSelectionValue<PlanSelectionValues, 'presses'>(selection, 'presses') ?? []
}

export function withPlanPress(selection: PlanSelection, press: string): PlanSelection {
    return pushStagedSelectionValue(selection, PlanStageOrder, 'presses', [
        ...planPresses(selection),
        press
    ])
}
