import type { GameAction } from '@tabletop/common'
import {
    ActionType,
    type ChooseOrder,
    type EmployeeType,
    type Good,
    STOCK_GOODS,
    isChooseOrder,
    BANK_DRAIN,
    isCleanUp,
    isCollectDrinks,
    isEndTurn,
    isHire,
    isLayPark,
    isLayRoad,
    isMoveRestaurant,
    isOpenStructures,
    isSubmitStructure,
    isPaySalaries,
    isPlaceCampaign,
    isPlaceFreeMailbox,
    isPlaceGarden,
    isPlaceHouse,
    isPlaceRestaurant,
    isProduce,
    isRunCampaigns,
    isServeDinner,
    isStoreGoods,
    isTrain,
    houseLabel,
    type MilestoneId,
    type MilestoneGain,
    type ReserveOutcome
} from '@tabletop/food-chain-magnate'
import { capitalised, tell, untrainedHiresText, type Told } from './describe.js'
import { reserveNews } from './reserve.js'
import { money, staffShelf, type CardCount } from './staff.js'

export enum HistoryPhase {
    Opening = 'opening',
    Restructuring = 'restructuring',
    Order = 'order',
    Working = 'working',
    Dinnertime = 'dinnertime',
    Payday = 'payday',
    Marketing = 'marketing',
    CleanUp = 'cleanup'
}

export const HISTORY_PHASE_NAMES: Record<HistoryPhase, string> = {
    [HistoryPhase.Opening]: 'Opening',
    [HistoryPhase.Restructuring]: 'Restructuring',
    [HistoryPhase.Order]: 'Order of business',
    [HistoryPhase.Working]: 'Working 9–5',
    [HistoryPhase.Dinnertime]: 'Dinnertime',
    [HistoryPhase.Payday]: 'Payday',
    [HistoryPhase.Marketing]: 'Marketing campaigns',
    [HistoryPhase.CleanUp]: 'Clean-up'
}

const PHASE_OF: Record<string, HistoryPhase> = {
    [ActionType.PlaceFirstRestaurant]: HistoryPhase.Opening,
    [ActionType.PassFirstRestaurant]: HistoryPhase.Opening,
    [ActionType.ChooseReserve]: HistoryPhase.Opening,
    [ActionType.SubmitStructure]: HistoryPhase.Restructuring,
    [ActionType.OpenStructures]: HistoryPhase.Restructuring,
    [ActionType.ChooseOrder]: HistoryPhase.Order,
    [ActionType.ServeDinner]: HistoryPhase.Dinnertime,
    [ActionType.PaySalaries]: HistoryPhase.Payday,
    [ActionType.RunCampaigns]: HistoryPhase.Marketing,
    [ActionType.StoreGoods]: HistoryPhase.CleanUp,
    [ActionType.CleanUp]: HistoryPhase.CleanUp
}

export type HistoryBlock = { id: string; playerId?: string; actions: GameAction[] }
export type HistoryChapter = { id: string; phase: HistoryPhase; blocks: HistoryBlock[] }
export type HistoryRound = { id: string; round: number; chapters: HistoryChapter[] }

export function historyRounds(actions: readonly GameAction[]): HistoryRound[] {
    const rounds: HistoryRound[] = []
    let chapter: HistoryChapter | undefined
    let round: HistoryRound | undefined
    for (const action of actions) {
        const phase = PHASE_OF[action.type] ?? HistoryPhase.Working
        const startsRound =
            phase === HistoryPhase.Restructuring && chapter?.phase !== HistoryPhase.Restructuring
        if (!round || startsRound) {
            round = {
                id: action.id,
                round: phase === HistoryPhase.Opening ? 0 : (rounds.at(-1)?.round ?? 0) + 1,
                chapters: []
            }
            rounds.push(round)
            chapter = undefined
        }
        if (!chapter || chapter.phase !== phase) {
            chapter = { id: action.id, phase, blocks: [] }
            round.chapters.push(chapter)
        }
        const block = chapter.blocks.at(-1)
        const grouped = phase === HistoryPhase.Working
        if (grouped && block && block.playerId === action.playerId) {
            block.actions.push(action)
        } else {
            chapter.blocks.push({
                id: action.id,
                ...(grouped && action.playerId ? { playerId: action.playerId } : {}),
                actions: [action]
            })
        }
    }
    return rounds
}

