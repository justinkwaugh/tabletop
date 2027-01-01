import type { Point } from '@tabletop/common'
import { GuildIds, type GuildId } from '@tabletop/feudum'
import { visualClientRect } from '@tabletop/frontend-components'
import { standOf, type CardStand } from './cardGlide.js'
import { besideDeck, deckBox, DeckWidth, lowestClear, type Box } from './writDeck.js'
import { footCovered } from '$lib/utils/tableView.js'
import { titleRootOf } from '$lib/utils/titleRoot.js'
import type { GuildsApart } from './boardPlan.js'
import type { FlightEnd, SeatPart } from './flightPlan.js'
import {
    BoardWidth,
    GuildAreaWidth,
    guildAreaAt,
    PrintedStand,
    standsAt,
    uprightPoint,
    type GuildStand
} from '$lib/utils/boardGeometry.js'
import { SeatPlaces } from './seatPlaces.js'

export interface HideableSource {
    readonly style: Pick<CSSStyleDeclaration, 'visibility' | 'removeProperty'>
}

export interface StagePlace extends Point {
    readonly size: number
    /** In radians. */
    readonly lean?: number
    readonly source?: HideableSource
}

export interface FlightStage {
    locate(end: FlightEnd): StagePlace
    forget(): void
    readonly waitingMarker?: (guild: GuildId, playerId: string) => HideableSource | undefined
    readonly pieceSize?: () => number | undefined
    readonly guildsApart?: () => GuildsApart
    readonly isOnGoodsCard?: (end: BarrelEnd) => boolean
    readonly followBarrel?: (end: BarrelEnd) => () => Point
    readonly isOnPlate?: (end: FlightEnd) => boolean
    readonly lowestToDeck?: (x: number, width: number) => number
    readonly cardsOf?: (playerId: string) => CardStand
}

export type BarrelEnd = Extract<FlightEnd, { kind: 'barrel' }>

type Edges = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>

interface DeckPlace {
    readonly frame: CSSNumberish | null
    readonly deck: Box
    readonly zoomRow?: DOMRect
}

type Measure = () => StagePlace | undefined

const CopySmallest = 14
const CopyLargest = 56
const StandInSize = 24
const TableShare = 0.3
const KeptPlaces = '[data-mat-writ], [data-mat-writs], [data-kept-slot], [data-mat-of] [data-focus]'
const TableLargest = 220

export function plateKeyOf(part: SeatPart): string | undefined {
    switch (part.part) {
        case 'good':
            return `good:${part.good}`
        case 'tile':
            return `tile:${part.tileId}`
        case 'vessel':
            return `vessel:${part.vessel}`
        case 'shillings':
        case 'markers':
        case 'discs':
            return part.part
        default:
            return undefined
    }
}

/** Relative to the layer: inside the wrapper's dialog, the dialog positions a fixed layer. */
export class DomFlightStage implements FlightStage {
    private readonly found = new Map<FlightEnd, Element | null>()
    private readonly seen = new Map<FlightEnd, () => StagePlace>()
    private deckPlace?: DeckPlace
    private platePiece: Element | null = null
    private places?: SeatPlaces

    constructor(
        private readonly layer: HTMLElement,
        private readonly reading: (guild: GuildId) => boolean = () => true,
        private readonly guildStand: (guild: GuildId) => GuildStand = () => PrintedStand,
        private readonly deckWidth: () => number = () => DeckWidth.desk
    ) {}

    forget() {
        this.found.clear()
        this.seen.clear()
        this.platePiece = null
        this.places?.forget()
        this.places = undefined
    }

    readonly pieceSize = (): number | undefined => {
        if (!this.platePiece?.isConnected) {
            this.platePiece = this.table.querySelector('[data-own-plate] [data-plate-piece]')
        }
        const piece = this.platePiece
        return (piece && visualClientRect(piece).height) || undefined
    }

