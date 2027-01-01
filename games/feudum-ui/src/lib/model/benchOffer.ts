import { assertExists } from '@tabletop/common'
import {
    AlchemistPullGoods,
    AlchemistPushInventions,
    type CardPlayInput,
    type CompletionCount,
    FarmerPushGoods,
    farmerTradeOffers,
    feastFunction,
    feastPreview,
    filledScrollSpaces,
    type Good,
    Goods,
    guildActionPreview,
    GuildById,
    type GuildFunctionName,
    type GuildFunctionParams,
    type GuildFunctionPreview,
    type GuildId,
    type HydratedFeudumGameState,
    type InventionChoice,
    inventionGoods,
    inventionOffers,
    KnightPushMarkers,
    type KnightRowId,
    KnightRowIds,
    marketHolds,
    MerchantPullGoods,
    MerchantPushGoods,
    NoblePullMarkers,
    NoblePushSeals,
    nobleTradeOffer,
    type PaymentSplit,
    plural,
    type PotSplit,
    reasonFeastRefused,
    reasonGuildActionRefused,
    rowsToScrollsOffer,
    type ScrollSpaceId,
    spaced,
    type SpaceId,
    sum,
    titled,
    type VesselType
} from '@tabletop/feudum'
import type { ChipNote } from './boardOffer.js'
import type { PanelChoice } from './cardFlows.js'
import { primaryLabel } from './confirmingSend.js'
import type { TurnPrimary } from './turnDraft.svelte.js'

export type BenchPick =
    | { readonly kind: 'good'; readonly good: Good }
    | { readonly kind: 'invention'; readonly invention: InventionChoice }
    | { readonly kind: 'vessel'; readonly vessel: VesselType }
    | { readonly kind: 'row'; readonly row: KnightRowId }
    | { readonly kind: 'scroll'; readonly spaceId: ScrollSpaceId }
    /** R-4.6-H2 */
    | { readonly kind: 'bead' }

export interface BenchStages {
    readonly farm?: SpaceId
    readonly takeFood?: number
    readonly picks: readonly BenchPick[]
    readonly count?: CompletionCount
}

export interface BenchPresser {
    picks(picks: readonly BenchPick[]): void
    count(count: CompletionCount): void
}

export interface BenchSeat {
    readonly state: HydratedFeudumGameState
    readonly playerId: string
    readonly nameOf: (playerId: string) => string
    readonly input: CardPlayInput
}

/** R-4.6, R-3.16.3 */
export type BenchPreview = GuildFunctionPreview & {
    readonly refused?: string
    readonly feastPoints?: number
}

export interface BenchSource {
    readonly guildId: GuildId
    readonly fn: GuildFunctionName
    readonly feast?: { readonly spaceId: SpaceId; readonly opponentId: string }
    previewOf(params: GuildFunctionParams): BenchPreview | undefined
    reasonOf(params: GuildFunctionParams): string | undefined
}

export interface BenchChoice extends PanelChoice {
    readonly press?: () => void
}

export type BenchItemRole = 'lit' | 'picked' | 'dimmed'

export interface BenchItem extends BenchChoice {
    readonly id: string
    readonly area: number
    readonly role: BenchItemRole
    readonly count?: number
    /** R-4.6.2 */
    readonly price?: number
}

export interface BenchGhost {
    readonly item: string
    readonly at: string
    readonly count?: number
}

export interface BenchStagedPick {
    readonly item: string
    readonly label: string
    readonly count: number
}

export interface BenchResult {
    readonly line: string
    readonly moved?: string
    readonly split?: string
    readonly reeve?: string
}

/** R-4.6.1 */
export interface LineValue {
    readonly lines: number
    readonly points: number
}

export interface BenchOffer {
    readonly title: string
    readonly guild: GuildId
    readonly fn: GuildFunctionName
    /** R-3.16.3 */
    readonly feast?: true
    readonly areas: readonly GuildId[]
    readonly line?: string
    readonly items: readonly BenchItem[]
    readonly ghosts: readonly BenchGhost[]
    readonly result?: BenchResult
    readonly count?: readonly BenchChoice[]
    readonly primary: TurnPrimary
    readonly fixed: boolean
    /** R-4.6.4 */
    readonly pickOne: boolean
    readonly completes: boolean
    readonly params: GuildFunctionParams
    readonly preview?: BenchPreview
    readonly refused?: string
    /** R-4.6-H5 */
    readonly most?: number
    readonly staged: readonly BenchStagedPick[]
    /** R-4.6.1 */
    readonly lines?: { readonly rows: LineValue; readonly columns: LineValue }
}