export function historyLine(action: GameAction): Told | undefined {
    if (isEndTurn(action)) {
        const untrained = action.metadata?.untrained ?? []
        if (untrained.length === 0) return undefined
        return { playerId: action.playerId, text: untrainedHiresText(untrained) }
    }
    if (isCleanUp(action) || isOpenStructures(action)) return undefined
    if (isRunCampaigns(action) && (action.metadata?.runs.length ?? 0) > 0) return undefined
    const told = tell(action)
    if (told && isServeDinner(action)) {
        return { ...told, text: capitalised(told.text.replace(/^Dinnertime: /, '')) }
    }
    return told
}

export function inHistory(action: GameAction): boolean {
    return (
        historyLine(action) !== undefined ||
        milestonesReached(action).length > 0 ||
        isCleanUp(action) ||
        isRunCampaigns(action) ||
        isOpenStructures(action)
    )
}

export function shownActions(chapter: HistoryChapter, block: HistoryBlock): GameAction[] {
    const revealed = chapter.blocks.some((entry) => entry.actions.some(isOpenStructures))
    return block.actions.filter(
        (action) => inHistory(action) && !(revealed && isSubmitStructure(action))
    )
}

export type Production = {
    id: string
    actions: GameAction[]
    cards: CardCount[]
    goods: GoodsItem[]
    untrained: EmployeeType[]
}
export type Hires = { id: string; actions: GameAction[]; cards: CardCount[] }
export type TrainingStep = { from?: EmployeeType; to: EmployeeType }
export type Training = { id: string; actions: GameAction[]; steps: TrainingStep[] }
export type Together = { id: string; actions: GameAction[]; playerIds: string[]; text: string }
export type BlockEntry =
    | { action: GameAction }
    | { production: Production }
    | { hires: Hires }
    | { training: Training }
    | { together: Together }

function isProduction(action: GameAction): boolean {
    return isProduce(action) || isCollectDrinks(action)
}

export function blockEntries(chapter: HistoryChapter, block: HistoryBlock): BlockEntry[] {
    const shown = shownActions(chapter, block)
    if (chapter.phase !== HistoryPhase.Working) return shown.map((action) => ({ action }))
    const made = shown.filter(isProduction)
    const hired = shown.filter(isHire)
    const trained = shown.filter(isTrain)
    const entries: BlockEntry[] = []
    for (const action of shown) {
        if (isProduction(action)) {
            if (action === made[0]) entries.push({ production: production(made) })
        } else if (isHire(action)) {
            if (action === hired[0]) {
                const cards = staffShelf(hired.map((hire) => hire.employee))
                entries.push({ hires: { id: action.id, actions: hired, cards } })
            }
        } else if (isTrain(action)) {
            if (action === trained[0]) {
                const steps = trained.map((train) => ({
                    ...(train.metadata?.from ? { from: train.metadata.from } : {}),
                    to: train.steps[train.steps.length - 1].to
                }))
                entries.push({ training: { id: action.id, actions: trained, steps } })
            }
        } else entries.push({ action })
    }
    return entries
}

export function entryId(entry: BlockEntry): string {
    if ('action' in entry) return entry.action.id
    if ('production' in entry) return entry.production.id
    if ('hires' in entry) return entry.hires.id
    if ('together' in entry) return entry.together.id
    return entry.training.id
}

export function entryActions(entry: BlockEntry): GameAction[] {
    if ('action' in entry) return [entry.action]
    if ('production' in entry) return entry.production.actions
    if ('hires' in entry) return entry.hires.actions
    if ('together' in entry) return entry.together.actions
    return entry.training.actions
}

export type ChapterRow = { id: string; playerId?: string; entries: BlockEntry[] }

export function chapterRows(chapter: HistoryChapter): ChapterRow[] {
    const rows: ChapterRow[] = []
    for (const block of chapter.blocks) {
        const entries = blockEntries(chapter, block)
        if (entries.length === 0) continue
        if (block.playerId) {
            rows.push({ id: block.id, playerId: block.playerId, entries })
            continue
        }
        for (const entry of entries) {
            const said = sharedLine(entry)
            const last = rows.at(-1)?.entries.at(-1)
            const before = last && !rows.at(-1)!.playerId ? sharedLine(last) : undefined
            if (said && before && said.text === before.text && last) {
                const together: Together = {
                    id: entryId(last),
                    actions: [...entryActions(last), ...entryActions(entry)],
                    playerIds: [...before.playerIds, ...said.playerIds],
                    text: said.text
                }
                rows.at(-1)!.entries[rows.at(-1)!.entries.length - 1] = { together }
            } else rows.push({ id: entryId(entry), entries: [entry] })
        }
    }
    return rows
}

const SHARED = new Set<string>([
    ActionType.PlaceFirstRestaurant,
    ActionType.PassFirstRestaurant,
    ActionType.ChooseReserve
])