    readonly cardsOf = (playerId: string): CardStand => {
        const { x, y, size } = this.locate({ kind: 'seat', playerId, part: { part: 'cards' } })
        const { left, top } = this.layer.getBoundingClientRect()
        return { x: left + x, y: top + y, width: size, turn: 0 }
    }

    private get table(): ParentNode {
        return titleRootOf(this.layer)
    }

    private placeOfSeat(place: string): Element | null {
        const { table } = this
        if (this.places?.root !== table) {
            this.places?.forget()
            this.places = new SeatPlaces(table)
        }
        return this.places.find(place)
    }

    readonly guildsApart = (): GuildsApart =>
        GuildIds.filter((guild) => this.openArea(guild) !== null)

    private openArea(guild: GuildId): Element | null {
        if (!this.reading(guild)) {
            return null
        }
        return this.table.querySelector(`[data-guild-read="${guild}"] [data-upright-area]`)
    }

    private readonly relative = ({ x, y }: Point): Point => {
        const { left, top } = this.layer.getBoundingClientRect()
        return { x: x - left, y: y - top }
    }

    locate(end: FlightEnd, flown: FlightEnd = end): StagePlace {
        const origin = this.layer.getBoundingClientRect()
        const { relative } = this
        switch (end.kind) {
            case 'board':
                return this.locateOnBoard(end, relative)
            case 'table':
                return {
                    x: origin.width / 2,
                    y: origin.height / 2,
                    size: end.size ?? Math.min(origin.width * TableShare, TableLargest)
                }
            case 'raised':
                return this.locateRaised(end)
            case 'deck': {
                const { deck } = this.atTheDeck()
                const at =
                    end.at === 'beside'
                        ? besideDeck(deck)
                        : { x: deck.left + deck.width / 2, y: deck.top + deck.height / 2 }
                return { ...relative(at), size: deck.width }
            }
            case 'popup':
                return this.locatePopupRow(end.row, relative, origin)
            case 'stage':
                return this.placeOfTabs(end.playerId, origin)
            case 'tax':
                return this.placeOf(this.taxLine(end.spaceId), relative) ?? this.middleOf(origin)
            case 'seen':
                return this.settleOn(end, () => end.of.map((one) => this.inView(one)))()
            case 'goods-card':
                return this.placeOf(this.takenGood(end.good), relative) ?? this.middleOf(origin)
            case 'barrel':
                return this.followBarrel(end)()
            case 'hand': {
                // R-3.14.1 The seat's own hand shows the card; any other seat's band holds its
                // backs.
                const card = this.table.querySelector(
                    `[data-hand-of="${end.playerId}"] [data-hand-card="${end.card}"] button.face`
                )
                if (!card || !this.isOnScreen(card)) {
                    return this.locate(
                        { kind: 'seat', playerId: end.playerId, part: { part: 'hand' } },
                        end
                    )
                }
                const rect = visualClientRect(card)
                return {
                    ...relative(this.centreOf(rect)),
                    size: Math.min(CopyLargest, Math.max(CopySmallest, rect.height))
                }
            }
            case 'played': {
                // R-3.14.1 The seat's own played slot shows the card; others read the seat's cards.
                const card = this.playedCard(end)
                if (!card || !this.isOnScreen(card)) {
                    return this.locate(
                        { kind: 'seat', playerId: end.playerId, part: { part: 'cards' } },
                        end
                    )
                }
                const rect = visualClientRect(this.restingPlace(card))
                return {
                    ...relative(this.centreOf(rect)),
                    size: Math.min(CopyLargest, Math.max(CopySmallest, rect.height))
                }
            }
            case 'between': {
                const from = this.locate(end.from)
                const to = this.locate(end.to)
                const along = (a: number, b: number) => a + (b - a) * end.share
                return {
                    x: along(from.x, to.x),
                    y: along(from.y, to.y),
                    size: along(from.size, to.size)
                }
            }
            case 'seat':
            case 'offer': {
                const element = this.elementOf(end, flown)
                if (!element) {
                    return this.pastTheEdge(end.playerId, origin)
                }
                const writ = this.drawnWritPlace(end, element)
                if (writ) {
                    return writ
                }
                const rect = visualClientRect(element)
                const exact = this.isDrawable(element) && element.matches(this.exactOf(end))
                // R-4.2.2 A vessel is wider than it is high, and its copy is sized by its width.
                const across =
                    end.kind === 'seat' && end.part.part === 'vessel' ? Math.max : Math.min
                return {
                    ...relative(this.centreOf(rect)),
                    size: exact
                        ? Math.min(
                              CopyLargest,
                              Math.max(CopySmallest, across(rect.width, rect.height))
                          )
                        : StandInSize,
                    ...(exact ? this.sourceOf(end, element) : {})
                }
            }
        }
    }

