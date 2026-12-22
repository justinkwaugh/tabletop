// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
import { HOUSE_COLORS, MAX_HEIGHT } from '@tabletop/streetcar-suburb'
import type { Raster } from './noise.js'
import { drawGround, drawPrintedBoard } from './ground.js'
import { drawBuilding } from './shops.js'
import { drawHouse } from './houses.js'
import { drawCube, drawDisc, drawStack } from './abstract.js'
import {
    boardLook,
    buildingLook,
    cubeLook,
    DISC_SHADOW,
    discLook,
    stackLook,
    stackShadowLook,
    STACK_VARIANTS,
    HOUSE_STYLES,
    houseLook,
    LOOK_STYLES,
    LOOK_VIEWS,
    lookSheetOf,
    PROJECTIONS
} from '../looks.js'
import { boardView, CELL, PLATE_PLAN } from '../view.js'

// Pixels to a space width: the pieces at 6.25 to a board unit (2.5 times the largest the board fits at), the ground at 4.
export const PIECE_PIXELS = 250
export const BOARD_PIXELS = 160

export type PieceLookDrawing = {
    name: string
    sheet: string
    draw: (supersample?: number) => Raster
}

export function pieceLooks(): PieceLookDrawing[] {
    return LOOK_VIEWS.flatMap((view) => {
        const projection = PROJECTIONS[view]
        const town = lookSheetOf('town', view)
        const abstract = lookSheetOf('abstract', view)
        const look = (name: string, sheet: string, draw: (supersample?: number) => Raster) => ({
            name,
            sheet,
            draw
        })
        return [
            ...HOUSE_COLORS.flatMap((color) => [
                ...Array.from({ length: HOUSE_STYLES }, (_, style) =>
                    [false, true].map((settled) =>
                        look(houseLook(color, style, settled), town, (supersample) =>
                            drawHouse(color, style, settled, projection, PIECE_PIXELS, supersample)
                        )
                    )
                ).flat(),
                ...Array.from({ length: MAX_HEIGHT }, (_, k) =>
                    look(buildingLook(color, k + 1), town, (supersample) =>
                        drawBuilding(color, k + 1, projection, PIECE_PIXELS, supersample)
                    )
                )
            ]),
            look(DISC_SHADOW, abstract, (supersample) =>
                drawDisc(HOUSE_COLORS[0], false, projection, PIECE_PIXELS, supersample, 'shadow')
            ),
            ...HOUSE_COLORS.flatMap((color) => [
                ...[false, true].map((marked) =>
                    look(discLook(color, marked), abstract, (supersample) =>
                        drawDisc(color, marked, projection, PIECE_PIXELS, supersample, 'piece')
                    )
                ),
                ...Array.from({ length: STACK_VARIANTS }, (_, variant) =>
                    Array.from({ length: MAX_HEIGHT }, (_, k) => [
                        look(stackLook(color, k + 1, variant), abstract, (supersample) =>
                            drawStack(
                                color,
                                k + 1,
                                variant,
                                projection,
                                PIECE_PIXELS,
                                supersample,
                                'piece'
                            )
                        ),
                        look(stackShadowLook(color, k + 1, variant), abstract, (supersample) =>
                            drawStack(
                                color,
                                k + 1,
                                variant,
                                projection,
                                PIECE_PIXELS,
                                supersample,
                                'shadow'
                            )
                        ),
                        look(cubeLook(color, variant, k), abstract, (supersample) =>
                            drawCube(color, variant, k, projection, PIECE_PIXELS, supersample)
                        )
                    ]).flat()
                ).flat()
            ])
        ]
    })
}

export function lookSheets(): { name: string; looks: PieceLookDrawing[] }[] {
    const looks = pieceLooks()
    return LOOK_STYLES.flatMap((style) =>
        LOOK_VIEWS.map((view) => {
            const name = lookSheetOf(style, view)
            return { name, looks: looks.filter((look) => look.sheet === name) }
        })
    )
}

export function boardLooks(): { name: string; draw: () => Raster }[] {
    return LOOK_STYLES.flatMap((style) =>
        LOOK_VIEWS.map((view) => ({
            name: boardLook(style, view),
            draw: () => {
                const box = boardView(view === 'top').plateBox
                const region = {
                    x: box.x / CELL,
                    y: box.y / CELL,
                    width: box.width / CELL,
                    height: box.height / CELL
                }
                const draw = style === 'town' ? drawGround : drawPrintedBoard
                return draw(PLATE_PLAN, region, PROJECTIONS[view].depth, BOARD_PIXELS)
            }
        }))
    )
}