function sharedLine(entry: BlockEntry): { text: string; playerIds: string[] } | undefined {
    if ('together' in entry) return entry.together
    if (!('action' in entry) || !SHARED.has(entry.action.type)) return undefined
    const told = historyLine(entry.action)
    if (!told?.playerId) return undefined
    return { text: told.text, playerIds: [told.playerId] }
}

export type CampaignPlaced = { tile: number; goods: Good[]; turns?: number }

export function campaignPlaced(action: GameAction): CampaignPlaced | undefined {
    if (isPlaceCampaign(action)) {
        const goods = [action.good, ...(action.secondGood === undefined ? [] : [action.secondGood])]
        return {
            tile: action.tile,
            goods,
            ...(action.metadata?.eternal ? {} : { turns: action.duration })
        }
    }
    if (isPlaceFreeMailbox(action)) return { tile: action.tile, goods: [action.good] }
    return undefined
}

export type EarningRow = { playerId: string; total: number; parts: string[] }

export function dinnerRows(action: GameAction): EarningRow[] {
    if (!isServeDinner(action)) return []
    return (action.metadata?.earnings ?? []).map((earning) => {
        const parts = [
            `${money(earning.sales)} in sales`,
            ...(earning.coffee > 0 ? [`${money(earning.coffee)} for coffee`] : []),
            ...(earning.tips > 0 ? [`${money(earning.tips)} from waitresses`] : []),
            ...(earning.cfoBonus !== 0 ? [`${money(earning.cfoBonus)} from the CFO`] : [])
        ]
        return {
            playerId: earning.playerId,
            total: earning.sales + earning.coffee + earning.tips + earning.cfoBonus,
            parts: parts.length > 1 ? parts : []
        }
    })
}

export type CampaignRow = {
    playerId: string
    tile: number
    goods: Good[]
    houses: string[]
    income: number
    ended: boolean
}

export function campaignRows(action: GameAction): CampaignRow[] {
    if (!isRunCampaigns(action)) return []
    return (action.metadata?.runs ?? []).map((run) => {
        const places = new Map<string, number>()
        for (const placed of run.placed) {
            const name = houseLabel(placed.house)
            places.set(name, (places.get(name) ?? 0) + placed.count)
        }
        const goods = [...new Set(run.placed.map((placed) => placed.good))]
        return {
            playerId: run.playerId,
            tile: run.tile,
            goods: goods.length > 0 ? goods : [run.good],
            houses: [...places].map(([name, count]) => (count > 1 ? `${name} ×${count}` : name)),
            income: run.income,
            ended: run.ended
        }
    })
}

export type PaydayRow = { text: string; fired: CardCount[]; inKind: GoodsItem[] }

export function paydayRow(action: GameAction): PaydayRow | undefined {
    if (!isPaySalaries(action)) return undefined
    const paid = action.metadata?.paid
    const due = action.metadata?.due ?? paid
    const text =
        paid === undefined
            ? 'paid the salaries'
            : paid === 0 && (due ?? 0) === 0
              ? ''
              : `paid ${money(paid)}${paid === due ? '' : ` of ${money(due ?? paid)}`} in salaries`
    return {
        text,
        fired: staffShelf(action.metadata?.fired ?? []),
        inKind: goodsItems(action.inKind ?? {})
    }
}

export function preservedRows(action: GameAction): { playerId: string; goods: GoodsItem[] }[] {
    if (!isCleanUp(action)) return []
    return (action.metadata?.preserved ?? []).map((entry) => ({
        playerId: entry.playerId,
        goods: goodsItems(entry.goods)
    }))
}

export function leavingMilestones(action: GameAction): {
    removed: MilestoneId[]
    closed: MilestoneId[]
} {
    if (!isCleanUp(action)) return { removed: [], closed: [] }
    const removed = action.metadata?.milestonesRemoved ?? []
    const closed = (action.metadata?.milestonesClosed ?? []).filter((id) => !removed.includes(id))
    return { removed, closed }
}

function rowPlayers(action: GameAction): string[] {
    return [
        ...revealedCharts(action).map((chart) => chart.playerId),
        ...dinnerRows(action).map((row) => row.playerId),
        ...thrownAway(action).map((row) => row.playerId),
        ...preservedRows(action).map((row) => row.playerId)
    ]
}

export function milestonesOf(action: GameAction, playerId: string): MilestoneGain[] {
    return milestonesReached(action).filter((reached) => reached.playerId === playerId)
}

export function milestonesBelow(action: GameAction): MilestoneGain[] {
    const rows = rowPlayers(action)
    return milestonesReached(action).filter((reached) => !rows.includes(reached.playerId))
}

