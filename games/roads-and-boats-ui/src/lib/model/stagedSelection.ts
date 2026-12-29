import {
    clearStagedSelectionAtOrAfter,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionSource,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type {
    BuildingType,
    Fare,
    Good,
    Goods,
    Handover,
    HolderId,
    PlaceId,
    Position,
    TileId
} from '@tabletop/roads-and-boats'

export type Mode =
    | { readonly kind: 'train' }
    | { readonly kind: 'home' }
    | { readonly kind: 'taxi' }
    | { readonly kind: 'project'; readonly building: BuildingType }
    | { readonly kind: 'shaft'; readonly buildingId: string }

// Where a press led: the tiles nobody may still come to first, and those where nobody may still
// produce.
export type Crossing = {
    readonly uncontested: readonly TileId[]
    readonly quiet: readonly TileId[]
    // Held for the only business school of its kind, which others could build elsewhere.
    readonly isSchool?: boolean
}

export type Dealing = { readonly toId: string; readonly give: Goods; readonly take: Goods }

export type Asking = { readonly otherId: string; readonly handovers: readonly Handover[] }

export type RaisedBid = { readonly lotId: string; readonly price: number }

export type SelectionValues = {
    later: true
    hand: string
    shore: PlaceId
    job: string
    mode: Mode
    site: PlaceId
    geese: number
    landing: Position
    recipe: Good
    payer: HolderId
    to: HolderId
    donkey: string
    retired: string
    leaveAt: Position
    way: string
    fare: Fare
    offering: Goods
    dealing: Dealing
    asking: Asking
    lotGood: Good
    raised: RaisedBid
    boats: readonly string[]
    held: Crossing
}

export type Stage = keyof SelectionValues
export type Selection = StagedSelectionState<SelectionValues>

export const STAGES = [
    'later',
    'hand',
    'shore',
    'job',
    'payer',
    'mode',
    'site',
    'geese',
    'landing',
    'recipe',
    'to',
    'donkey',
    'retired',
    'leaveAt',
    'way',
    'fare',
    'offering',
    'dealing',
    'asking',
    'lotGood',
    'raised',
    'boats',
    'held'
] as const satisfies readonly Stage[]

type MissingStages = Exclude<Stage, (typeof STAGES)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function chooseStage<S extends Stage>(
    selection: Selection,
    stage: S,
    value: SelectionValues[S] | undefined,
    source: StagedSelectionSource = 'manual'
): Selection {
    return value === undefined
        ? clearStagedSelectionAtOrAfter<SelectionValues, S>(selection, STAGES, stage)
        : setStagedSelectionValue<SelectionValues, S>(selection, STAGES, stage, value, source)
}

export function pushStage<S extends Stage>(
    selection: Selection,
    stage: S,
    value: SelectionValues[S]
): Selection {
    return pushStagedSelectionValue<SelectionValues, S>(selection, STAGES, stage, value)
}

export function reviseStage<S extends Stage>(
    selection: Selection,
    stage: S,
    value: SelectionValues[S] | undefined
): Selection {
    const later = STAGES.slice(STAGES.indexOf(stage) + 1).filter((name) => name !== 'held')
    return {
        ...Object.fromEntries(later.map((name) => [name, selection[name]])),
        ...chooseStage(selection, stage, value)
    }
}
