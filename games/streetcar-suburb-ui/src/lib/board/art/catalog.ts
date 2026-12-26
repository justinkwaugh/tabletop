// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
import { HOUSE_COLORS, MAX_HEIGHT } from '@tabletop/streetcar-suburb'
import type { Raster } from './noise.js'
import { drawGround, drawPrintedBoard } from './ground.js'
import { drawBuilding } from './apartments.js'
import { drawHouse } from './houses.js'
import { drawSign } from './signs.js'
import { drawCube, drawDisc, drawStack } from './abstract.js'
import {
    boardLook,
    buildingLook,
    buildingShadowLook,
    cubeLook,
    DISC_SHADOW,
    discLook,
    stackLook,
    stackShadowLook,
    STACK_VARIANTS,
    houseLook,
    HOUSE_PARTS,
    signLook,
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
            ...Array.from({ length: MAX_HEIGHT }, (_, k) =>
                look(buildingShadowLook(k + 1), town, (supersample) =>
                    drawBuilding(
                        HOUSE_COLORS[0],
                        k + 1,
                        projection,
                        PIECE_PIXELS,
                        supersample,
                        'shadow'
                    )
                )
            ),
            ...HOUSE_COLORS.flatMap((color) => [
                look(signLook(color), town, (supersample) =>
                    drawSign(color, projection, PIECE_PIXELS, supersample)
                ),
                ...HOUSE_PARTS.map((part) =>
                    look(houseLook(color, part), town, (supersample) =>
                        drawHouse(color, part, projection, PIECE_PIXELS, supersample)
                    )
                ),
                ...Array.from({ length: MAX_HEIGHT }, (_, k) =>
                    look(buildingLook(color, k + 1), town, (supersample) =>
                        drawBuilding(color, k + 1, projection, PIECE_PIXELS, supersample, 'piece')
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
