// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
import { HOUSE_COLORS, MAX_HEIGHT, type HouseColor } from '@tabletop/streetcar-suburb'
import type { Raster } from './noise.js'
import { drawGround, drawPrintedBoard } from './ground.js'
import { drawHouse } from './houses.js'
import { drawCyclist, drawStreetcar } from './riders.js'
import { drawSign } from './signs.js'
import { drawLowTower, LOW_TOWERS } from './lowTowers.js'
import { drawTower, type TowerPart } from './towers.js'
import { drawPuff } from './dust.js'
import { drawCube, drawDisc, drawPyramid, drawLoneCube, drawStack } from './abstract.js'
import {
    boardLook,
    buildingLook,
    buildingShadowLook,
    cubeLook,
    cyclistLook,
    DISC_SHADOW,
    discLook,
    stackLook,
    stackShadowLook,
    STACK_VARIANTS,
    houseLook,
    HEADINGS,
    HOUSE_PARTS,
    pedalSteps,
    signLook,
    bareSignLook,
    SIGN_SHADOW,
    puffLook,
    PUFFS,
    storeyLook,
    roofLook,
    bedLook,
    streetcarLook,
    LOOK_STYLES,
    LOOK_VIEWS,
    lookSheetOf,
    PROJECTIONS,
    PYRAMID_COUNTS,
    PYRAMID_LEANS,
    pyramidLook,
    pyramidShadowLook,
    pyramidTopLook,
    pyramidToppleLook,
    TOPPLE_TILTS
} from '../looks.js'
import { pyramidCubes } from '../pyramid.js'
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
        const tower = (name: string, color: HouseColor, part: TowerPart) =>
            look(name, town, (supersample) =>
                LOW_TOWERS !== undefined && 'height' in part
                    ? drawLowTower(LOW_TOWERS, color, part, projection, PIECE_PIXELS, supersample)
                    : drawTower(color, part, projection, PIECE_PIXELS, supersample)
            )
        return [
            ...Array.from({ length: HEADINGS }, (_, heading) => [
                look(streetcarLook(heading), town, (supersample) =>
                    drawStreetcar(heading, projection, PIECE_PIXELS, supersample)
                ),
                ...Array.from({ length: pedalSteps(heading) }, (_, step) =>
                    look(cyclistLook(heading, step), town, (supersample) =>
                        drawCyclist(heading, step, projection, PIECE_PIXELS, supersample)
                    )
                )
            ]).flat(),
            ...Array.from({ length: PUFFS }, (_, puff) =>
                look(puffLook(puff), town, (supersample) =>
                    drawPuff(puff, projection, PIECE_PIXELS, supersample)
                )
            ),
            look(SIGN_SHADOW, town, (supersample) =>
                drawSign(HOUSE_COLORS[0], 'shadow', projection, PIECE_PIXELS, supersample)
            ),
            ...Array.from({ length: MAX_HEIGHT }, (_, k) =>
                tower(buildingShadowLook(k + 1), HOUSE_COLORS[0], { kind: 'shadow', height: k + 1 })
            ),
            ...HOUSE_COLORS.flatMap((color) => [
                look(signLook(color), town, (supersample) =>
                    drawSign(color, 'standing', projection, PIECE_PIXELS, supersample)
                ),
                look(bareSignLook(color), town, (supersample) =>
                    drawSign(color, 'bare', projection, PIECE_PIXELS, supersample)
                ),
                ...HOUSE_PARTS.map((part) =>
                    look(houseLook(color, part), town, (supersample) =>
                        drawHouse(color, part, projection, PIECE_PIXELS, supersample)
                    )
                ),
                ...Array.from({ length: MAX_HEIGHT }, (_, k) =>
                    tower(buildingLook(color, k + 1), color, { kind: 'tower', height: k + 1 })
                ),
                ...[0, 1].map((level) =>
                    tower(storeyLook(color, level), color, { kind: 'storey', level })
                ),
                tower(roofLook(color), color, { kind: 'roof' }),
                ...Array.from({ length: MAX_HEIGHT }, (_, index) =>
                    tower(bedLook(color, index), color, { kind: 'bed', index })
                )
            ]),
            look(DISC_SHADOW, abstract, (supersample) =>
                drawDisc(HOUSE_COLORS[0], false, projection, PIECE_PIXELS, supersample, 'shadow')
            ),
            ...PYRAMID_LEANS.flatMap((variant) =>
                PYRAMID_COUNTS.map((count) =>
                    look(pyramidShadowLook(variant, count), abstract, (supersample) =>
                        drawPyramid(
                            HOUSE_COLORS[0],
                            variant,
                            count,
                            projection,
                            PIECE_PIXELS,
                            supersample,
                            'shadow'
                        )
                    )
                )
            ),
            ...HOUSE_COLORS.flatMap((color) => [
                ...PYRAMID_LEANS.flatMap((variant) => [
                    ...PYRAMID_COUNTS.map((count) =>
                        look(pyramidLook(color, variant, count), abstract, (supersample) =>
                            drawPyramid(
                                color,
                                variant,
                                count,
                                projection,
                                PIECE_PIXELS,
                                supersample,
                                'piece'
                            )
                        )
                    ),
                    look(pyramidTopLook(color, variant), abstract, (supersample) =>
                        drawLoneCube(
                            color,
                            pyramidCubes(variant).top.yaw,
                            0,
                            projection,
                            PIECE_PIXELS,
                            supersample
                        )
                    )
                ]),
                ...TOPPLE_TILTS.map((tilt, step) =>
                    look(pyramidToppleLook(color, step), abstract, (supersample) =>
                        drawLoneCube(
                            color,
                            pyramidCubes(0).left.yaw,
                            tilt,
                            projection,
                            PIECE_PIXELS,
                            supersample
                        )
                    )
                ),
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
