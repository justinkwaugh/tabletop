import type { BoundingBox, Point } from '@tabletop/common'
import {
    AlchemistCartSpaces,
    AlchemistPullGoods,
    AlchemistPushInventions,
    FarmerPushGoods,
    Goods,
    GuildById,
    type HydratedFeudumGameState,
    KnightPullInventions,
    KnightPushMarkers,
    KrudBarrels,
    MarketSpaces,
    MerchantPullGoods,
    MerchantPushGoods,
    MonkPullSeals,
    NoblePullMarkers,
    NoblePushSeals,
    ScrollSpaces,
    takeFromCart,
    VesselInventions,
    type CompletionCount,
    type GuildFunctionName,
    type GuildId,
    type InventionChoice
} from '@tabletop/feudum'
import {
    GuildSizes,
    guildPrinted,
    guildSlot,
    InventionCell,
    scrollBox
} from '$lib/utils/boardGeometry.js'
import { countChipsRoom, functionStrip, type CountedGuild } from '$lib/utils/guildPrint.js'
import { PrintedInventionCell } from '$lib/utils/printedGuilds.js'
import type {
    BenchItem,
    BenchOffer,
    BenchPick,
    BenchPresser,
    BenchPreview,
    BenchStages,
    LineValue
} from './benchOffer.js'
import { benchViewOf, type GhostPiece, type PlacedItem } from './benchView.js'
import { beadsBox } from './boardTrade.js'
import { nothingLeft } from './nothingLeft.js'
import { changedCopy } from './stateCopy.js'

export type PairFunction = Exclude<GuildFunctionName, 'trade'>

/**
 * R-4.6.4, R-4.6.5 A Merchant's and an Alchemist's pull draw writs, which no Undo takes back, so
 * they wait for Done; every other ends at its last press.
 */
const EndsAtLastPress: Readonly<Record<GuildId, Readonly<Record<PairFunction, boolean>>>> = {
    farmer: { pull: true, push: true },
    merchant: { pull: false, push: true },
    alchemist: { pull: false, push: true },
    knight: { pull: true, push: true },
    noble: { pull: true, push: true },
    monk: { pull: true, push: true }
}

/** R-4.6-H2 */
const BeadsDrawn = 1

/** R-4.6.4, R-4.6.5 */
const MostMoved: Readonly<Record<GuildId, Readonly<Record<PairFunction, number>>>> = {
    farmer: { pull: BeadsDrawn, push: FarmerPushGoods },
    merchant: { pull: MerchantPullGoods, push: MerchantPushGoods },
    alchemist: { pull: AlchemistPullGoods, push: AlchemistPushInventions },
    knight: { pull: KnightPullInventions, push: KnightPushMarkers },
    noble: { pull: NoblePullMarkers, push: NoblePushSeals },
    monk: { pull: MonkPullSeals, push: BeadsDrawn }
}

/** R-4.6.4, R-4.6.5, R-3.16.3 */
export function onTheBoard(fn: GuildFunctionName): fn is PairFunction {
    return fn !== 'trade'
}

function endsAtLastPress(guild: GuildId, fn: PairFunction): boolean {
    return EndsAtLastPress[guild][fn]
}

/** R-4.6.1 */
export interface PairPiece {
    readonly id: string
    readonly box: BoundingBox
    readonly label: string
    readonly role: 'lit' | 'staged'
    /** R-4.1 */
    readonly count?: number
    readonly press?: () => void
}

/** R-4.6.1 */
export interface PairLanding {
    readonly key: string
    readonly piece: GhostPiece
    readonly point: Point
}

/** In its print's units. */
export function pieceSize({ kind }: GhostPiece): number {
    return GuildSizes[kind]
}

/** R-4.6.1 */
export function landedBox({ piece, point }: PairLanding): BoundingBox {
    const size = pieceSize(piece)
    return { x: point.x - size / 2, y: point.y - size / 2, width: size, height: size }
}

/** R-4.6.1 */
export interface PairCount extends LineValue {
    readonly count: CompletionCount
    /** Upright, its lines run across the board, not down it. */
    readonly across: boolean
    readonly label: string
    readonly press: () => void
}

