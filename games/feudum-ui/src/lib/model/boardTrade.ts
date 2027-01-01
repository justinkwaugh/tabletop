import type { BoundingBox, Point } from '@tabletop/common'
import {
    alchemistTradeOffers,
    Goods,
    guildActionPreview,
    knightTradeOffer,
    MarketSpaces,
    MerchantTradeGoods,
    nobleTradeOffer,
    plural,
    spaced,
    titled,
    type Good,
    type GuildActionPreview,
    type GuildFunctionParams,
    type GuildId,
    type HydratedFeudumGameState,
    type MonsterId,
    type ScrollSpaceId,
    type SealId,
    type SpaceId,
    type VesselType
} from '@tabletop/feudum'
import { GuildSizes, guildSlot, knightRowBox, rosaryBead } from '$lib/utils/boardGeometry.js'
import { tradeSpotBox, wineChipBoxes } from '$lib/utils/guildPrint.js'
import { paymentTotal, type BenchSeat } from './benchOffer.js'
import { laneOfRow, seatRowId } from './knightLanes.js'
import { nothingLeft } from './nothingLeft.js'
import { changedCopy } from './stateCopy.js'
import { NoPlateChanges, tradeOnPlate, type PlateChanges } from './tradeOnPlate.js'

/** R-4.6.3 */
export const BoardTradeGuilds = ['merchant', 'alchemist', 'noble', 'knight', 'monk'] as const
export type BoardTradeGuild = (typeof BoardTradeGuilds)[number]

export function isBoardTrade(guild: GuildId): guild is BoardTradeGuild {
    return BoardTradeGuilds.some((each) => each === guild)
}

/** R-4.6.3 */
export type TradePick =
    | { readonly kind: 'good'; readonly good: Good }
    | { readonly kind: 'vessel'; readonly vessel: VesselType }
    | { readonly kind: 'scroll'; readonly spaceId: ScrollSpaceId }
    /** R-4.6.3 */
    | { readonly kind: 'row' }
    /** R-4.6.3 */
    | { readonly kind: 'tame'; readonly monster: MonsterId }
    | { readonly kind: 'deploy'; readonly spaceId: SpaceId }
    /** R-4.6.3 */
    | { readonly kind: 'decline'; readonly monster: MonsterId }
    /** R-4.6.3, R-4.6-H2 */
    | { readonly kind: 'bead' }

/** R-4.10.2 */
export type WineTo = 'barrel' | 'supply'

export interface StagedTrade {
    readonly picks: readonly TradePick[]
    /** R-4.10.2 */
    readonly wine: readonly (WineTo | undefined)[]
}

export const NoTrade: StagedTrade = { picks: [], wine: [] }

export interface TradePiece {
    readonly id: string
    readonly label: string
    readonly box: BoundingBox
    /** R-4.6.2 In shillings. */
    readonly price: number
    readonly role: 'lit' | 'staged'
    readonly pick: TradePick
    readonly tabAt?: 'medallion'
}

/** R-4.6.3 */
export interface TameChoice {
    readonly monster: MonsterId
    readonly label: string
    readonly at: Point
}

/** R-4.6.3 */
export interface TameDeploy {
    readonly monster: MonsterId
    readonly spaces: readonly SpaceId[]
}

/** R-4.10.2 */
export interface WineChoice {
    readonly index: number
    readonly barrel: BoundingBox
    readonly supply: BoundingBox
    readonly picked?: WineTo
}

export interface BoardTradeView {
    readonly guild: BoardTradeGuild
    readonly state: HydratedFeudumGameState
    readonly pieces: readonly TradePiece[]
    readonly wine: readonly WineChoice[]
    /** R-4.6.3 */
    readonly tames: readonly TameChoice[]
    readonly deploy?: TameDeploy
    /** R-4.6.3 */
    readonly most: number
    readonly bought: number
    readonly complete: boolean
    readonly params: GuildFunctionParams
    readonly preview?: GuildActionPreview
    readonly onPlate: PlateChanges
}

function monstersOf(picks: readonly TradePick[], kind: 'tame' | 'decline'): readonly MonsterId[] {
    return picks.flatMap((pick) => (pick.kind === kind ? [pick.monster] : []))
}

function deployOf(picks: readonly TradePick[]): SpaceId | undefined {
    return picks.flatMap((pick) => (pick.kind === 'deploy' ? [pick.spaceId] : []))[0]
}

function sulfursOf(picks: readonly TradePick[]): number {
    return picks.filter((pick) => pick.kind === 'good' && pick.good === 'sulfur').length
}