    private locateRaised(end: Extract<FlightEnd, { kind: 'raised' }>): StagePlace {
        const { playerId, writId, half } = end
        const raised = this.table.querySelector(`[data-raised-writ="${writId}"]`)
        const part = raised?.querySelector(
            half ? `[data-half-drawn="${half}"]` : '[data-raised-card]'
        )
        if (!raised || !part) {
            const tabbed = this.table.querySelector(`[data-tabbed-writ="${writId}"]`)
            return {
                ...this.locate(
                    {
                        kind: 'seat',
                        playerId,
                        part: { part: 'writ', writId },
                        ...(end.hide ? { hide: true } : {})
                    },
                    end
                ),
                ...(this.isDrawable(tabbed) ? { source: tabbed } : {})
            }
        }
        const rect = visualClientRect(part)
        return {
            ...this.relative(this.centreOf(rect)),
            size: rect.width,
            ...(this.isDrawable(raised) ? { source: raised } : {})
        }
    }

    private atTheDeck(): DeckPlace {
        const frame = this.layer.ownerDocument.timeline.currentTime
        if (this.deckPlace?.frame !== frame) {
            this.deckPlace = { frame, ...this.readDeck() }
        }
        return this.deckPlace
    }

    private readDeck(): Omit<DeckPlace, 'frame'> {
        const surface = this.table.querySelector('[data-board-surface]')
        const view = this.shownView(surface) ?? visualClientRect(this.layer)
        const row = this.zoomRow()
        const over = row ? { zoomRow: row } : {}
        const board = surface ? visualClientRect(surface) : view
        return { deck: deckBox(this.deckWidth(), { board, view, ...over }), ...over }
    }

    private zoomRow(): DOMRect | undefined {
        const row = this.table.querySelector('[data-zoom-row]')
        return row ? visualClientRect(row) : undefined
    }

    readonly lowestToDeck = (x: number, width: number): number => {
        const origin = this.layer.getBoundingClientRect()
        const { deck, zoomRow } = this.atTheDeck()
        const lowest = lowestClear(x + origin.left, width, [deck, ...(zoomRow ? [zoomRow] : [])])
        return lowest - origin.top
    }

    private drawnWritPlace(
        end: Extract<FlightEnd, { kind: 'seat' | 'offer' }>,
        element: Element
    ): StagePlace | undefined {
        const drawn = end.kind === 'offer' ? this.exactOf(end) : KeptPlaces
        if (!(element instanceof HTMLElement) || !element.matches(drawn)) {
            return undefined
        }
        const { width, turn } = standOf(element)
        return {
            ...this.relative(this.centreOf(visualClientRect(element))),
            size: width,
            lean: turn,
            ...(end.kind === 'offer' ? { source: element } : {})
        }
    }