export function entryMilestones(entry: BlockEntry): MilestoneGain[] {
    return entryActions(entry).flatMap(milestonesReached)
}

export type DinnerTable = { earners: EarningRow[]; emptyHanded: string[] }

export function dinnerTable(action: GameAction): DinnerTable {
    const rows = dinnerRows(action)
    const earned = (row: EarningRow) =>
        row.total !== 0 || milestonesOf(action, row.playerId).length > 0
    return {
        earners: rows.filter(earned),
        emptyHanded: rows.filter((row) => !earned(row)).map((row) => row.playerId)
    }
}

// Grouped hires, training and production sit where their first action happened, so the latest
// entry is the one holding the latest action, not the last in the row.
export function latestRow(actions: readonly GameAction[]): ChapterRow | undefined {
    const chapter = historyRounds(actions).at(-1)?.chapters.at(-1)
    if (!chapter || chapter.phase === HistoryPhase.Order) return undefined
    const row = chapterRows(chapter).at(-1)
    if (!row) return undefined
    const place = new Map(actions.map((action, index) => [action.id, index]))
    const reach = (entry: BlockEntry) =>
        Math.max(...entryActions(entry).map((action) => place.get(action.id) ?? -1))
    const latest = row.entries.reduce((best, entry) => (reach(entry) > reach(best) ? entry : best))
    return { ...row, entries: [latest] }
}

function production(actions: GameAction[]): Production {
    const totals = new Map<Good, number>()
    const by: EmployeeType[] = []
    const untrained: EmployeeType[] = []
    for (const action of actions) {
        if (!isProduce(action) && !isCollectDrinks(action)) continue
        const metadata = action.metadata
        for (const good of STOCK_GOODS) {
            const gained = metadata?.gained[good] ?? 0
            if (gained > 0) totals.set(good, (totals.get(good) ?? 0) + gained)
        }
        by.push(...(metadata?.by ?? []))
        untrained.push(...(metadata?.untrained ?? []))
    }
    return {
        id: actions[0].id,
        actions,
        cards: staffShelf(by),
        goods: goodsItems(Object.fromEntries(totals)),
        untrained
    }
}

export type GoodsItem = { good: Good; count: number }

export function goodsItems(goods: Partial<Record<Good, number>>): GoodsItem[] {
    return STOCK_GOODS.flatMap((good) => {
        const count = goods[good] ?? 0
        return count > 0 ? [{ good, count }] : []
    })
}

// Freezer actions recorded before thrownAway was kept show only what was kept.
export function frozenGoods(
    action: GameAction
): { kept: GoodsItem[]; thrown: GoodsItem[] } | undefined {
    if (!isStoreGoods(action)) return undefined
    return {
        kept: goodsItems(action.keep),
        thrown: goodsItems(action.metadata?.thrownAway ?? {})
    }
}

// Clean-ups recorded before the goods were kept give a count only, in consequences().
export function thrownAway(action: GameAction): { playerId: string; goods: GoodsItem[] }[] {
    if (!isCleanUp(action)) return []
    return (action.metadata?.thrownAway ?? []).flatMap((entry) =>
        entry.goods ? [{ playerId: entry.playerId, goods: goodsItems(entry.goods) }] : []
    )
}

export function productionNote(entry: Production): string | undefined {
    if (entry.untrained.length === 0) return undefined
    return capitalised(untrainedHiresText(entry.untrained))
}

export function orderTrack(chapter: HistoryChapter): ChooseOrder[] {
    return chapter.blocks
        .flatMap((block) => block.actions)
        .filter(isChooseOrder)
        .sort((a, b) => a.position - b.position)
}

export type LineCards = { cards: CardCount[]; trained: boolean }

// Actions recorded before the logic kept who did the work show no cards.
export function lineCards(action: GameAction): LineCards | undefined {
    if (isHire(action)) return { cards: [{ type: action.employee, count: 1 }], trained: false }
    if (isTrain(action)) {
        const to = action.steps[action.steps.length - 1].to
        const from = action.metadata?.from
        const cards = [...(from ? [{ type: from, count: 1 }] : []), { type: to, count: 1 }]
        return { cards, trained: from !== undefined }
    }
    const by = workedBy(action)
    return by && by.length > 0 ? { cards: staffShelf(by), trained: false } : undefined
}

function workedBy(action: GameAction): readonly EmployeeType[] | undefined {
    if (
        isProduce(action) ||
        isCollectDrinks(action) ||
        isPlaceCampaign(action) ||
        isPlaceHouse(action) ||
        isPlaceGarden(action) ||
        isPlaceRestaurant(action) ||
        isMoveRestaurant(action) ||
        isLayRoad(action) ||
        isLayPark(action)
    ) {
        return action.metadata?.by
    }
    return undefined
}