/** R-4.6.1 */
export interface PairCounts {
    /** In the board's units. */
    readonly room: BoundingBox
    readonly choices: readonly [PairCount, PairCount]
    readonly picked?: CompletionCount
}

export interface PairBoard {
    readonly guild: GuildId
    /** R-4.6.1 */
    readonly state: HydratedFeudumGameState
    readonly picked: boolean
    readonly pieces: readonly PairPiece[]
    readonly landed: readonly PairLanding[]
    /** R-4.6.1 */
    readonly lines: readonly BoundingBox[]
    readonly counts?: PairCounts
}

export type RewardPiece =
    /** `low` where the count is not yet picked and the two ways count differently. */
    | { readonly kind: 'lines'; readonly count: number; readonly low?: number }
    | { readonly kind: 'invention'; readonly invention: InventionChoice }
    | { readonly kind: 'rosary'; readonly low: number; readonly high: number }
    | { readonly kind: 'vp'; readonly low: number; readonly high: number }
    /** `low` below `high` where the draw or flip may keep none. */
    | { readonly kind: 'writ'; readonly low: number; readonly high: number }
    | { readonly kind: 'reeve'; readonly count: number }
    /** R-3.16.3, R-3.16-H2 Scored even below the threshold: gold at any count. */
    | { readonly kind: 'feast'; readonly vp: number }

export interface PairReward {
    readonly pieces: readonly RewardPiece[]
    readonly reached: boolean
    readonly label: string
}

export interface GuildPairView {
    readonly guild: GuildId
    readonly fn: PairFunction
    /** R-3.16.1 */
    readonly strip: BoundingBox
    readonly boards: readonly PairBoard[]
    readonly reward: PairReward
    readonly most: number
    readonly moved: number
    readonly ready: boolean
    readonly over: boolean
    /** R-4.6.5 */
    readonly endsAlone: boolean
}

/** R-4.6.4, R-4.6.5 */
function rowsToScrolls(guild: GuildId, fn: PairFunction): boolean {
    return (guild === 'noble' && fn === 'pull') || (guild === 'knight' && fn === 'push')
}

/** R-4.6.1 */
function isStaged(item: BenchItem, bench: BenchOffer): boolean {
    return (
        item.role === 'picked' &&
        (bench.pickOne || item.id.startsWith('row:') || item.id.startsWith('scroll:'))
    )
}

function waitsItsTurn(
    item: BenchItem,
    picks: readonly BenchPick[],
    fn: PairFunction,
    guild: GuildId
) {
    if (!rowsToScrolls(guild, fn)) {
        return false
    }
    const rows = picks.filter((pick) => pick.kind === 'row').length
    const scrolls = picks.filter((pick) => pick.kind === 'scroll').length
    return item.id.startsWith('row:') ? rows > scrolls : rows === scrolls
}

/** R-4.6.5 */
function inventionBox(item: BenchItem, picks: readonly BenchPick[]): BoundingBox | undefined {
    const invention = item.id.replace('invention:', '')
    const barrels = picks.filter(
        (pick) => pick.kind === 'invention' && pick.invention === 'krud-barrel'
    ).length
    const id =
        invention === 'krud-barrel'
            ? KrudBarrels[Math.min(barrels, KrudBarrels.length - 1)]?.id
            : VesselInventions.find(({ vessel }) => vessel === invention)?.id
    if (!id) {
        return undefined
    }
    const { width, height } = guildPrinted('alchemist') ? PrintedInventionCell : InventionCell
    const { x, y } = guildSlot(id)
    return { x: x - width / 2, y: y - height / 2, width, height }
}

function unionOf(boxes: readonly BoundingBox[]): BoundingBox | undefined {
    if (boxes.length === 0) {
        return undefined
    }
    const left = Math.min(...boxes.map(({ x }) => x))
    const top = Math.min(...boxes.map(({ y }) => y))
    const right = Math.max(...boxes.map(({ x, width }) => x + width))
    const bottom = Math.max(...boxes.map(({ y, height }) => y + height))
    return { x: left, y: top, width: right - left, height: bottom - top }
}

/** R-1.3 About one good across. */
const SpaceCell = 40