const VesselSpace = 'vessel-space'
const RosaryPlace = 'rosary'

export function knightRowPlace(rowId: KnightRowId): string {
    return `knight-row:${rowId}`
}

export function paramsOf(stages: BenchStages): GuildFunctionParams {
    const { farm, takeFood, picks, count } = stages
    const goods = picks.flatMap((pick) => (pick.kind === 'good' ? [pick.good] : []))
    const inventions = picks.flatMap((pick) => (pick.kind === 'invention' ? [pick.invention] : []))
    const rows = picks.flatMap((pick) => (pick.kind === 'row' ? [pick.row] : []))
    const scrolls = picks.flatMap((pick) => (pick.kind === 'scroll' ? [pick.spaceId] : []))
    const vessel = picks.flatMap((pick) => (pick.kind === 'vessel' ? [pick.vessel] : [])).at(-1)
    return {
        ...(farm ? { farmSpaceId: farm } : {}),
        ...(takeFood !== undefined ? { takeFood } : {}),
        ...(goods.length > 0 ? { goods } : {}),
        ...(count ? { count } : {}),
        ...(vessel ? { vesselType: vessel } : {}),
        ...(inventions.length > 0 ? { inventions } : {}),
        ...(rows.length > 0 ? { knightRows: rows } : {}),
        ...(scrolls.length > 0 ? { scrollSpaces: scrolls } : {})
    }
}

/** R-3.16, R-4.6 */
export function guildBenchSource(
    { state, playerId, input }: BenchSeat,
    guildId: GuildId,
    fn: GuildFunctionName
): BenchSource {
    const inputOf = (params: GuildFunctionParams) => ({ ...input, guildId, fn, params })
    return {
        guildId,
        fn,
        previewOf: (params) => guildActionPreview(state, playerId, inputOf(params)),
        reasonOf: (params) => reasonGuildActionRefused(state, playerId, inputOf(params))
    }
}

/** R-3.16.3 */
export function feastBenchSource(
    { state, playerId, input }: BenchSeat,
    {
        spaceId,
        opponentId,
        guildId
    }: { readonly spaceId: SpaceId; readonly opponentId: string; readonly guildId: GuildId }
): BenchSource | undefined {
    const fn = feastFunction(state, opponentId, guildId)
    if (!fn) {
        return undefined
    }
    const inputOf = (params: GuildFunctionParams) => ({
        ...input,
        spaceId,
        opponentId,
        guildId,
        params
    })
    return {
        guildId,
        fn,
        feast: { spaceId, opponentId },
        previewOf: (params) => feastPreview(state, playerId, inputOf(params)),
        reasonOf: (params) => reasonFeastRefused(state, playerId, inputOf(params))
    }
}

interface Candidate {
    readonly pick: BenchPick
    readonly label: string
    readonly area: number
    readonly note?: ChipNote
    readonly count?: number
    readonly price?: number
}

interface BenchRow {
    readonly line?: (seat: BenchSeat) => string
    readonly most?: number
    readonly candidates?: (
        seat: BenchSeat,
        stages: BenchStages,
        source: BenchSource
    ) => readonly Candidate[]
    readonly name: (stages: BenchStages) => string
    readonly ghosts?: (stages: BenchStages, preview: BenchPreview) => readonly BenchGhost[]
    readonly fixed?: boolean
    readonly pickOne?: boolean
    readonly dimsOnRefusal?: boolean
    readonly counts?: 'sets' | 'shows'
    readonly ready?: (stages: BenchStages) => boolean
}

function picksOf<TKind extends BenchPick['kind']>(
    stages: BenchStages,
    kind: TKind
): readonly Extract<BenchPick, { kind: TKind }>[] {
    return stages.picks.filter(
        (pick): pick is Extract<BenchPick, { kind: TKind }> => pick.kind === kind
    )
}