export type RevealedChart = { playerId: string; working: EmployeeType[] }

export function revealedCharts(action: GameAction): RevealedChart[] {
    if (!isOpenStructures(action)) return []
    return (action.metadata?.structures ?? []).map(({ playerId, working }) => ({
        playerId,
        working
    }))
}

export type ChartGroup = { playerIds: string[]; working: CardCount[] }

// A chain that reached milestones with its chart keeps its own, so they sit inside it.
export function chartGroups(action: GameAction): ChartGroup[] {
    const reached = new Set(milestonesReached(action).map((gain) => gain.playerId))
    const groups: (ChartGroup & { key?: string })[] = []
    for (const chart of revealedCharts(action)) {
        const working = staffShelf(chart.working)
        const key = reached.has(chart.playerId)
            ? undefined
            : working.map((card) => `${card.type}×${card.count}`).join(',')
        const same = key === undefined ? undefined : groups.find((group) => group.key === key)
        if (same) same.playerIds.push(chart.playerId)
        else
            groups.push({
                playerIds: [chart.playerId],
                working,
                ...(key === undefined ? {} : { key })
            })
    }
    return groups.map(({ playerIds, working }) => ({ playerIds, working }))
}

// The bank running dry, which any payment out of it can bring about.
function bankLines(
    report: { bankBroke: number; reserveOpened?: ReserveOutcome } | undefined
): string[] {
    if (!report?.reserveOpened) return []
    return [`The bank broke: the reserve added ${reserveNews(report.reserveOpened)}`]
}

// Every chain in business has a line of earnings, the ones that then went bankrupt too.
function dinnerEnding(report: { earnings: unknown[]; bankrupt: string[] }): string {
    const left = report.earnings.length - report.bankrupt.length
    if (report.bankrupt.length === 0 || left > 1) return 'The bank broke for good: the game ended'
    return left === 1
        ? 'Only one chain was left in business: the game ended'
        : 'Every chain was bankrupt: the game ended'
}

export function consequences(action: GameAction, nameOf: (playerId: string) => string): string[] {
    if (isOpenStructures(action)) {
        const metadata = action.metadata
        const drained = (metadata?.drained ?? []).map(
            (playerId) => `${nameOf(playerId)}’s discount took ${money(BANK_DRAIN)} out of the bank`
        )
        return [...drained, ...bankLines(metadata)]
    }
    if (isServeDinner(action)) {
        const report = action.metadata
        if (!report) return []
        const lines: string[] = []
        lines.push(...bankLines(report))
        for (const playerId of report.bankrupt) lines.push(`${nameOf(playerId)} went bankrupt`)
        if (report.gameOver) lines.push(dinnerEnding(report))
        return lines
    }
    if (isRunCampaigns(action)) {
        const report = action.metadata
        if (!report) return []
        const lines: string[] = []
        if (report.rounds > 1) {
            lines.unshift(`Mass marketing: every campaign ran ${report.rounds} times`)
        }
        for (const entry of report.cfoBonuses) {
            lines.push(`${nameOf(entry.playerId)}’s CFO added ${money(entry.bonus)}`)
        }
        return [...lines, ...bankLines(report)]
    }
    if (isCleanUp(action)) {
        const lines = (action.metadata?.thrownAway ?? [])
            .filter((entry) => entry.goods === undefined)
            .map(
                (entry) =>
                    `${nameOf(entry.playerId)} threw away ${entry.thrownAway} ${entry.thrownAway === 1 ? 'good' : 'goods'}`
            )
        return lines
    }
    return []
}

export function milestonesReached(action: GameAction): MilestoneGain[] {
    if (isOpenStructures(action)) {
        return (action.metadata?.structures ?? []).flatMap((structure) =>
            structure.milestones.map((milestone) => ({ playerId: structure.playerId, milestone }))
        )
    }
    if (isServeDinner(action) || isCleanUp(action)) return action.metadata?.milestones ?? []
    if (
        isHire(action) ||
        isTrain(action) ||
        isPlaceCampaign(action) ||
        isProduce(action) ||
        isCollectDrinks(action) ||
        isPlaceHouse(action) ||
        isPlaceGarden(action) ||
        isPlaceRestaurant(action) ||
        isLayRoad(action) ||
        isLayPark(action) ||
        isEndTurn(action) ||
        isPaySalaries(action)
    ) {
        const playerId = action.playerId
        return (action.metadata?.milestones ?? []).map((milestone) => ({ playerId, milestone }))
    }
    return []
}
