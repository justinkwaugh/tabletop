import type { BoundingBox, Point } from '@tabletop/common'
import type { HydratedFeudumGameState, SpaceId } from '@tabletop/feudum'
import { MapArea } from '$lib/utils/boardGeometry.js'
import { isFightTab } from './boardChrome.js'
import { isPiece, type BoardOffer, type BoardTarget } from './boardOffer.js'
import { sizeOf } from './chipSize.js'
import { ChipMargin, unionOfBoxes, type PackedRoom } from './packedChips.js'
import {
    chipLayout,
    mapChips,
    placedBoxes,
    standingBoxes,
    standingRings,
    type PlacedChip
} from './spaceChips.js'
import { meets } from './boxes.js'

const TabGap = 10

export interface Taken {
    readonly boxes: readonly BoundingBox[]
    readonly framed: readonly BoundingBox[]
}

const Nothing: Taken = { boxes: [], framed: [] }

const onMap = (box: BoundingBox): boolean =>
    box.x >= MapArea.x &&
    box.y >= MapArea.y &&
    box.x + box.width <= MapArea.x + MapArea.width &&
    box.y + box.height <= MapArea.y + MapArea.height

function severalTabs(
    state: HydratedFeudumGameState,
    offer: BoardOffer
): readonly [SpaceId, readonly PlacedChip[]] | undefined {
    const [group, ...others] = mapChips(state, offer)
    const tabs = group?.[1] ?? []
    const alone = others.length === 0 && tabs.length > 1
    return alone && tabs.every(({ chip }) => isFightTab(chip)) ? group : undefined
}

function packedAt(
    offer: BoardOffer,
    tabs: readonly PlacedChip[],
    places: readonly Point[],
    window: BoundingBox
): BoardOffer {
    const at = tabs.map(({ target }, index): [BoardTarget, Point] => [target, places[index]])
    return { ...offer, packed: { window, places: new Map(at) } }
}

function windowOf(
    framed: BoundingBox,
    drawn: readonly BoundingBox[],
    { width: across, height: down, corner }: PackedRoom
): BoundingBox | undefined {
    const width = across - 2 * ChipMargin
    const height = down - 2 * ChipMargin
    if (framed.width > width || framed.height > height) {
        return undefined
    }
    if (!corner) {
        return framed
    }
    return [framed.x + framed.width - width, framed.x]
        .map((x) => ({ x, y: framed.y, width, height }))
        .find((window) => {
            const controls = { ...corner, x: window.x, y: window.y + height - corner.height }
            return !drawn.some((box) => meets(box, controls))
        })
}

/** A narrow view held sideways holds two tabs across and no column of three. */
export function tabsRoundFight(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    tally: Taken = Nothing
): BoardOffer {
    const [spaceId, tabs] = severalTabs(state, offer) ?? []
    const room = tabs && sizeOf(tabs[0].chip).room
    if (!spaceId || !tabs || !room) {
        return offer
    }
    const pieces = [...standingRings(state, offer, spaceId)].flatMap(([target, ring]) =>
        isPiece(target) ? [ring] : []
    )
    const stands = [...pieces, ...standingBoxes(state, offer, spaceId)]
    const layouts = tabs.map(({ chip }) => chipLayout(chip))
    const width = Math.max(...layouts.map((tab) => tab.width))
    const height = Math.max(...layouts.map((tab) => tab.height))
    const fight = unionOfBoxes(stands)
    const [card] = tally.boxes
    const over = fight.y - TabGap - height
    const down = (from: number) => tabs.map((_, index) => from + index * (height + TabGap))
    for (const side of [1, -1]) {
        const beside = side === 1 ? fight.x + fight.width + TabGap : fight.x - TabGap - width
        const outer = !card
            ? beside
            : side === 1
              ? Math.max(beside, card.x + card.width - width)
              : Math.min(beside, card.x)
        const inner = outer - side * (width + TabGap)
        const places = [
            ...[inner, outer].toSorted((a, b) => a - b).map((x) => ({ x, y: over })),
            ...down(fight.y).map((y) => ({ x: outer, y })),
            ...down(fight.y + fight.height + TabGap).map((y) => ({ x: inner, y }))
        ]
            .map((at) => ({ ...at, width, height }))
            .filter(
                (box) => onMap(box) && ![...stands, ...tally.boxes].some((one) => meets(box, one))
            )
            .slice(0, tabs.length)
        const framed = unionOfBoxes([...places, ...stands, ...tally.framed])
        const window =
            places.length === tabs.length &&
            windowOf(framed, [...places, ...stands, ...tally.boxes], room)
        if (window) {
            const middles = places.map(({ x, y }) => ({ x: x + width / 2, y: y + height / 2 }))
            return packedAt(offer, tabs, middles, window)
        }
    }
    return offer
}

export function tabsTowardsTally(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    tally: Taken
): BoardOffer {
    const [spaceId, tabs] = severalTabs(state, offer) ?? []
    const across = tabs && sizeOf(tabs[0].chip).across
    if (!spaceId || !tabs || !across) {
        return offer
    }
    const boxes = placedBoxes(offer, tabs)
    const column = unionOfBoxes(boxes)
    const fight = unionOfBoxes([...standingBoxes(state, offer, spaceId), ...tally.boxes])
    const most = Math.max(across, fight.width)
    const first = fight.x + fight.width - most
    const last = fight.x + most - column.width
    const by = Math.max(first, Math.min(column.x, last)) - column.x
    const moved = boxes.map((box) => ({ ...box, x: box.x + by }))
    const clear = !moved.some((box) => tally.boxes.some((one) => meets(box, one)))
    return by !== 0 && clear && moved.every(onMap)
        ? packedAt(
              offer,
              tabs,
              tabs.map(({ at }) => ({ x: at.x + by, y: at.y })),
              unionOfBoxes(moved)
          )
        : offer
}