    private locatePopupRow(
        row: string,
        relative: (point: Point) => Point,
        origin: DOMRect
    ): StagePlace {
        const found = this.table.querySelector(`[data-board-popup] [data-row="${row}"]`)
        const die =
            found?.querySelector('[data-die] svg, [data-dealt-good] svg') ??
            found?.querySelector('[data-die]') ??
            found
        if (!die) {
            return { x: origin.width / 2, y: origin.height / 2, size: StandInSize }
        }
        const rect = visualClientRect(die)
        return {
            ...relative(this.centreOf(rect)),
            size: Math.min(CopyLargest, Math.max(CopySmallest, Math.min(rect.width, rect.height)))
        }
    }

    private exactOf(end: Extract<FlightEnd, { kind: 'seat' | 'offer' }>): string {
        if (end.kind === 'offer') {
            return end.writId ? `[data-writ-offer="${end.writId}"]` : '[data-writ-backs]'
        }
        return `${this.selectorOf(end.part)}, [data-plate-piece], [data-pay-piece]`
    }

    /** The board's scale from its own rectangle: right under CSS zoom, and whatever frames it. */
    private locateOnBoard(
        end: Extract<FlightEnd, { kind: 'board' }>,
        relative: (point: Point) => Point
    ): StagePlace {
        const guild = guildAreaAt(end.point)
        const area = guild ? this.openArea(guild) : null
        if (guild && area) {
            return this.locateInOpenArea(guild, area, end, relative)
        }
        const surface = this.table.querySelector('[data-board-surface]')
        const grown = end.grown && this.table.querySelector(`[data-reeve-stands="${end.grown}"]`)
        if (grown) {
            const line = visualClientRect(grown)
            const { scale } = this.boardFrame(
                surface,
                surface ? visualClientRect(surface) : undefined
            )
            const size = end.rests ? Math.hypot(line.width, line.height) : end.size * scale
            return { ...relative(this.centreOf(line)), size: Math.max(CopySmallest, size) }
        }
        const piece = end.piece ? surface?.querySelector(`[data-motion="${end.piece}"]`) : undefined
        const rect = surface ? visualClientRect(surface) : undefined
        const drawn = this.boardFrame(surface, rect)
        const { scale } = drawn
        const pieceRect = piece ? visualClientRect(piece) : undefined
        const seen = pieceRect && pieceRect.width + pieceRect.height > 0 ? pieceRect : undefined
        const stand = this.standOn(guild)
        const at = standsAt(stand, end.point)
        const onScreen = seen
            ? this.centreOf(seen)
            : rect
              ? { x: rect.left + (at.x - drawn.x) * scale, y: rect.top + (at.y - drawn.y) * scale }
              : end.point
        const drawnHere = end.rests !== undefined || end.hide === true
        const framed = drawnHere ? this.framedView(surface) : this.shownView(surface)
        const kept = framed
            ? {
                  x: Math.min(framed.right, Math.max(framed.left, onScreen.x)),
                  y: Math.min(framed.bottom, Math.max(framed.top, onScreen.y))
              }
            : onScreen
        return {
            ...relative(kept),
            size: Math.max(CopySmallest, end.size * stand.size * scale),
            ...(end.hide && piece && this.isDrawable(piece) ? { source: piece } : {})
        }
    }

    waitingMarker(guild: GuildId, playerId: string): HideableSource | undefined {
        const marker = this.table.querySelector(
            `[data-board-surface] [data-waiting="${guild}:${playerId}"]`
        )
        return this.isDrawable(marker) ? marker : undefined
    }

    private standOn(guild: GuildId | undefined): GuildStand {
        return guild ? this.guildStand(guild) : PrintedStand
    }

    private boardFrame(surface: Element | null, rect: DOMRect | undefined) {
        const { x, y, width } =
            surface instanceof SVGSVGElement && surface.viewBox.baseVal.width > 0
                ? surface.viewBox.baseVal
                : { x: 0, y: 0, width: BoardWidth }
        return { x, y, scale: rect ? rect.width / width : 1 }
    }

