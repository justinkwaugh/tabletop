import { HexKind } from '@tabletop/wabash-cannonball'

// Every offset is from the hex's centre, in board units.
export type Box = { x: number; y: number; size: number }
export type Dot = { x: number; y: number; radius: number }
export type LabelBand = { label: string; x: number; y: number; width: number; height: number }

type Rows = { size: number; gap: number; rows: { y: number; count: number }[] }

const DOT_RADIUS = 4.4

enum Layout {
    Plain = 'Plain',
    City = 'City',
    Start = 'Start'
}

function layoutOf(kind: HexKind): Layout {
    switch (kind) {
        case HexKind.Farm:
        case HexKind.Timber:
        case HexKind.Mine:
            return Layout.Plain
        case HexKind.City:
        case HexKind.IndustrialCity:
        case HexKind.Chicago:
            return Layout.City
        case HexKind.StartCity:
            return Layout.Start
    }
}

// Where each hex prints its figures and name; the label positions the map layer draws at.
export const LABELS = {
    plainCost: { y: -9, size: 13 },
    plainLetter: { y: 21, size: 8.5 },
    cityFigures: { y: -10, size: 9 },
    cityName: { y: 1, size: 9.2 },
    startName: { y: -6, size: 9.2 }
}

const BANDS: Record<Layout, LabelBand[]> = {
    [Layout.Plain]: [
        { label: 'cost', x: -6, y: -18, width: 12, height: 13 },
        { label: 'letter', x: -4, y: 17, width: 8, height: 8 }
    ],
    [Layout.City]: [
        { label: 'figures', x: -17, y: -15, width: 34, height: 9 },
        { label: 'name', x: -27, y: -3.5, width: 54, height: 9.5 }
    ],
    [Layout.Start]: [{ label: 'name', x: -27, y: -10.5, width: 54, height: 9.5 }]
}

const DOTS: Record<Layout, Dot> = {
    [Layout.Plain]: { x: 15, y: -13, radius: DOT_RADIUS },
    [Layout.City]: { x: 0, y: -20.5, radius: DOT_RADIUS },
    [Layout.Start]: { x: 15, y: -14, radius: DOT_RADIUS }
}

function rowsFor(layout: Layout, count: number): Rows {
    switch (layout) {
        case Layout.Plain:
            return count <= 3
                ? { size: 11, gap: 2, rows: [{ y: 0.5, count }] }
                : {
                      size: 9,
                      gap: 2,
                      rows: [
                          { y: -3.5, count: 3 },
                          { y: 6.5, count: count - 3 }
                      ]
                  }
        case Layout.City:
            return count <= 3
                ? { size: 10, gap: 1.5, rows: [{ y: 8.5, count }] }
                : {
                      size: 8.5,
                      gap: 1.5,
                      rows: [
                          { y: 7, count: 3 },
                          { y: 16.5, count: count - 3 }
                      ]
                  }
        case Layout.Start:
            return { size: 12, gap: 2, rows: [{ y: 1, count }] }
    }
}

// Railroad cubes: one square per railroad in the hex, in rows centred under its printing.
export function cubeLayout(kind: HexKind, count: number): Box[] {
    const { size, gap, rows } = rowsFor(layoutOf(kind), count)
    return rows.flatMap((row) => {
        const width = row.count * size + (row.count - 1) * gap
        return Array.from({ length: row.count }, (_, index) => ({
            x: -width / 2 + index * (size + gap),
            y: row.y,
            size
        }))
    })
}

export function developmentDot(kind: HexKind): Dot {
    return DOTS[layoutOf(kind)]
}

// The small Wabash tag Fort Wayne carries until the Wabash opens.
export const WABASH_TAG: LabelBand = { label: 'wabash', x: 5, y: -23, width: 11, height: 8 }

export function labelBands(kind: HexKind): LabelBand[] {
    return BANDS[layoutOf(kind)]
}