function barrelled(wine: readonly (WineTo | undefined)[]): number {
    return wine.filter((to) => to === 'barrel').length
}

/** R-4.6.3, R-4.10.2 */
export function tradeParams(guild: BoardTradeGuild, staged: StagedTrade): GuildFunctionParams {
    const { picks, wine } = staged
    switch (guild) {
        case 'merchant': {
            const goods = picks.flatMap((pick) => (pick.kind === 'good' ? [pick.good] : []))
            const toBarrel = barrelled(wine.slice(0, sulfursOf(picks)))
            return {
                ...(goods.length > 0 ? { goods } : {}),
                ...(toBarrel > 0 ? { sulfurToBarrel: toBarrel } : {})
            }
        }
        case 'alchemist': {
            const vessel = picks.flatMap((pick) => (pick.kind === 'vessel' ? [pick.vessel] : []))
            return vessel[0] ? { vesselType: vessel[0] } : {}
        }
        case 'noble': {
            const scrolls = picks.flatMap((pick) => (pick.kind === 'scroll' ? [pick.spaceId] : []))
            return scrolls.length > 0 ? { scrollSpaces: scrolls } : {}
        }
        case 'knight': {
            // R-4.6.3
            const [monster] = monstersOf(picks, 'tame')
            const deploySpaceId = deployOf(picks)
            return monster && deploySpaceId ? { monster, deploySpaceId } : {}
        }
        case 'monk':
            return {}
    }
}

function previewOf(
    { state, playerId, input }: BenchSeat,
    guild: BoardTradeGuild,
    params: GuildFunctionParams
): GuildActionPreview | undefined {
    return guildActionPreview(state, playerId, { ...input, guildId: guild, fn: 'trade', params })
}

function buys(seat: BenchSeat, guild: BoardTradeGuild, picks: readonly TradePick[]) {
    const preview = previewOf(seat, guild, tradeParams(guild, { picks, wine: [] }))
    return preview && !preview.refused ? preview : undefined
}

function goodWords(good: Good, price: number): string {
    return `${titled(good)}, ${price} ${price === 1 ? 'shilling' : 'shillings'}`
}

/** R-4.6.3, R-4.6-H7 */
function merchantPieces(seat: BenchSeat, staged: StagedTrade): readonly TradePiece[] {
    const { picks } = staged
    const bought = buys(seat, 'merchant', picks)
    const boughtDetails = bought?.details && 'bought' in bought.details ? bought.details.bought : []
    const stagedPieces = boughtDetails.map(({ good, spaceId, price }, index): TradePiece => ({
        id: `good:${spaceId}`,
        label: goodWords(good, price),
        box: tradeSpotBox('merchant', `good:${spaceId}`),
        price,
        role: 'staged',
        pick: picks[index] ?? { kind: 'good', good }
    }))
    if (picks.length >= MerchantTradeGoods) {
        return stagedPieces
    }
    const lit = Goods.flatMap((good): TradePiece[] => {
        const pick: TradePick = { kind: 'good', good }
        const preview = buys(seat, 'merchant', [...picks, pick])
        const next =
            preview?.details && 'bought' in preview.details
                ? preview.details.bought.at(-1)
                : undefined
        return next
            ? [
                  {
                      id: `good:${next.spaceId}`,
                      label: goodWords(good, next.price),
                      box: tradeSpotBox('merchant', `good:${next.spaceId}`),
                      price: next.price,
                      role: 'lit',
                      pick
                  }
              ]
            : []
    })
    return [...stagedPieces, ...lit]
}

/** R-4.6.3 */
function alchemistPieces(seat: BenchSeat, staged: StagedTrade): readonly TradePiece[] {
    const [chosen] = staged.picks
    return alchemistTradeOffers(seat.state).flatMap(({ vessel, price }): TradePiece[] => {
        const pick: TradePick = { kind: 'vessel', vessel }
        const piece = {
            id: `vessel:${vessel}`,
            label: `${titled(spaced(vessel))}, ${price} shillings`,
            box: tradeSpotBox('alchemist', `vessel:${vessel}`),
            price,
            pick
        }
        if (chosen) {
            return chosen.kind === 'vessel' && chosen.vessel === vessel
                ? [{ ...piece, role: 'staged' }]
                : []
        }
        return buys(seat, 'alchemist', [pick]) ? [{ ...piece, role: 'lit' }] : []
    })
}