    private framedView(surface: Element | null): Edges | undefined {
        const frame = surface?.closest('[data-board-view]') ?? null
        const view = frame?.querySelector('[data-full-screen-ground]') ?? frame
        if (!view) {
            return undefined
        }
        const { left, right, top, bottom } = visualClientRect(view)
        const strip = footCovered(frame) > 0 ? frame?.querySelector('[data-hand-strip]') : undefined
        return {
            left,
            right,
            top,
            bottom: strip ? Math.min(bottom, visualClientRect(strip).top) : bottom
        }
    }

    private shownView(surface: Element | null): Edges | undefined {
        const framed = this.framedView(surface)
        if (!framed) {
            return undefined
        }
        const screen = visualClientRect(this.layer)
        return {
            left: Math.max(framed.left, screen.left),
            right: Math.min(framed.right, screen.right),
            top: Math.max(framed.top, screen.top),
            bottom: Math.min(framed.bottom, screen.bottom)
        }
    }

    private settleOn(
        end: FlightEnd,
        places: () => readonly (Measure | undefined)[]
    ): () => StagePlace {
        const known = this.seen.get(end)
        if (known) {
            return known
        }
        const measure = places().find((found) => found !== undefined)
        let last = measure?.() ?? this.middleOf(this.layer.getBoundingClientRect())
        const follow = () => (last = measure?.() ?? last)
        this.seen.set(end, follow)
        return follow
    }

    readonly followBarrel = (end: BarrelEnd): (() => StagePlace) =>
        this.settleOn(end, () => this.barrelsOf(end))

    private inView(end: FlightEnd): Measure | undefined {
        switch (end.kind) {
            case 'goods-card':
                return this.whileFramed(this.takenGood(end.good))
            case 'tax':
            case 'played': {
                const element =
                    end.kind === 'tax' ? this.taxLine(end.spaceId) : this.playedCard(end)
                const shown =
                    element &&
                    (end.kind === 'tax' ? this.isInItsFrame(element) : this.isOnScreen(element))
                const stands = element && end.kind !== 'tax' ? this.restingPlace(element) : element
                return shown ? () => this.placeOf(stands, this.relative) : undefined
            }
            case 'board':
                return this.isBoardEndInView(end) ? () => this.locate(end) : undefined
            default:
                return () => this.locate(end)
        }
    }

    private isBoardEndInView(end: Extract<FlightEnd, { kind: 'board' }>): boolean {
        const guild = guildAreaAt(end.point)
        if (guild && this.openArea(guild)) {
            return true
        }
        const surface = this.table.querySelector('[data-board-surface]')
        const view = this.shownView(surface)
        const rect = surface ? visualClientRect(surface) : undefined
        if (!view || !rect) {
            return false
        }
        const { x, y, scale } = this.boardFrame(surface, rect)
        const at = standsAt(this.standOn(guild), end.point)
        return this.holds(view, {
            x: rect.left + (at.x - x) * scale,
            y: rect.top + (at.y - y) * scale
        })
    }

    private readonly whileFramed = (element: Element | null): Measure | undefined =>
        element && this.isInItsFrame(element)
            ? () => this.placeOf(element, this.relative)
            : undefined

    /** R-6.2 */
    private placeOfTabs(playerId: string, origin: DOMRect): StagePlace {
        const tabs = [...this.table.querySelectorAll(`[data-stage-tab="${playerId}"]`)]
        const seen = tabs.filter((tab) => this.isInItsFrame(tab))
        const view = this.table.querySelector('[data-board-view]')
        const from = seen.length > 0 || !view ? seen : [view]
        if (from.length === 0) {
            return this.middleOf(origin)
        }
        const middles = from.map((one) => this.centreOf(visualClientRect(one)))
        const mean = (all: readonly number[]) => all.reduce((a, b) => a + b, 0) / all.length
        const at = { x: mean(middles.map(({ x }) => x)), y: mean(middles.map(({ y }) => y)) }
        return { ...this.relative(at), size: StandInSize }
    }

