import { isCallGameAction, type GameAction } from '@tabletop/common'
import {
    isAcceptOffer,
    isBuild,
    isBuildCity,
    isBuildInn,
    isBuildProducer,
    isCheckVictory,
    isCleanLand,
    isClearGraves,
    isExplore,
    isFinishCities,
    isHarvest,
    isManBuilding,
    isPlaceFirstCity,
    isPlaceGraves,
    isPlacePollution,
    isRazeCathedral,
    isRearrange,
    isRecallMan,
    isRevealCities,
    isSetOrderOfPlay,
    isSpoilGoods,
    isStartRound,
    isStoreGoods,
    isSufferFamine,
    isTradeWithBank,
    totalGoods,
    type BankDeal,
    type BuiltBuilding,
    type CityReveal,
    type FamineToll,
    type Good,
    type GoodCounts,
    type OrderReport,
    type PlayerHarvest,
    type TradeOffer,
    type Verdict
} from '@tabletop/antiquity'

type Span = { id: string; firstIndex: number; lastIndex: number }

export type Work =
    | { kind: 'building'; built: BuiltBuilding }
    | { kind: 'man' | 'recalled'; buildingId: string }
    | { kind: 'cleared'; graves: number }
    | { kind: 'razed' }
    | { kind: 'rearranged' }
    | { kind: 'deal'; deal: BankDeal }

export type FieldStep =
    | { kind: 'producer'; good: Good; stock: number }
    | { kind: 'inn'; payment: Good[] }
    | { kind: 'city'; cities: number; payment: Good[] }
    | { kind: 'cleaned'; hexes: number }

export type FieldTurn = { playerId: string; steps: FieldStep[] }
export type Find = { playerId: string; good: Good; famine: number }
export type Loss = { playerId: string; goods: GoodCounts }
export type Fouling = { playerId: string; hexes: number; graves: number; eliminated: boolean }

export type HistoryEntry = Span &
    (
        | { kind: 'founding'; playerIds: string[] }
        | { kind: 'round'; round: number; famine: number }
        | { kind: 'work'; playerId: string; steps: Work[]; finished: boolean }
        | { kind: 'cities'; reveals: CityReveal[]; famineBefore: number; famineAfter: number }
        | { kind: 'trade'; offer: TradeOffer }
        | { kind: 'order'; report: OrderReport }
        | { kind: 'field'; turns: FieldTurn[] }
        | { kind: 'lost'; losses: Loss[] }
        | { kind: 'harvest'; harvests: PlayerHarvest[] }
        | { kind: 'explored'; finds: Find[] }
        | { kind: 'famine'; level: number; tolls: FamineToll[] }
        | { kind: 'pollution'; foulings: Fouling[] }
        | { kind: 'verdict'; verdict: Verdict }
        | { kind: 'call'; action: GameAction }
    )

export type EntryOf<Kind extends HistoryEntry['kind']> = Extract<HistoryEntry, { kind: Kind }>

export function isEntry<Kind extends HistoryEntry['kind']>(
    entry: HistoryEntry | undefined,
    kind: Kind
): entry is EntryOf<Kind> {
    return entry?.kind === kind
}

function workIn(action: GameAction): Work | undefined {
    if (isBuild(action)) {
        const { building: type, house, size, saint, payment } = action.order
        return { kind: 'building', built: { type, house, size, saint, payment } }
    }
    if (isManBuilding(action)) return { kind: 'man', buildingId: action.buildingId }
    if (isRecallMan(action)) return { kind: 'recalled', buildingId: action.buildingId }
    if (isClearGraves(action)) return { kind: 'cleared', graves: action.squares.length }
    if (isRazeCathedral(action)) return { kind: 'razed' }
    if (isRearrange(action)) return { kind: 'rearranged' }
    if (isTradeWithBank(action)) {
        return { kind: 'deal', deal: { give: action.give, take: action.take } }
    }
    return undefined
}

function fieldStepIn(action: GameAction): FieldStep | undefined {
    if (isBuildProducer(action)) {
        const stock = action.metadata?.stock.length ?? 0
        return { kind: 'producer', good: action.good, stock }
    }
    if (isBuildInn(action)) return { kind: 'inn', payment: action.payment }
    if (isBuildCity(action)) {
        const { payment, metadata } = action
        return { kind: 'city', cities: metadata?.cities ?? 0, payment }
    }
    if (isCleanLand(action)) {
        return { kind: 'cleaned', hexes: action.metadata?.hexes.length ?? 0 }
    }
    return undefined
}

function undoes(work: Work, earlier: Work): boolean {
    return (
        (work.kind === 'man' || work.kind === 'recalled') &&
        (earlier.kind === 'man' || earlier.kind === 'recalled') &&
        work.kind !== earlier.kind &&
        work.buildingId === earlier.buildingId
    )
}