function spaceBox(id: string): BoundingBox {
    const { x, y } = guildSlot(id)
    return { x: x - SpaceCell / 2, y: y - SpaceCell / 2, width: SpaceCell, height: SpaceCell }
}

/** R-1.3 */
interface Grid<TSpace extends { readonly id: string }> {
    readonly spaces: readonly TSpace[]
    readonly rows: (space: TSpace) => number | string
    readonly columns: (space: TSpace) => number | string
    readonly box: (id: string) => BoundingBox
}

/** R-4.6.4, R-4.6.5 */
const MarketGrid: Grid<(typeof MarketSpaces)[number]> = {
    spaces: MarketSpaces,
    rows: ({ good }) => good,
    columns: ({ space }) => space,
    box: spaceBox
}

const ScrollGrid: Grid<(typeof ScrollSpaces)[number]> = {
    spaces: ScrollSpaces,
    rows: ({ row }) => row,
    columns: ({ column }) => column,
    box: scrollBox
}

function linesBy<TSpace extends { readonly id: string }>(
    spaces: readonly TSpace[],
    key: (space: TSpace) => number | string
): readonly (readonly TSpace[])[] {
    return [...new Set(spaces.map(key))].map((value) =>
        spaces.filter((space) => key(space) === value)
    )
}

/** R-4.6.1 */
function filledLines<TSpace extends { readonly id: string }>(
    grid: Grid<TSpace>,
    count: CompletionCount,
    before: (space: TSpace) => boolean,
    staged: ReadonlySet<string>
): readonly BoundingBox[] {
    return linesBy(grid.spaces, grid[count]).flatMap((line) => {
        const full = line.every((space) => before(space) || staged.has(space.id))
        const wasFull = line.every(before)
        const one = full && !wasFull ? unionOf(line.map(({ id }) => grid.box(id))) : undefined
        return one ? [one] : []
    })
}

/** Upright the board stands turned a quarter: a line running down the print runs across it. */
function runsAcross<TSpace extends { readonly id: string }>(
    grid: Grid<TSpace>,
    count: CompletionCount
): boolean {
    const longest = linesBy(grid.spaces, grid[count]).toSorted((a, b) => b.length - a.length)[0]
    const box = unionOf((longest ?? []).map(({ id }) => grid.box(id)))
    return box !== undefined && box.height > box.width
}

/** R-4.6.1 */
interface CountedMove {
    readonly guild: CountedGuild
    readonly lines: Readonly<Record<CompletionCount, readonly BoundingBox[]>>
    readonly across: Readonly<Record<CompletionCount, boolean>>
    /** The way the logic counts with no count set, or the count set. */
    readonly counted: CompletionCount
}

function counted<TSpace extends { readonly id: string }>(
    guild: CountedGuild,
    grid: Grid<TSpace>,
    before: (space: TSpace) => boolean,
    staged: ReadonlySet<string>,
    count: CompletionCount
): CountedMove {
    return {
        guild,
        lines: {
            rows: filledLines(grid, 'rows', before, staged),
            columns: filledLines(grid, 'columns', before, staged)
        },
        across: { rows: runsAcross(grid, 'rows'), columns: runsAcross(grid, 'columns') },
        counted: count
    }
}

/** R-4.6.5 */
function countedMove(state: HydratedFeudumGameState, bench: BenchOffer): CountedMove | undefined {
    const details = bench.preview?.details
    if (details?.kind === 'farmer-push') {
        const { market } = state.guilds.merchant
        return counted(
            'merchant',
            MarketGrid,
            ({ id }) => market[id],
            new Set(details.spaces),
            details.count
        )
    }
    if (details?.kind === 'knight-push') {
        const { scrolls } = state.guilds.noble
        return counted(
            'noble',
            ScrollGrid,
            ({ id }) => scrolls[id],
            new Set(bench.params.scrollSpaces ?? []),
            details.count
        )
    }
    return undefined
}

/**
 * R-4.6.1 Only once the logic takes the staged move but for its count: while it refuses it, its
 * preview shows.
 */
function asksCount(bench: BenchOffer): boolean {
    const { lines } = bench
    return bench.completes && lines !== undefined && lines.rows.points !== lines.columns.points
}