function goodsOf(stages: BenchStages): readonly Good[] {
    return picksOf(stages, 'good').map(({ good }) => good)
}

function goodCandidates(
    held: Readonly<Record<Good, number>>,
    stages: BenchStages,
    area: number,
    priceOf?: (good: Good) => number | undefined
): readonly Candidate[] {
    const picked = goodsOf(stages)
    return Goods.filter((good) => held[good] > 0).map((good) => {
        const price = priceOf?.(good)
        return {
            pick: { kind: 'good', good },
            label: titled(good),
            area,
            count: held[good] - picked.filter((other) => other === good).length,
            ...(price === undefined ? {} : { note: { kind: 'cost', label: `${price}s` }, price })
        }
    })
}

function barnGoods({ state }: BenchSeat, stages: BenchStages, area: number) {
    return goodCandidates(state.guilds.farmer.barn, stages, area)
}

function marketGoods({ state }: BenchSeat, stages: BenchStages, area: number) {
    return goodCandidates(marketHolds(state), stages, area)
}

/** R-4.6.1 */
function ghostsAtSpaces(stages: BenchStages, spaces: readonly string[]): readonly BenchGhost[] {
    const goods = goodsOf(stages)
    return spaces.flatMap((at, index) => {
        const good = goods.at(index)
        return good ? [{ item: `good:${good}`, at }] : []
    })
}

function moveName(stages: BenchStages): string {
    return `Move ${plural(goodsOf(stages).length, 'good')}`
}

const upTo = (verb: string, most: number) => ({ line: () => `${verb} up to ${most}`, most })

/** R-4.6.1 */
function barnToMarket(most: number, counts: 'sets' | 'shows'): BenchRow {
    return {
        ...upTo('Move', most),
        candidates: (seat, stages) => barnGoods(seat, stages, 0),
        name: moveName,
        counts,
        ghosts: (stages, { details }) =>
            details && 'spaces' in details ? ghostsAtSpaces(stages, details.spaces) : []
    }
}

/** R-4.6.4, R-4.6.5 */
function marketToCarts(most: number): BenchRow {
    return {
        ...upTo('Move', most),
        candidates: (seat, stages) => marketGoods(seat, stages, 0),
        name: moveName,
        ghosts: (stages, { details }) =>
            details && 'moves' in details
                ? ghostsAtSpaces(
                      stages,
                      details.moves.map(({ to }) => to)
                  )
                : []
    }
}

function recipeOf(good: Readonly<Record<Good, number>>): string {
    return Goods.filter((kind) => good[kind] > 0)
        .map((kind) => `${good[kind]} ${kind}`)
        .join(', ')
}

/** R-4.6.5 */
function inventionCandidates(
    { state }: BenchSeat,
    stages: BenchStages,
    area: number
): readonly Candidate[] {
    const picked = picksOf(stages, 'invention').map(({ invention }) => invention)
    const before = inventionGoods(picked)
    return inventionOffers(state).map(({ invention }) => {
        const after = inventionGoods([...picked, invention])
        const added = Goods.reduce<Record<Good, number>>(
            (costs, good) => ({ ...costs, [good]: after[good] - before[good] }),
            { ...after }
        )
        return {
            pick: { kind: 'invention', invention },
            label: titled(spaced(invention)),
            area,
            note: { kind: 'cost', label: recipeOf(added) }
        }
    })
}

/** R-4.6.5, R-4.6.6 */
function inventionGhosts(stages: BenchStages, { details }: BenchPreview): readonly BenchGhost[] {
    const barrels = details && 'barrels' in details ? details.barrels : []
    let barrel = 0
    return picksOf(stages, 'invention').flatMap(({ invention }): BenchGhost[] => {
        if (invention !== 'krud-barrel') {
            return [{ item: `invention:${invention}`, at: VesselSpace }]
        }
        const fills = barrels.at(barrel) ?? []
        barrel += 1
        return fills.map(({ rowId, added }) => ({
            item: 'invention:krud-barrel',
            at: knightRowPlace(rowId),
            count: added
        }))
    })
}

