import {
    getStagedSelectionEntry,
    clearStagedSelectionAtOrAfter,
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import { CardUse, NATION_IDS, WaterworkKind, type NationId } from '@tabletop/ur-1830-bc'

// What the player is choosing on the board before an action is sent.
export enum Tool {
    Buy = 'buy',
    Sell = 'sell',
    Dig = 'dig',
    Reservoir = 'reservoir',
    Pump = 'pump',
    Calah = 'calah',
    Barahshum = 'barahshum',
    Offer = 'offer',
    Assimilate = 'assimilate',
    Store = 'store',
    Water = 'water'
}

export type UrSelectionValues = {
    tool: Tool
    // The hex, nation or crew the tool works on.
    target: string
    // Lands to sell, a canal's path, or where water goes: one press each.
    picks: string[]
}

export type UrSelection = StagedSelectionState<UrSelectionValues>

export const UrStageOrder = [
    'tool',
    'target',
    'picks'
] as const satisfies readonly (keyof UrSelectionValues)[]
type MissingStages = Exclude<keyof UrSelectionValues, (typeof UrStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function selectedTool(selection: UrSelection): Tool | undefined {
    return getStagedSelectionValue<UrSelectionValues, 'tool'>(selection, 'tool')
}

// Whether the player chose the tool themselves, rather than it coming with another choice.
export function toolChosen(selection: UrSelection): boolean {
    return (
        getStagedSelectionEntry<UrSelectionValues, 'tool'>(selection, 'tool')?.source === 'manual'
    )
}

export function selectedTarget(selection: UrSelection): string | undefined {
    return getStagedSelectionValue<UrSelectionValues, 'target'>(selection, 'target')
}

export function isNationId(target: string | undefined): target is NationId {
    return NATION_IDS.some((nationId) => nationId === target)
}

export function isWaterworkKind(target: string | undefined): target is WaterworkKind {
    return target === WaterworkKind.Reservoir || target === WaterworkKind.Pump
}

// The tools that build a waterwork from its card.
type BuildTool = Tool.Reservoir | Tool.Pump
const BUILDS: Record<BuildTool, { kind: WaterworkKind; use: CardUse }> = {
    [Tool.Reservoir]: { kind: WaterworkKind.Reservoir, use: CardUse.Reservoir },
    [Tool.Pump]: { kind: WaterworkKind.Pump, use: CardUse.Pump }
}

export function buildOf(tool: Tool | undefined): { kind: WaterworkKind; use: CardUse } | undefined {
    return tool === Tool.Reservoir || tool === Tool.Pump ? BUILDS[tool] : undefined
}

export function buildToolFor(use: CardUse): BuildTool | undefined {
    if (use === CardUse.Reservoir) return Tool.Reservoir
    if (use === CardUse.Pump) return Tool.Pump
    return undefined
}

export function selectedPicks(selection: UrSelection): string[] {
    return getStagedSelectionValue<UrSelectionValues, 'picks'>(selection, 'picks') ?? []
}

export function withTool(selection: UrSelection, tool: Tool, source: 'manual' | 'auto' = 'manual') {
    return setStagedSelectionValue(selection, UrStageOrder, 'tool', tool, source)
}

export function withTarget(
    selection: UrSelection,
    target: string,
    source: 'manual' | 'auto' = 'manual'
) {
    return setStagedSelectionValue(selection, UrStageOrder, 'target', target, source)
}

export function withoutTarget(selection: UrSelection) {
    return clearStagedSelectionAtOrAfter(selection, UrStageOrder, 'target')
}

export function withPicks(selection: UrSelection, picks: string[]) {
    return pushStagedSelectionValue(selection, UrStageOrder, 'picks', picks)
}