/** R-4.6-H1, R-5-H1 A seal is unseen, so none is named. */
function noblePieces(seat: BenchSeat, staged: StagedTrade, most: number): readonly TradePiece[] {
    const { price, scrollSpaces } = nobleTradeOffer(seat.state)
    const { picks } = staged
    const label = (spaceId: string) =>
        `Seal ${spaceId.split('.').at(-1) ?? spaceId}, ${price} shillings`
    return scrollSpaces.flatMap((spaceId): TradePiece[] => {
        const pick: TradePick = { kind: 'scroll', spaceId }
        const id = `scroll:${spaceId}`
        const box = tradeSpotBox('noble', id)
        if (picks.some((one) => one.kind === 'scroll' && one.spaceId === spaceId)) {
            return [{ id, label: label(spaceId), box, price, role: 'staged', pick }]
        }
        return picks.length < most && buys(seat, 'noble', [...picks, pick])
            ? [{ id, label: label(spaceId), box, price, role: 'lit', pick }]
            : []
    })
}

/** R-4.10.2 One the barrel has no room for goes to the supply unasked. */
function wineChoices(
    seat: BenchSeat,
    staged: StagedTrade,
    pieces: readonly TradePiece[]
): readonly WineChoice[] {
    const sulfurs = sulfursOf(staged.picks)
    const bought = pieces.filter(
        ({ role, pick }) => role === 'staged' && pick.kind === 'good' && pick.good === 'sulfur'
    )
    return bought.flatMap((piece, index): WineChoice[] => {
        const others = barrelled(staged.wine.filter((_, at) => at !== index && at < sulfurs))
        const params = tradeParams('merchant', {
            picks: staged.picks,
            wine: Array.from({ length: others + 1 }, () => 'barrel' as const)
        })
        const preview = previewOf(seat, 'merchant', params)
        if (!preview || preview.refused) {
            return []
        }
        const [barrel, supply] = wineChipBoxes(index, piece.id.replace(/^good:/, ''))
        const picked = staged.wine[index]
        return [{ index, barrel, supply, ...(picked ? { picked } : {}) }]
    })
}

/** R-4.6.3 */
function mostOf(seat: BenchSeat, guild: BoardTradeGuild): number {
    switch (guild) {
        case 'merchant':
            return MerchantTradeGoods
        case 'noble':
            return nobleTradeOffer(seat.state).most
        case 'alchemist':
        case 'knight':
        case 'monk':
            return 1
    }
}

/** R-4.6.3 */
function knightPieces({ state, playerId }: BenchSeat, staged: StagedTrade): readonly TradePiece[] {
    const rowId = seatRowId(state, playerId)
    if (!rowId) {
        return []
    }
    const { price, markers } = knightTradeOffer(state, playerId)
    const taken = staged.picks.some(({ kind }) => kind === 'row')
    return [
        {
            id: 'row:seat',
            label: `Your row, ${plural(markers, 'marker')}, ${price} shillings`,
            box: knightRowBox(laneOfRow(state, rowId)),
            price,
            role: taken ? 'staged' : 'lit',
            pick: { kind: 'row' }
        }
    ]
}

/** R-4.6.3, R-4.6-H10 */
function tameChoices({ state, playerId }: BenchSeat, staged: StagedTrade): readonly TameChoice[] {
    const { picks } = staged
    if (!picks.some(({ kind }) => kind === 'row') || monstersOf(picks, 'tame').length > 0) {
        return []
    }
    const declined = monstersOf(picks, 'decline')
    return knightTradeOffer(state, playerId)
        .monsters.filter(({ monster }) => !declined.includes(monster))
        .map(({ monster }) => ({
            monster,
            label: `Tame the ${spaced(monster)}`,
            at: guildSlot(`guild.knight.monster.${monster}`)
        }))
}

/** R-4.6.3 */
function tameDeploy({ state, playerId }: BenchSeat, staged: StagedTrade): TameDeploy | undefined {
    const [monster] = monstersOf(staged.picks, 'tame')
    if (!monster || deployOf(staged.picks)) {
        return undefined
    }
    const offer = knightTradeOffer(state, playerId).monsters.find((one) => one.monster === monster)
    return { monster, spaces: offer?.spaces ?? [] }
}

export function beadsBox(
    rosary: readonly SealId[],
    sealIds: readonly SealId[]
): BoundingBox | undefined {
    const half = GuildSizes.bead / 2 + BeadRing
    const points = sealIds.flatMap((sealId) => {
        const index = rosary.indexOf(sealId)
        return index < 0 ? [] : [rosaryBead(index)]
    })
    if (points.length === 0) {
        return undefined
    }
    const xs = points.map(({ x }) => x)
    const ys = points.map(({ y }) => y)
    const x = Math.min(...xs) - half
    const y = Math.min(...ys) - half
    return { x, y, width: Math.max(...xs) + half - x, height: Math.max(...ys) + half - y }
}