function rowLabel(seat: BenchSeat, row: KnightRowId): string {
    const owner = seat.state.guilds.knight.rows[row]?.owner
    return owner && 'playerId' in owner
        ? `${seat.nameOf(owner.playerId)}'s row`
        : `Row ${KnightRowIds.indexOf(row) + 1}`
}

/** R-4.6.4, R-4.6.5 */
function rowsToScrolls(most: number, counts: 'sets' | 'shows', fixed: boolean): BenchRow {
    return {
        ...upTo('Move', most),
        candidates: (seat) => {
            const { knightRows, scrollSpaces } = rowsToScrollsOffer(seat.state, most)
            const { rows } = seat.state.guilds.knight
            return [
                ...knightRows.map((row): Candidate => ({
                    pick: { kind: 'row', row },
                    label: rowLabel(seat, row),
                    area: 0,
                    ...(rows[row] ? { count: rows[row].markers } : {})
                })),
                ...scrollSpaces.map((spaceId): Candidate => ({
                    pick: { kind: 'scroll', spaceId },
                    label: `Scroll ${scrollName(spaceId)}`,
                    area: 1
                }))
            ]
        },
        name: (stages) => `Move ${plural(picksOf(stages, 'row').length, 'marker')}`,
        counts,
        fixed,
        ghosts: (stages) => {
            const scrolls = picksOf(stages, 'scroll')
            return picksOf(stages, 'row').flatMap(({ row }, index) => {
                const scroll = scrolls.at(index)
                return scroll ? [{ item: `row:${row}`, at: scroll.spaceId }] : []
            })
        }
    }
}

function scrollName(spaceId: ScrollSpaceId): string {
    return spaceId.split('.').at(-1) ?? spaceId
}

/** R-5-H1 A seal is unseen, so nothing names it. */
function sealCandidates({ state }: BenchSeat, price?: number): readonly Candidate[] {
    return nobleTradeOffer(state).scrollSpaces.map((spaceId) => ({
        pick: { kind: 'scroll', spaceId },
        label: `Seal ${scrollName(spaceId)}`,
        area: 0,
        ...(price === undefined ? {} : { note: { kind: 'cost', label: `${price}s` }, price })
    }))
}

function sealGhosts(at: string) {
    return (stages: BenchStages): readonly BenchGhost[] =>
        picksOf(stages, 'scroll').map(({ spaceId }) => ({ item: `scroll:${spaceId}`, at }))
}

const drawABead: BenchRow = { name: () => 'Draw a bead' }

/** R-4.6.3, R-4.6.2 Every trade is made on the guild's own board or the map, never on the bench. */
const OnTheBoard: BenchRow = { fixed: true, name: () => 'Trade' }

const BenchRows: Readonly<Record<GuildId, Readonly<Record<GuildFunctionName, BenchRow>>>> = {
    farmer: {
        trade: OnTheBoard,
        pull: drawABead,
        push: barnToMarket(FarmerPushGoods, 'sets')
    },
    merchant: {
        trade: OnTheBoard,
        pull: barnToMarket(MerchantPullGoods, 'shows'),
        push: marketToCarts(MerchantPushGoods)
    },
    alchemist: {
        trade: OnTheBoard,
        pull: marketToCarts(AlchemistPullGoods),
        push: {
            ...upTo('Invent', AlchemistPushInventions),
            candidates: (seat, stages) => inventionCandidates(seat, stages, 0),
            dimsOnRefusal: true,
            name: (stages) => `Invent ${picksOf(stages, 'invention').length}`,
            ghosts: inventionGhosts
        }
    },
    knight: {
        trade: OnTheBoard,
        pull: {
            fixed: true,
            pickOne: true,
            candidates: (seat, stages) => inventionCandidates(seat, { ...stages, picks: [] }, 0),
            dimsOnRefusal: true,
            name: () => 'Invent',
            ghosts: inventionGhosts
        },
        push: rowsToScrolls(KnightPushMarkers, 'sets', false)
    },
    noble: {
        trade: OnTheBoard,
        pull: rowsToScrolls(NoblePullMarkers, 'shows', true),
        push: {
            // R-4.6-H5
            line: ({ state }) =>
                `Flip ${plural(Math.min(NoblePushSeals, filledScrollSpaces(state).length), 'seal')}`,
            candidates: (seat) => sealCandidates(seat),
            name: (stages) => `Flip ${plural(picksOf(stages, 'scroll').length, 'seal')}`,
            ghosts: sealGhosts(RosaryPlace)
        }
    },
    monk: {
        trade: OnTheBoard,
        pull: {
            pickOne: true,
            line: () => 'Flip 1 seal',
            candidates: (seat) => sealCandidates(seat),
            name: () => 'Flip',
            ghosts: sealGhosts(RosaryPlace)
        },
        push: drawABead
    }
}