    /** R-1.4.8 */
    private takenGood(good: string): Element | null {
        return this.table.querySelector(`[data-goods-card] [data-taken="${good}"]`)
    }

    private cardBarrel(): Element | null {
        return this.table.querySelector('[data-goods-card] [data-card-barrel]')
    }

    private barrelsOf({ playerId }: BarrelEnd): readonly (Measure | undefined)[] {
        const seat = { kind: 'seat', playerId, part: { part: 'barrel' } } as const
        const place = this.search(seat)
        const panel = place?.closest('[data-open-seat], [data-seat-panel]')
        const inPanel = panel?.querySelector('[data-barrel]') ? place : null
        return [
            this.whileFramed(
                this.table.querySelector(`[data-board-surface] [data-barrel="${playerId}"]`)
            ),
            inPanel ? () => this.placeOf(inPanel, this.relative) : undefined,
            this.whileFramed(this.cardBarrel()),
            () => this.locate(seat)
        ]
    }

    readonly isOnGoodsCard = (end: BarrelEnd): boolean => {
        const barrel = this.cardBarrel()
        const drawn = barrel ? this.placeOf(barrel, this.relative) : undefined
        const { x, y } = this.locate(end)
        return drawn !== undefined && drawn.x === x && drawn.y === y
    }

    private playedCard(end: Extract<FlightEnd, { kind: 'played' }>): Element | null {
        return this.table.querySelector(
            `[data-played-of="${end.playerId}"] [data-played-card="${end.card}"]`
        )
    }

    private restingPlace(card: Element): Element {
        return card.closest('[data-played-place]') ?? card
    }

    /** R-3.12.1 */
    private taxLine(spaceId: string): Element | null {
        return this.table.querySelector(`[data-tax-place="${spaceId}"] > svg:last-child`)
    }

    private placeOf(
        element: Element | null,
        relative: (point: Point) => Point
    ): StagePlace | undefined {
        if (!element?.isConnected) {
            return undefined
        }
        const rect = visualClientRect(element)
        return {
            ...relative(this.centreOf(rect)),
            size: Math.min(CopyLargest, Math.max(CopySmallest, rect.height))
        }
    }

    private middleOf(origin: DOMRect): StagePlace {
        return { x: origin.width / 2, y: origin.height / 2, size: StandInSize }
    }

    private locateInOpenArea(
        guild: GuildId,
        area: Element,
        end: Extract<FlightEnd, { kind: 'board' }>,
        relative: (point: Point) => Point
    ): StagePlace {
        const box = visualClientRect(area)
        const piece = end.piece ? area.querySelector(`[data-motion="${end.piece}"]`) : null
        const pieceRect = piece ? visualClientRect(piece) : undefined
        const seen = pieceRect && pieceRect.width + pieceRect.height > 0 ? pieceRect : undefined
        const onScreen = seen ? this.centreOf(seen) : uprightPoint(guild, end.point, box)
        return {
            ...relative(onScreen),
            size: Math.max(CopySmallest, (end.size * box.height) / GuildAreaWidth),
            ...(end.hide && piece && this.isDrawable(piece) ? { source: piece } : {})
        }
    }

    /** R-5.3 Found once a flight, so its end holds though the list slides in meanwhile. */
    private elementOf(
        end: Extract<FlightEnd, { kind: 'seat' | 'offer' }>,
        flown: FlightEnd = end
    ): Element | null {
        const known = this.found.get(flown)
        if (known?.isConnected) {
            return known
        }
        const element = this.search(end) ?? this.stripOf(end.playerId)
        this.found.set(flown, element)
        return element
    }