const BeadRing = 4

/** R-4.6.3, R-4.6-H2 */
function monkPieces(seat: BenchSeat, staged: StagedTrade): readonly TradePiece[] {
    const preview = previewOf(seat, 'monk', {})
    const draw = preview?.beadDraw
    if (!preview || preview.refused || !draw) {
        return []
    }
    const box = beadsBox(seat.state.guilds.monk.rosary, [draw.high, draw.low])
    if (!box) {
        return []
    }
    const price = preview.payment ? paymentTotal(preview.payment) : 0
    return [
        {
            id: 'beads',
            label: `Draw a bead, ${price} shillings`,
            box,
            price,
            role: staged.picks.some(({ kind }) => kind === 'bead') ? 'staged' : 'lit',
            pick: { kind: 'bead' },
            tabAt: 'medallion'
        }
    ]
}

/** R-4.6.3 */
function knightAsks(staged: StagedTrade, tames: readonly TameChoice[]): number {
    const { picks } = staged
    if (monstersOf(picks, 'tame').length > 0) {
        return deployOf(picks) === undefined ? 1 : 0
    }
    return tames.length
}

function piecesOf(seat: BenchSeat, guild: BoardTradeGuild, staged: StagedTrade, most: number) {
    switch (guild) {
        case 'merchant':
            return merchantPieces(seat, staged)
        case 'alchemist':
            return alchemistPieces(seat, staged)
        case 'noble':
            return noblePieces(seat, staged, most)
        case 'knight':
            return knightPieces(seat, staged)
        case 'monk':
            return monkPieces(seat, staged)
    }
}

/** R-4.6.3 */
function drawnState(
    { state }: BenchSeat,
    preview: GuildActionPreview | undefined
): HydratedFeudumGameState {
    if (preview?.details?.kind !== 'merchant-trade') {
        return state
    }
    const bought = new Set(preview.details.bought.map(({ spaceId }) => spaceId))
    return changedCopy(state, ({ guilds }) => {
        for (const { id } of MarketSpaces.filter((space) => bought.has(space.id))) {
            guilds.merchant.market[id] = false
        }
    })
}

/** R-4.6.3, R-4.10.2 */
function platedBy(
    seat: BenchSeat,
    guild: BoardTradeGuild,
    staged: StagedTrade,
    wine: readonly WineChoice[]
): PlateChanges {
    const [monster] = monstersOf(staged.picks, 'tame')
    const preview = previewOf(seat, guild, {
        ...tradeParams(guild, staged),
        ...(monster ? { monster } : {})
    })
    const sulfurHeld = wine.filter(({ picked }) => picked !== 'supply').length
    return preview ? tradeOnPlate(seat.state, seat.playerId, preview, sulfurHeld) : NoPlateChanges
}

/** R-4.6.3 */
export function boardTradeOf(
    seat: BenchSeat,
    guild: BoardTradeGuild,
    staged: StagedTrade
): BoardTradeView {
    const most = mostOf(seat, guild)
    const pieces = piecesOf(seat, guild, staged, most)
    const wine = guild === 'merchant' ? wineChoices(seat, staged, pieces) : []
    const tames = guild === 'knight' ? tameChoices(seat, staged) : []
    const deploy = guild === 'knight' ? tameDeploy(seat, staged) : undefined
    const bought = Math.min(staged.picks.filter(({ kind }) => kind !== 'decline').length, most)
    const asks =
        guild === 'knight'
            ? knightAsks(staged, tames)
            : wine.filter(({ picked }) => picked === undefined).length
    const complete =
        bought > 0 &&
        nothingLeft({
            picks: pieces.filter(({ role }) => role === 'lit').map(({ id }) => ({ target: id })),
            picked: [],
            rows: [],
            asks,
            full: bought >= most
        })
    const params = tradeParams(guild, staged)
    const preview = bought > 0 ? previewOf(seat, guild, params) : undefined
    return {
        guild,
        state: drawnState(seat, preview),
        pieces,
        wine,
        tames,
        ...(deploy ? { deploy } : {}),
        most,
        bought,
        complete,
        params,
        ...(preview ? { preview } : {}),
        onPlate: bought > 0 ? platedBy(seat, guild, staged, wine) : NoPlateChanges
    }
}