function samePick(one: BenchPick, other: BenchPick): boolean {
    return JSON.stringify(one) === JSON.stringify(other)
}

function candidateId(pick: BenchPick): string {
    switch (pick.kind) {
        case 'good':
            return `good:${pick.good}`
        case 'invention':
            return `invention:${pick.invention}`
        case 'vessel':
            return `vessel:${pick.vessel}`
        case 'row':
            return `row:${pick.row}`
        case 'scroll':
            return `scroll:${pick.spaceId}`
        case 'bead':
            return 'bead'
    }
}

function repeats({ kind }: BenchPick): boolean {
    return kind === 'good' || kind === 'invention'
}

/** R-4.6.1 */
function benchItem(
    row: BenchRow,
    source: BenchSource,
    stages: BenchStages,
    candidate: Candidate,
    presser: BenchPresser
): BenchItem | undefined {
    const { pick, label, area, note, count, price } = candidate
    const picked = stages.picks.some((other) => samePick(other, pick))
    const common = {
        id: candidateId(pick),
        label,
        area,
        picked,
        ...(note ? { note } : {}),
        ...(count !== undefined ? { count } : {}),
        ...(price !== undefined ? { price } : {})
    }
    const without = stages.picks.filter((other) => !samePick(other, pick))
    if (picked && (row.pickOne || pick.kind === 'scroll')) {
        return {
            ...common,
            role: 'picked',
            press: () => {
                presser.picks(without)
            }
        }
    }
    const next = row.pickOne ? [pick] : [...stages.picks, pick]
    const params = paramsOf({ ...stages, picks: next, count: undefined })
    const preview = source.previewOf(params)
    if (!preview || (row.dimsOnRefusal && preview.refused)) {
        const held = picked || (!row.pickOne && stages.picks.length > 0)
        return held
            ? { ...common, role: picked && !repeats(pick) ? 'picked' : 'dimmed', spent: true }
            : undefined
    }
    return {
        ...common,
        role: picked ? 'picked' : 'lit',
        press: () => {
            presser.picks(next)
        }
    }
}

/** R-4.6.2 */
export function paymentTotal({ members, charity, generalSupply }: PaymentSplit): number {
    return sum(members.map(({ amount }) => amount)) + charity.amount + generalSupply
}

function seatWord({ playerId, nameOf }: BenchSeat, id: string): string {
    return id === playerId ? 'you' : nameOf(id)
}

/** R-4.6-H3 */
function charityWord(id: string): string {
    return `the ${id.split('.').at(-1) ?? id}`
}

/** R-4.6.5 */
function splitLine(seat: BenchSeat, { pot, shares, stays }: PotSplit): string | undefined {
    const parts = [
        ...shares
            .filter(({ amount }) => amount > 0)
            .map(({ playerId, amount }) => `${amount}s to ${seatWord(seat, playerId)}`),
        ...(stays > 0 ? [`${stays}s stay in ${charityWord(pot)}`] : [])
    ]
    return parts.length > 0 ? parts.join(', ') : undefined
}

/** R-4.6.1, R-4.6.4, R-4.6.5 */
function scoringLine(fn: GuildFunctionName, preview: BenchPreview): string {
    const low = preview.beadDraw?.ifLow ?? preview.sealFlip?.ifLowest
    const lowest = Math.min(low?.points ?? preview.points, preview.points)
    const highest = Math.max(low?.points ?? preview.points, preview.points)
    const points = lowest === highest ? `${highest} vp` : `${lowest} to ${highest} vp`
    if (fn !== 'pull') {
        return points
    }
    const best = (low?.points ?? 0) > preview.points && low ? low : preview
    return best.drawnCount && best.drawnCount > 0
        ? `${points} · ${best.drawnCount} writs, keep ${best.keep}`
        : `${points} · no writ`
}