/** R-4.6.4 */
function pullLines(state: HydratedFeudumGameState, bench: BenchOffer): readonly BoundingBox[] {
    const details = bench.preview?.details
    if (details?.kind === 'merchant-pull') {
        const { market } = state.guilds.merchant
        const staged = new Set(details.spaces)
        return [
            ...filledLines(MarketGrid, 'rows', ({ id }) => market[id], staged),
            ...filledLines(MarketGrid, 'columns', ({ id }) => market[id], staged)
        ]
    }
    if (details?.kind === 'noble-pull') {
        const { scrolls } = state.guilds.noble
        const staged = new Set(bench.params.scrollSpaces ?? [])
        return [
            ...filledLines(ScrollGrid, 'rows', ({ id }) => scrolls[id], staged),
            ...filledLines(ScrollGrid, 'columns', ({ id }) => scrolls[id], staged)
        ]
    }
    return []
}

function linesOn(
    guild: GuildId,
    state: HydratedFeudumGameState,
    bench: BenchOffer,
    move: CountedMove | undefined,
    count: CompletionCount | undefined
): readonly BoundingBox[] {
    const details = bench.preview?.details
    if (move) {
        if (move.guild !== guild) {
            return []
        }
        // R-4.6.1
        if (asksCount(bench) && !count) {
            return [...move.lines.rows, ...move.lines.columns]
        }
        return move.lines[count ?? move.counted]
    }
    if (
        guild === 'alchemist' &&
        (details?.kind === 'merchant-push' || details?.kind === 'alchemist-pull')
    ) {
        return details.completed.flatMap((good) => {
            const pile = unionOf(
                AlchemistCartSpaces.filter((space) => space.good === good).map(({ id }) =>
                    spaceBox(id)
                )
            )
            return pile ? [pile] : []
        })
    }
    const pulled = pullLines(state, bench)
    return guild === 'merchant' && bench.preview?.details?.kind === 'merchant-pull'
        ? pulled
        : guild === 'noble' && bench.preview?.details?.kind === 'noble-pull'
          ? pulled
          : []
}

function countsOn(
    guild: GuildId,
    bench: BenchOffer,
    move: CountedMove | undefined,
    count: CompletionCount | undefined,
    presser: BenchPresser
): PairCounts | undefined {
    const { lines } = bench
    if (!move || move.guild !== guild || !lines || !asksCount(bench)) {
        return undefined
    }
    const choice = (way: CompletionCount): PairCount => {
        const value = lines[way]
        const named = way === 'rows' ? 'Rows' : 'Columns'
        return {
            count: way,
            ...value,
            across: move.across[way],
            label: `${named}: ${value.lines} ${value.lines === 1 ? 'line' : 'lines'}, ${value.points} vp`,
            press: () => {
                presser.count(way)
            }
        }
    }
    return {
        room: countChipsRoom(move.guild),
        choices: move.across.rows
            ? [choice('rows'), choice('columns')]
            : [choice('columns'), choice('rows')],
        ...(count ? { picked: count } : {})
    }
}