    private onTheMat(end: Extract<FlightEnd, { kind: 'seat' }>): Element | null {
        const mat = this.placeOfSeat(`[data-mat-of="${end.playerId}"]`)
        const { part } = end
        if (part.part === 'writs') {
            const place =
                [...(mat?.querySelectorAll('[data-mat-writ]') ?? [])].at(-1) ??
                mat?.querySelector('[data-mat-writs]') ??
                mat?.querySelector('[data-focus]') ??
                this.table.querySelector(`[data-kept-of="${end.playerId}"] [data-kept-slot]`)
            return place && this.isOnScreen(place) ? place : null
        }
        if (part.part !== 'writ') {
            return null
        }
        const pieces = [
            `[data-mat-writ="${part.writId}"]`,
            '[data-writs-fold="folded"], [data-mat-fold="folded"]',
            '[data-focus]'
        ].map((piece) => mat?.querySelector(piece))
        return pieces.find((piece) => piece && this.isOnScreen(piece)) ?? null
    }

    private onThePlate(end: Extract<FlightEnd, { kind: 'seat' }>): Element | null {
        const plate = this.placeOfSeat(`[data-own-plate="${end.playerId}"]`)
        const key = plateKeyOf(end.part)
        // R-4.4-H1 On a phone a tile that pays leaves from the box it stands large in.
        const large = plate && this.table.querySelector(`[data-pay-piece="${key}"]`)
        if (large && this.isOnScreen(large)) {
            return large
        }
        const piece = key
            ? plate?.querySelector(
                  `:is([data-plate-cell="${key}"], [data-plate-holds~="${key}"]) [data-plate-piece]`
              )
            : undefined
        // R-X.2 A vessel an Undo brings back has no cell before the State: it goes to the row's
        // end.
        const place =
            piece ??
            (end.part.part === 'vessel'
                ? [...(plate?.querySelectorAll('[data-plate-piece]') ?? [])].at(-1)
                : undefined)
        return place && this.isOnScreen(place) ? place : null
    }

    readonly isOnPlate = (end: FlightEnd): boolean =>
        end.kind === 'seat' && !!this.elementOf(end)?.closest('[data-own-plate]')

    private search(end: Extract<FlightEnd, { kind: 'seat' | 'offer' }>): Element | null {
        const page = this.table
        if (end.kind === 'seat') {
            const placed = this.onThePlate(end) ?? this.onTheMat(end)
            if (placed) {
                return placed
            }
        }
        if (end.kind === 'offer') {
            const cap = page.querySelector(this.exactOf(end))
            if (cap && this.isOnScreen(cap)) {
                return cap
            }
        }
        const part =
            end.kind === 'offer' ? this.selectorOf({ part: 'writs' }) : this.selectorOf(end.part)
        const section =
            end.kind === 'seat' ? this.sectionOf(end.part) : '[data-seat-section="writs"]'
        const roots = [`[data-open-seat="${end.playerId}"]`, `[data-seat-panel="${end.playerId}"]`]
        for (const root of roots) {
            const seat = this.placeOfSeat(root)
            if (!seat) {
                continue
            }
            const candidates = [part, section, '[data-open-seat-of]'].map((selector) =>
                seat.querySelector(selector)
            )
            const shown = [...candidates, seat].find((one) => one && this.isOnScreen(one))
            if (shown) {
                return shown
            }
        }
        return null
    }

    private stripOf(playerId: string): Element | null {
        const panel = this.placeOfSeat(`[data-seat-panel="${playerId}"]`)
        const strip = ['[data-seat-band]', '[data-seat-score]'].map((part) =>
            panel?.querySelector(part)
        )
        return strip.find((part) => part && this.isOnScreen(part)) ?? null
    }

    private pastTheEdge(playerId: string, origin: DOMRect): StagePlace {
        const panel = this.placeOfSeat(`[data-seat-panel="${playerId}"]`)
        const centre = panel ? this.centreOf(visualClientRect(panel)) : undefined
        const left = centre !== undefined && centre.x < origin.left + origin.width / 2
        const level = centre ? centre.y - origin.top : origin.height / 2
        return {
            x: left ? -StandInSize : origin.width + StandInSize,
            y: Math.min(origin.height, Math.max(0, level)),
            size: StandInSize
        }
    }