function movedLine(row: BenchRow, stages: BenchStages, preview: BenchPreview): string | undefined {
    const goods = goodsOf(stages).length
    const markers = picksOf(stages, 'row').length
    const moved = goods > 0 ? plural(goods, 'good') : markers > 0 ? plural(markers, 'marker') : ''
    if (!moved || !row.line) {
        return undefined
    }
    const { rows = 0, columns = 0, details } = preview
    const lines = [
        ...(rows > 0 ? [plural(rows, 'row')] : []),
        ...(columns > 0 ? [plural(columns, 'column')] : []),
        ...(details && 'completed' in details && details.completed.length > 0
            ? [details.completed.map((good) => `${good} cart`).join(', ')]
            : [])
    ]
    return lines.length > 0 ? `${moved} · ${lines.join(', ')}` : moved
}

/** R-4.6, R-4.7, R-3.16.3 */
function resultOf(
    seat: BenchSeat,
    source: BenchSource,
    row: BenchRow,
    stages: BenchStages,
    preview: BenchPreview | undefined
): BenchResult | undefined {
    if (!preview) {
        return undefined
    }
    const base = scoringLine(source.fn, preview)
    const feast = preview.feastPoints ? `+${preview.feastPoints} vp feast` : undefined
    const said = [base, feast].filter((part) => part !== undefined).join(' · ')
    const moved = movedLine(row, stages, preview)
    const split = preview.split && splitLine(seat, preview.split)
    return {
        line: primaryLabel(said, preview),
        ...(moved ? { moved } : {}),
        ...(split ? { split } : {}),
        ...(preview.reevePoints > 0 ? { reeve: `+${preview.reevePoints} vp reeve` } : {})
    }
}

function higherCount(rows: number, columns: number): CompletionCount {
    return columns > rows ? 'columns' : 'rows'
}

/** R-4.6.1 */
function countChoices(
    row: BenchRow,
    stages: BenchStages,
    preview: BenchPreview | undefined,
    presser: BenchPresser
): readonly BenchChoice[] | undefined {
    const { rows = 0, columns = 0 } = preview ?? {}
    if (!row.counts || rows <= 0 || columns <= 0) {
        return undefined
    }
    const chosen = stages.count ?? higherCount(rows, columns)
    const choice = (count: CompletionCount, label: string): BenchChoice => ({
        label,
        picked: chosen === count,
        ...(row.counts === 'sets'
            ? {
                  press: () => {
                      presser.count(count)
                  }
              }
            : {})
    })
    return [choice('rows', `Rows (${rows})`), choice('columns', `Columns (${columns})`)]
}

/** R-4.6.1 */
function lineValues(
    row: BenchRow,
    source: BenchSource,
    params: GuildFunctionParams,
    preview: BenchPreview | undefined
): BenchOffer['lines'] {
    if (row.counts !== 'sets' || preview?.rows === undefined || preview.columns === undefined) {
        return undefined
    }
    const valued = (count: CompletionCount, lines: number): LineValue => ({
        lines,
        points: source.previewOf({ ...params, count })?.points ?? 0
    })
    return { rows: valued('rows', preview.rows), columns: valued('columns', preview.columns) }
}

function areasOf(guildId: GuildId, fn: GuildFunctionName): readonly GuildId[] {
    const { pullsFrom, pushesTo } = GuildById[guildId]
    if (fn === 'pull' && pullsFrom) {
        return [pullsFrom, guildId]
    }
    return fn === 'push' && pushesTo ? [guildId, pushesTo] : [guildId]
}

function isTradeOf(source: BenchSource, guildId: GuildId): boolean {
    return source.guildId === guildId && source.fn === 'trade'
}

function stagedPicks(
    candidates: readonly Candidate[],
    stages: BenchStages
): readonly BenchStagedPick[] {
    const moving = new Map(
        candidates
            .filter(({ area }) => area === 0)
            .map((candidate) => [candidateId(candidate.pick), candidate])
    )
    const order = [...new Set(stages.picks.map(candidateId))].filter((item) => moving.has(item))
    return order.map((item) => {
        const candidate = moving.get(item)
        assertExists(candidate, `${item} is a first-area pick`)
        return {
            item,
            label: candidate.label,
            count: stages.picks.filter((pick) => candidateId(pick) === item).length
        }
    })
}

