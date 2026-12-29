import { isCallGameAction, type GameAction } from '@tabletop/common'
import {
    isAdvanceExpectations,
    isAdvanceResearch,
    isCloseMarket,
    isFinishBuild,
    isGrowDemand,
    isOpenMarket,
    isPassFocus,
    isPlayCard,
    isPrintBrochures,
    isReturnBuild,
    isSellCars,
    isSetFocus,
    isSettleFocus,
    isStartYear,
    type Arrival,
    type Cell,
    type DemandReport,
    type Dimension,
    type ExpectationsReport,
    type QuadrantId,
    type ResearchTrack,
    type StationType,
    type VehicleCounts
} from '@tabletop/horseless-carriage'

type Span = { id: string; firstIndex: number; lastIndex: number }

export type Building = {
    playerId: string
    stations: StationType[]
    arrows: Dimension[]
    expanded: boolean
}
export type Finding = { ownerId: string; track: ResearchTrack; level: number; clock: boolean }
export type Study = { playerId: string; findings: Finding[] }
export type FocusStep = { playerId: string; slot?: number; charts?: number }
export type Charting = { playerId: string; before: number; after: number; clock: boolean }
export type Sale = {
    playerId: string
    dealerId: string
    niche: Cell
    sold: VehicleCounts
    price: number
    proceeds: number
}

export type HistoryEntry = Span &
    (
        | { kind: 'year'; year: number }
        | { kind: 'opening'; arrivals: Arrival[] }
        | { kind: 'returned'; playerId: string; missing?: StationType[] }
        | { kind: 'built'; year: number; buildings: Building[] }
        | { kind: 'charts'; players: Charting[] }
        | { kind: 'research'; studies: Study[] }
        | { kind: 'focus'; steps: FocusStep[]; order?: string[] }
        | { kind: 'sales'; sales: Sale[] }
        | { kind: 'close'; wealth: Record<string, number>; winnerId?: string }
        | { kind: 'expectations'; report: ExpectationsReport }
        | { kind: 'cards'; played: { playerId: string; quadrant: QuadrantId }[] }
        | { kind: 'demand'; report: DemandReport }
        | { kind: 'call'; action: GameAction }
    )

export type EntryOf<Kind extends HistoryEntry['kind']> = Extract<HistoryEntry, { kind: Kind }>

export function isEntry<Kind extends HistoryEntry['kind']>(
    entry: HistoryEntry | undefined,
    kind: Kind
): entry is EntryOf<Kind> {
    return entry?.kind === kind
}

/** The course of the game, with the moves of one step of a year told together. */
export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    let entries: HistoryEntry[] = []

    // The entry of this kind that is still being added to.
    function open<Kind extends HistoryEntry['kind']>(kind: Kind): EntryOf<Kind> | undefined {
        const last = entries.at(-1)
        return isEntry(last, kind) ? last : undefined
    }

    actions.forEach((action, index) => {
        const span = { id: action.id, firstIndex: index, lastIndex: index }

        if (isStartYear(action)) {
            if (action.metadata) {
                entries.push({ ...span, kind: 'year', year: action.metadata.year })
            }
        } else if (isOpenMarket(action)) {
            if (action.metadata) {
                const arrivals = action.metadata.neutral.map(({ arrival }) => arrival)
                entries.push({ ...span, kind: 'opening', arrivals })
            }
        } else if (isReturnBuild(action)) {
            const { builderId: playerId, missing } = action
            entries.push({ ...span, kind: 'returned', playerId, missing })
        } else if (isFinishBuild(action)) {
            if (!action.metadata) return
            const { year, order } = action.metadata
            const building = {
                playerId: action.builderId,
                stations: order.stations.map(({ type }) => type),
                arrows: order.indicators.map(({ dimension }) => dimension),
                expanded: order.expansion !== undefined
            }
            const same = open('built')
            if (same?.year === year) {
                same.buildings.push(building)
                same.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'built', year, buildings: [building] })
            }
        } else if (isPrintBrochures(action)) {
            const players = (action.metadata?.players ?? [])
                .filter(({ ganttBefore, gantt }) => gantt > ganttBefore)
                .map(({ playerId, ganttBefore: before, gantt: after, clock }) => ({
                    playerId,
                    before,
                    after,
                    clock
                }))
            if (players.length > 0) entries.push({ ...span, kind: 'charts', players })
        } else if (isAdvanceResearch(action)) {
            if (!action.metadata) return
            const { playerId, ownerId, track, metadata } = action
            const finding = { ownerId, track, ...metadata }
            const same = open('research')
            if (!same) {
                const studies = [{ playerId, findings: [finding] }]
                entries.push({ ...span, kind: 'research', studies })
                return
            }
            const study = same.studies.at(-1)
            if (study?.playerId === playerId) study.findings.push(finding)
            else same.studies.push({ playerId, findings: [finding] })
            same.lastIndex = index
        } else if (isSetFocus(action) || isPassFocus(action)) {
            const { playerId } = action
            const step = isSetFocus(action)
                ? { playerId, slot: action.slot, charts: action.metadata?.charts }
                : { playerId }
            const same = open('focus')
            if (same) {
                same.steps.push(step)
                same.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'focus', steps: [step] })
            }
        } else if (isSettleFocus(action)) {
            const same = open('focus')
            if (!same || !action.metadata) return
            same.order = action.metadata.after
            same.lastIndex = index
        } else if (isSellCars(action)) {
            if (!action.metadata) return
            const { playerId, dealerId, niche, metadata } = action
            const { sold, price, proceeds } = metadata
            const sale = { playerId, dealerId, niche, sold, price, proceeds }
            const same = open('sales')
            if (same) {
                same.sales.push(sale)
                same.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'sales', sales: [sale] })
            }
        } else if (isCloseMarket(action)) {
            if (!action.metadata?.isLastYear) return
            const { wealth, winnerId } = action.metadata
            entries.push({ ...span, kind: 'close', wealth, winnerId })
        } else if (isAdvanceExpectations(action)) {
            if (action.metadata) {
                entries.push({ ...span, kind: 'expectations', report: action.metadata })
            }
        } else if (isPlayCard(action)) {
            const { playerId, quadrant } = action
            const same = open('cards')
            if (same) {
                same.played.push({ playerId, quadrant })
                same.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'cards', played: [{ playerId, quadrant }] })
            }
        } else if (isGrowDemand(action)) {
            if (!action.metadata) return
            // Once the cards lie open, who played where is told with them.
            entries = entries.filter(({ kind }) => kind !== 'cards')
            entries.push({ ...span, kind: 'demand', report: action.metadata })
        } else if (isCallGameAction(action)) {
            entries.push({ ...span, kind: 'call', action })
        }
    })
    return entries
}
