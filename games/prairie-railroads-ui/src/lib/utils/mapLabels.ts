import type { BoundingBox, Point } from '@tabletop/common'
import type { PrairieMap } from '@tabletop/prairie-railroads'
import {
    CUBE_RADIUS,
    GRID_BAND,
    KEY_BAND,
    WESTERN_LETTER_HEIGHT,
    boardLayout,
    cityReach,
    type BoardLayout
} from './boardLayout.js'

// Libre Baskerville at 10.5px, measured generously so estimates never undershoot the glyphs: its
// widest names (Ransom, Meade) fill the estimate.
export const NAME_FONT_SIZE = 10.5
const NAME_CHAR_WIDTH = 7.4
const NAME_ASCENT = 10
const NAME_DESCENT = 3
const LABEL_GAP = 2

// Tried in order: centred above and below, then right and left, then the corners, each
// further out until one is clear.
const DISTANCES = [3, 7, 12, 18, 26]

export type Segment = readonly [Point, Point]

// Where a name's text starts: its left end on the baseline.
export type MapLabel = Point

function square(centre: Point, half: number): BoundingBox {
    return { x: centre.x - half, y: centre.y - half, width: half * 2, height: half * 2 }
}

export function nameBox(name: string, label: MapLabel): BoundingBox {
    return {
        x: label.x,
        y: label.y - NAME_ASCENT,
        width: name.length * NAME_CHAR_WIDTH,
        height: NAME_ASCENT + NAME_DESCENT
    }
}

// Liang-Barsky clipping: the segment touches the box if any part survives the clip.
export function segmentCrossesBox([from, to]: Segment, box: BoundingBox, gap = 0): boolean {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const edges: [number, number][] = [
        [-dx, from.x - (box.x - gap)],
        [dx, box.x + box.width + gap - from.x],
        [-dy, from.y - (box.y - gap)],
        [dy, box.y + box.height + gap - from.y]
    ]
    let enter = 0
    let exit = 1
    for (const [direction, distance] of edges) {
        if (direction === 0) {
            if (distance < 0) {
                return false
            }
            continue
        }
        const t = distance / direction
        if (direction < 0) {
            enter = Math.max(enter, t)
        } else {
            exit = Math.min(exit, t)
        }
        if (enter > exit) {
            return false
        }
    }
    return true
}

export function boxesOverlap(a: BoundingBox, b: BoundingBox, gap = 0): boolean {
    return (
        a.x < b.x + b.width + gap &&
        b.x < a.x + a.width + gap &&
        a.y < b.y + b.height + gap &&
        b.y < a.y + a.height + gap
    )
}

// Name placement for one map, worked out once from its static data.
export class MapLabels {
    readonly trackSegments: readonly Segment[]
    readonly cityLabels: Readonly<Record<string, MapLabel>>

    constructor(
        private readonly map: PrairieMap,
        private readonly layout: BoardLayout
    ) {
        this.trackSegments = [
            ...map.links.map((trackLink): Segment => {
                const placed = layout.links[trackLink.id]
                return [placed.from, placed.to]
            }),
            ...layout.westernBoxes.map((box): Segment => [
                { x: box.x + box.width, y: box.y + box.height / 2 },
                box.leaderTo
            ])
        ]
        this.cityLabels = this.placeLabels()
    }

    cityIconBox(cityId: string): BoundingBox {
        return square(this.layout.cities[cityId], cityReach(this.map.city(cityId)))
    }

    cubeBox(linkId: string): BoundingBox {
        return square(this.layout.links[linkId].cube, CUBE_RADIUS + 1)
    }

    private furniture(): BoundingBox[] {
        return [
            ...this.map.cities.map((city) => this.cityIconBox(city.id)),
            ...this.map.links.map((trackLink) => this.cubeBox(trackLink.id)),
            ...this.layout.westernBoxes.flatMap((box) => [
                box,
                { ...box, y: box.y - WESTERN_LETTER_HEIGHT, height: WESTERN_LETTER_HEIGHT }
            ]),
            ...Object.values(this.layout.incomeChips),
            ...Object.values(this.layout.costChips)
        ]
    }

    private insideBoard(box: BoundingBox): boolean {
        return (
            box.x >= 2 &&
            box.y >= GRID_BAND - 4 &&
            box.x + box.width <= this.layout.landWidth - GRID_BAND &&
            box.y + box.height <= this.layout.height - KEY_BAND
        )
    }

    private candidates(cityId: string, name: string): MapLabel[] {
        const centre = this.layout.cities[cityId]
        const reach = cityReach(this.map.city(cityId))
        const width = name.length * NAME_CHAR_WIDTH
        return DISTANCES.flatMap((distance) => {
            const near = reach + distance
            const above = centre.y - near - NAME_DESCENT
            const below = centre.y + near + NAME_ASCENT
            const middle = centre.y + NAME_ASCENT / 2 - 1
            return [
                { x: centre.x - width / 2, y: above },
                { x: centre.x - width / 2, y: below },
                { x: centre.x + near, y: middle },
                { x: centre.x - near - width, y: middle },
                { x: centre.x + reach * 0.7, y: above },
                { x: centre.x - reach * 0.7 - width, y: above },
                { x: centre.x + reach * 0.7, y: below },
                { x: centre.x - reach * 0.7 - width, y: below }
            ]
        })
    }

    private placeLabels(): Record<string, MapLabel> {
        const furniture = this.furniture()
        const placed: BoundingBox[] = []
        const labels: Record<string, MapLabel> = {}
        for (const city of this.map.cities) {
            const options = this.candidates(city.id, city.name)
            const clear = (label: MapLabel) => {
                const box = nameBox(city.name, label)
                return (
                    this.insideBoard(box) &&
                    !furniture.some((other) => boxesOverlap(box, other, LABEL_GAP)) &&
                    !placed.some((other) => boxesOverlap(box, other, LABEL_GAP)) &&
                    !this.trackSegments.some((segment) =>
                        segmentCrossesBox(segment, box, LABEL_GAP)
                    )
                )
            }
            const label = options.find(clear) ?? options[0]
            labels[city.id] = label
            placed.push(nameBox(city.name, label))
        }
        return labels
    }
}

const cache = new Map<PrairieMap, MapLabels>()

export function mapLabels(map: PrairieMap): MapLabels {
    let labels = cache.get(map)
    if (!labels) {
        labels = new MapLabels(map, boardLayout(map))
        cache.set(map, labels)
    }
    return labels
}