export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    let entries: HistoryEntry[] = []

    actions.forEach((action, index) => {
        const span = { id: action.id, firstIndex: index, lastIndex: index }
        const last = entries.at(-1)

        const work = workIn(action)
        if (work && action.playerId !== undefined) {
            const { playerId } = action
            const own = entries.findLast(
                (entry): entry is EntryOf<'work'> =>
                    isEntry(entry, 'work') && entry.playerId === playerId && !entry.finished
            )
            if (own) {
                const undone = own.steps.findLastIndex((step) => undoes(work, step))
                if (undone < 0) own.steps.push(work)
                else own.steps.splice(undone, 1)
                own.lastIndex = index
                if (own.steps.length === 0) entries = entries.filter((entry) => entry !== own)
            } else {
                entries.push({ ...span, kind: 'work', playerId, steps: [work], finished: false })
            }
            return
        }
        const step = fieldStepIn(action)
        if (step && action.playerId !== undefined) {
            const { playerId } = action
            if (isEntry(last, 'field')) {
                const turn = last.turns.at(-1)
                if (turn?.playerId === playerId) turn.steps.push(step)
                else last.turns.push({ playerId, steps: [step] })
                last.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'field', turns: [{ playerId, steps: [step] }] })
            }
            return
        }

        if (isPlaceFirstCity(action)) {
            if (isEntry(last, 'founding')) {
                last.playerIds.push(action.playerId)
                last.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'founding', playerIds: [action.playerId] })
            }
        } else if (isStartRound(action)) {
            if (action.metadata) entries.push({ ...span, kind: 'round', ...action.metadata })
        } else if (isFinishCities(action)) {
            for (const entry of entries) {
                if (isEntry(entry, 'work') && entry.playerId === action.playerId) {
                    entry.finished = true
                }
            }
        } else if (isAcceptOffer(action)) {
            if (action.metadata) {
                entries.push({ ...span, kind: 'trade', offer: action.metadata.offer })
            }
        } else if (isRevealCities(action)) {
            entries = entries.filter(({ kind }) => kind !== 'work')
            if (action.metadata) {
                const { players: reveals, famineBefore, famineAfter } = action.metadata
                entries.push({ ...span, kind: 'cities', reveals, famineBefore, famineAfter })
            }
        } else if (isSetOrderOfPlay(action)) {
            const { metadata: report } = action
            if (report?.after.some((playerId, place) => playerId !== report.before[place])) {
                entries.push({ ...span, kind: 'order', report })
            }
        } else if (isSpoilGoods(action) || isStoreGoods(action)) {
            const stored = isSpoilGoods(action)
                ? (action.metadata?.players ?? [])
                : action.metadata
                  ? [action.metadata]
                  : []
            const losses = stored
                .filter(({ lost }) => totalGoods(lost) > 0)
                .map(({ playerId, lost }) => ({ playerId, goods: lost }))
            if (losses.length === 0) return
            if (isEntry(last, 'lost')) {
                last.losses.push(...losses)
                last.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'lost', losses })
            }
        } else if (isHarvest(action)) {
            const harvests = (action.metadata?.players ?? []).filter(
                ({ goods }) => totalGoods(goods) > 0
            )
            if (harvests.length > 0) entries.push({ ...span, kind: 'harvest', harvests })
        } else if (isExplore(action)) {
            if (!action.metadata) return
            const find = { playerId: action.playerId, ...action.metadata }
            if (isEntry(last, 'explored')) {
                last.finds.push(find)
                last.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'explored', finds: [find] })
            }
        } else if (isSufferFamine(action)) {
            const { level, players } = action.metadata ?? { level: 0, players: [] }
            if (level > 0) entries.push({ ...span, kind: 'famine', level, tolls: players })
        } else if (isPlaceGraves(action)) {
            const told = isEntry(last, 'famine') || isEntry(last, 'pollution') ? last : undefined
            if (told) told.lastIndex = index
        } else if (isPlacePollution(action)) {
            const fouling: Fouling = {
                playerId: action.playerId,
                hexes: action.hexes.length,
                graves: action.metadata?.graves ?? 0,
                eliminated: action.metadata?.eliminated ?? false
            }
            if (isEntry(last, 'pollution')) {
                last.foulings.push(fouling)
                last.lastIndex = index
            } else {
                entries.push({ ...span, kind: 'pollution', foulings: [fouling] })
            }
        } else if (isCheckVictory(action)) {
            const { metadata } = action
            if (metadata && (metadata.allLost || metadata.winnerIds.length > 0)) {
                entries.push({ ...span, kind: 'verdict', verdict: metadata })
            }
        } else if (isCallGameAction(action)) {
            entries.push({ ...span, kind: 'call', action })
        }
    })
    return entries
}

export function tally<T>(things: readonly T[]): { thing: T; count: number }[] {
    const counts = new Map<T, number>()
    for (const thing of things) counts.set(thing, (counts.get(thing) ?? 0) + 1)
    return [...counts].map(([thing, count]) => ({ thing, count }))
}