/** R-4.6.4, R-4.6.5 */
function rewardOf(
    bench: BenchOffer,
    fn: PairFunction,
    count: CompletionCount | undefined
): PairReward {
    const preview: BenchPreview | undefined = bench.preview
    const details = preview?.details
    const open = asksCount(bench) && !count ? bench.lines : undefined
    const best = preview?.points ?? 0
    const worst = Math.min(
        preview?.sealFlip?.ifLowest.points ?? preview?.beadDraw?.ifLow.points ?? best,
        best
    )
    const [low, high] = open
        ? [
              Math.min(open.rows.points, open.columns.points),
              Math.max(open.rows.points, open.columns.points)
          ]
        : [worst, best]
    const reached = high > 0
    // R-4.7 A reeve already on the marker scores in the send; one only offered is the next ask's.
    const reeve = preview && !preview.reeveOffered ? preview.reevePoints : 0
    // R-3.16.3, R-3.16-H2 After the function's own, whatever it reached.
    const feast = preview?.feastPoints ?? 0
    const shown = (): readonly RewardPiece[] => {
        if (preview?.sealFlip) {
            const { lowestTotal, highestTotal } = preview.sealFlip
            return [{ kind: 'rosary', low: lowestTotal, high: highestTotal }]
        }
        if (preview?.beadDraw) {
            // R-4.6-H2
            return []
        }
        if (details?.kind === 'alchemist-push' || details?.kind === 'knight-pull') {
            const inventions = bench.params.inventions ?? []
            return inventions.map((invention) => ({ kind: 'invention', invention }))
        }
        if (details?.kind === 'merchant-push' || details?.kind === 'alchemist-pull') {
            return [{ kind: 'lines', count: details.completed.length }]
        }
        if (details?.kind === 'farmer-push' || details?.kind === 'knight-push') {
            // R-4.6.1 Never rows and columns together.
            if (open) {
                const fewest = Math.min(open.rows.lines, open.columns.lines)
                const most = Math.max(open.rows.lines, open.columns.lines)
                return [{ kind: 'lines', count: most, ...(fewest === most ? {} : { low: fewest }) }]
            }
            return [{ kind: 'lines', count: preview?.completions ?? 0 }]
        }
        const lines = (preview?.rows ?? 0) + (preview?.columns ?? 0)
        return [{ kind: 'lines', count: lines }]
    }
    // R-4.6.4 Its low from the draw's or flip's low case.
    const keep = fn === 'pull' ? (preview?.keep ?? 0) : 0
    const keepLow = Math.min(
        preview?.sealFlip?.ifLowest.keep ?? preview?.beadDraw?.ifLow.keep ?? keep,
        keep
    )
    const pieces: readonly RewardPiece[] = [
        ...shown(),
        { kind: 'vp', low, high },
        ...(keep > 0 ? [{ kind: 'writ' as const, low: keepLow, high: keep }] : []),
        ...(reeve > 0 ? [{ kind: 'reeve' as const, count: reeve }] : []),
        ...(feast > 0 ? [{ kind: 'feast' as const, vp: feast }] : [])
    ]
    return { pieces, reached, label: rewardWords(pieces) }
}

function rewardWords(pieces: readonly RewardPiece[]): string {
    const range = (low: number, high: number) => (low === high ? `${high}` : `${low} to ${high}`)
    return pieces
        .map((piece) => {
            switch (piece.kind) {
                case 'lines':
                    return `${range(piece.low ?? piece.count, piece.count)} ${piece.count === 1 ? 'line' : 'lines'}`
                case 'invention':
                    return piece.invention.replace('-', ' ')
                case 'rosary':
                    return `rosary ${range(piece.low, piece.high)}`
                case 'vp':
                    return `${range(piece.low, piece.high)} vp`
                case 'writ':
                    return `keep ${range(piece.low, piece.high)} ${piece.high === 1 ? 'writ' : 'writs'}`
                case 'reeve':
                    return `reeve ${piece.count} vp`
                case 'feast':
                    return `feast ${piece.vp} vp`
            }
        })
        .join(', ')
}

/** R-4.6.1 The send moves them; until then State is left as it is. */
function drawnOn(
    guild: GuildId,
    state: HydratedFeudumGameState,
    bench: BenchOffer,
    picks: readonly BenchPick[]
): HydratedFeudumGameState {
    const details = bench.preview?.details
    if (
        guild === 'farmer' &&
        (details?.kind === 'merchant-pull' || details?.kind === 'farmer-push')
    ) {
        const moved = picks
            .flatMap((pick) => (pick.kind === 'good' ? [pick.good] : []))
            .slice(0, details.spaces.length)
        return changedCopy(state, ({ guilds }) => {
            for (const good of moved) {
                guilds.farmer.barn[good] -= 1
            }
        })
    }
    if (
        guild === 'merchant' &&
        (details?.kind === 'merchant-push' || details?.kind === 'alchemist-pull')
    ) {
        const left = new Set(details.moves.map(({ from }) => from))
        return changedCopy(state, ({ guilds }) => {
            for (const { id } of MarketSpaces.filter((space) => left.has(space.id))) {
                guilds.merchant.market[id] = false
            }
        })
    }
    if (
        guild === 'alchemist' &&
        (details?.kind === 'alchemist-push' || details?.kind === 'knight-pull')
    ) {
        const { goodsUsed } = details
        return changedCopy(state, (copy) => {
            for (const good of Goods) {
                for (let taken = 0; taken < goodsUsed[good]; taken++) {
                    takeFromCart(copy, good)
                }
            }
        })
    }
    return state
}