/** R-4.6.1 */
export function benchOffer(
    seat: BenchSeat,
    source: BenchSource,
    stages: BenchStages,
    presser: BenchPresser
): BenchOffer {
    const row = BenchRows[source.guildId][source.fn]
    const title = `${GuildById[source.guildId].name} ${source.fn}`
    const params = paramsOf(stages)
    const preview = source.previewOf(params)
    const refused = preview?.refused ?? (preview ? undefined : source.reasonOf(params))
    const ready = row.ready?.(stages) ?? true
    const completes = preview !== undefined && !refused && ready
    const candidates = row.candidates?.(seat, stages, source) ?? []
    const items = candidates.flatMap((candidate) => {
        const item = benchItem(row, source, stages, candidate, presser)
        return item ? [item] : []
    })
    const staged = row.pickOne ? [] : stagedPicks(candidates, stages)
    const line = row.line?.(seat)
    const result = resultOf(seat, source, row, stages, preview)
    const count = countChoices(row, stages, preview, presser)
    const lines = lineValues(row, source, params, preview)
    const name = row.name(stages)
    return {
        title,
        guild: source.guildId,
        fn: source.fn,
        ...(source.feast ? { feast: true } : {}),
        areas: areasOf(source.guildId, source.fn),
        ...(line ? { line } : {}),
        items,
        ghosts: preview ? (row.ghosts?.(stages, preview) ?? []) : [],
        ...(result ? { result } : {}),
        ...(count ? { count } : {}),
        primary: {
            label: primaryLabel(name, preview),
            enabled: completes
        },
        fixed: row.fixed === true,
        pickOne: row.pickOne === true,
        completes,
        params,
        ...(preview ? { preview } : {}),
        ...(refused ? { refused } : {}),
        ...(row.most === undefined ? {} : { most: row.most }),
        staged,
        ...(lines ? { lines } : {})
    }
}

export interface LoneChoices {
    readonly farm?: SpaceId
    readonly split?: number
    readonly picks?: readonly BenchPick[]
    readonly count?: CompletionCount
}

function only<TValue>(values: readonly TValue[]): TValue | undefined {
    return values.length === 1 ? values[0] : undefined
}

function loneFarmer(seat: BenchSeat, stages: BenchStages): Pick<LoneChoices, 'farm' | 'split'> {
    const offers = farmerTradeOffers(seat.state, seat.playerId)
    const farm = stages.farm ?? only(offers.map(({ spaceId }) => spaceId))
    const food = offers.find(({ spaceId }) => spaceId === farm)?.food
    return {
        ...(farm ? { farm } : {}),
        ...(food === 0 ? { split: 0 } : {})
    }
}

function lonePicks(
    seat: BenchSeat,
    source: BenchSource,
    row: BenchRow,
    stages: BenchStages
): readonly BenchPick[] | undefined {
    if (!row.pickOne || stages.picks.length > 0) {
        return undefined
    }
    const legal = (row.candidates?.(seat, stages, source) ?? []).filter(({ pick }) => {
        const preview = source.previewOf(paramsOf({ ...stages, picks: [pick] }))
        return preview && !(row.dimsOnRefusal && preview.refused)
    })
    const pick = only(legal.map((candidate) => candidate.pick))
    return pick ? [pick] : undefined
}

export function loneChoices(
    seat: BenchSeat,
    source: BenchSource,
    stages: BenchStages
): LoneChoices {
    const row = BenchRows[source.guildId][source.fn]
    const picks = lonePicks(seat, source, row, stages)
    const { rows = 0, columns = 0 } = source.previewOf(paramsOf(stages)) ?? {}
    return {
        ...(isTradeOf(source, 'farmer') ? loneFarmer(seat, stages) : {}),
        ...(picks ? { picks } : {}),
        ...(row.counts === 'sets' && rows > 0 && columns > 0
            ? { count: higherCount(rows, columns) }
            : {})
    }
}
