// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
import { HOUSE_COLORS, MAX_HEIGHT } from '@tabletop/streetcar-suburb'
import type { Raster } from './noise.js'
import { drawBuilding, drawGround, drawHouse } from './town.js'
import {
    boardLook,
    buildingLook,
    HOUSE_STYLES,
    houseLook,
    LOOK_VIEWS,
    PROJECTIONS,
    type LookView
} from '../looks.js'
import { boardView, CELL, PLATE_PLAN } from '../view.js'

// Pixels to a space width: the pieces at 6.25 to a board unit (2.5 times the largest the board fits at), the ground at 4.
export const PIECE_PIXELS = 250
export const BOARD_PIXELS = 160

export type PieceLookDrawing = {
    name: string
    sheet: LookView
    draw: (supersample?: number) => Raster
}

export function pieceLooks(): PieceLookDrawing[] {
    return LOOK_VIEWS.flatMap((view) => {
        const projection = PROJECTIONS[view]
        return HOUSE_COLORS.flatMap((color) => [
            ...Array.from({ length: HOUSE_STYLES }, (_, style) =>
                [false, true].map((settled) => ({
                    name: houseLook(color, style, settled),
                    sheet: view,
                    draw: (supersample?: number) =>
                        drawHouse(color, style, settled, projection, PIECE_PIXELS, supersample)
                }))
            ).flat(),
            ...Array.from({ length: MAX_HEIGHT }, (_, k) => ({
                name: buildingLook(color, k + 1),
                sheet: view,
                draw: (supersample?: number) =>
                    drawBuilding(color, k + 1, projection, PIECE_PIXELS, supersample)
            }))
        ])
    })
}

export function lookSheets(): { name: string; looks: PieceLookDrawing[] }[] {
    const looks = pieceLooks()
    return LOOK_VIEWS.map((view) => ({
        name: view,
        looks: looks.filter((look) => look.sheet === view)
    }))
}

export function boardLooks(): { name: string; draw: () => Raster }[] {
    return LOOK_VIEWS.map((view) => ({
        name: boardLook(view),
        draw: () => {
            const shown = boardView(view === 'top')
            const box = shown.plateBox
            return drawGround(
                PLATE_PLAN,
                {
                    x: box.x / CELL,
                    y: box.y / CELL,
                    width: box.width / CELL,
                    height: box.height / CELL
                },
                PROJECTIONS[view].depth,
                BOARD_PIXELS
            )
        }
    }))
}