function piecesOf(
    placed: readonly PlacedItem[],
    buttons: readonly BenchItem[],
    bench: BenchOffer,
    picks: readonly BenchPick[],
    fn: PairFunction,
    guild: GuildId
): readonly PairPiece[] {
    const boxed: readonly { item: BenchItem; box: BoundingBox | undefined }[] = [
        ...placed.map(({ item, box }) => ({ item, box })),
        ...buttons.map((item) => ({ item, box: inventionBox(item, picks) }))
    ]
    return boxed.flatMap(({ item, box }): PairPiece[] => {
        if (!box) {
            return []
        }
        const common = {
            id: item.id,
            box,
            label: item.label,
            ...(item.count !== undefined ? { count: item.count } : {})
        }
        if (isStaged(item, bench)) {
            return [{ ...common, role: 'staged' }]
        }
        const { press } = item
        return press && !waitsItsTurn(item, picks, fn, guild)
            ? [{ ...common, role: 'lit', press }]
            : []
    })
}

/** R-4.6-H2 A bead draw takes no choice. */
function beadPieces(
    guild: GuildId,
    state: HydratedFeudumGameState,
    bench: BenchOffer,
    picks: readonly BenchPick[],
    presser: BenchPresser
): readonly PairPiece[] {
    const draw = bench.preview?.beadDraw
    const box =
        draw && guild === 'monk' && beadsBox(state.guilds.monk.rosary, [draw.high, draw.low])
    if (!box) {
        return []
    }
    const common = { id: 'beads', box, label: 'Draw a bead' }
    return picks.some(({ kind }) => kind === 'bead')
        ? [{ ...common, role: 'staged' }]
        : [
              {
                  ...common,
                  role: 'lit',
                  press: () => {
                      presser.picks([{ kind: 'bead' }])
                  }
              }
          ]
}

export function guildPairOf(
    bench: BenchOffer,
    stages: BenchStages,
    state: HydratedFeudumGameState,
    playerId: string,
    presser: BenchPresser
): GuildPairView | undefined {
    const { guild, fn } = bench
    if (!onTheBoard(fn)) {
        return undefined
    }
    const { picks, count } = stages
    const view = benchViewOf(bench, state, playerId)
    const move = countedMove(state, bench)
    const boards = view.areas.map((area): PairBoard => {
        const counts = countsOn(area.guild, bench, move, count, presser)
        return {
            guild: area.guild,
            state: drawnOn(area.guild, state, bench, picks),
            picked: area.guild === guild,
            pieces: [
                ...piecesOf(area.placed, area.buttons, bench, picks, fn, guild),
                ...beadPieces(area.guild, state, bench, picks, presser)
            ],
            landed: area.ghosts.flatMap(({ key, piece, point }) =>
                point ? [{ key, piece, point }] : []
            ),
            lines: linesOn(area.guild, state, bench, move, count),
            ...(counts ? { counts } : {})
        }
    })
    const moving = picks.filter((pick) =>
        rowsToScrolls(guild, fn) ? pick.kind === 'row' : true
    ).length
    const most = MostMoved[guild][fn]
    const ready = bench.completes && moving > 0 && (!asksCount(bench) || count !== undefined)
    const over =
        ready &&
        nothingLeft({
            picks: boards.flatMap(({ pieces }) =>
                pieces.filter(({ role }) => role === 'lit').map(({ id }) => ({ target: id }))
            ),
            picked: [],
            rows: [],
            full: moving >= most
        })
    return {
        guild,
        fn,
        strip: functionStrip(guild, fn),
        boards,
        reward: rewardOf(bench, fn, count),
        most,
        moved: moving,
        ready,
        over,
        endsAlone: over && (bench.feast === true || endsAtLastPress(guild, fn))
    }
}

export function pairedGuild(guild: GuildId, fn: PairFunction): GuildId {
    return fn === 'pull' ? GuildById[guild].pullsFrom : GuildById[guild].pushesTo
}