    private selectorOf(part: SeatPart): string {
        switch (part.part) {
            case 'good':
                return `[data-supply-good="${part.good}"]`
            case 'barrel':
                return '[data-barrel]'
            case 'pouch':
                return '[data-pouch]'
            case 'shillings':
                return '[data-supply-shillings]'
            case 'markers':
                return '[data-supply-markers]'
            case 'discs':
                return '[data-supply-discs]'
            case 'tile':
                return `[data-supply-tile="${part.tileId}"]`
            case 'vessel':
                return `[data-supply-vessel="${part.vessel}"]`
            case 'writ':
                return `[data-writ-face="${part.writId}"]`
            case 'writs':
                return '[data-writ-count]'
            case 'bead':
                return `[data-supply-bead="${part.value}"]`
            case 'seals':
                return '[data-seals]'
            case 'pawns':
                return '[data-open-seat-of]'
            case 'score':
                return '[data-seat-score]'
            case 'hand':
                return '[data-hand-backs]'
            case 'cards':
                return '[data-seat-section="cards"]'
        }
    }

    private sourceOf(
        end: Extract<FlightEnd, { kind: 'seat' | 'offer' }>,
        element: HTMLElement | SVGElement
    ): Pick<StagePlace, 'source'> {
        if (end.kind !== 'seat' || !element.matches('[data-plate-piece]')) {
            return { source: element }
        }
        if (element.closest('[data-plate-holds]')) {
            return {}
        }
        const last = element.closest('[data-plate-cell][data-plate-count="1"]')
        return end.part.part === 'tile'
            ? { source: element }
            : end.part.part === 'vessel' && this.isDrawable(last)
              ? { source: last }
              : {}
    }

    private isDrawable(element: Element | null): element is HTMLElement | SVGElement {
        return element instanceof HTMLElement || element instanceof SVGElement
    }

    /** Topmost at its centre, unless inert: elementFromPoint never hits an inert element. */
    private isOnScreen(element: Element): boolean {
        if (!this.isInItsFrame(element)) {
            return false
        }
        if (element.closest('[inert]')) {
            return true
        }
        const centre = this.centreOf(visualClientRect(element))
        const hit = element.ownerDocument.elementFromPoint(centre.x, centre.y)
        const seat = element.closest('[data-open-seat], [data-seat-panel]') ?? element
        const root = element.closest('[data-game-ui]')
        return (
            !!hit && (!root || root.contains(hit)) && (seat.contains(hit) || hit.contains(element))
        )
    }

    private isInItsFrame(element: Element): boolean {
        const rect = visualClientRect(element)
        if (rect.width === 0 && rect.height === 0) {
            return false
        }
        const centre = this.centreOf(rect)
        for (let up = element.parentElement; up; up = up.parentElement) {
            const { overflowX, overflowY, display } = getComputedStyle(up)
            if (display === 'none') {
                return false
            }
            const clips = [overflowX, overflowY].some((one) => one !== 'visible')
            if (clips && !this.holds(visualClientRect(up), centre)) {
                return false
            }
        }
        return true
    }

    private sectionOf(part: SeatPart): string {
        switch (part.part) {
            case 'barrel':
                return '[data-seat-section="barrel"]'
            case 'pouch':
                return '[data-seat-section="pouch"]'
            case 'writ':
            case 'writs':
                return '[data-seat-section="writs"]'
            case 'score':
            case 'hand':
                return '[data-open-seat-of]'
            case 'cards':
                return '[data-seat-section="cards"]'
            default:
                return '[data-seat-section="supply"]'
        }
    }

    private centreOf(rect: DOMRect): Point {
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    }

    private holds(rect: Edges, { x, y }: Point): boolean {
        return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
    }
}
