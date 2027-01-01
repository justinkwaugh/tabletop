import type { BoardChip } from './boardOffer.js'
import { CostTabHeight } from './costTab.js'
import type { PackedRoom, ViewRoom } from './packedChips.js'

/** In the chip's own units. */
export const ChipHeight = 34
/** In chip units. */
export const DeclineRadius = 15
export const DeclineGap = 5
/** On screen, whatever the board's zoom. */
export const ChipPixels = { desk: 30, phone: 44 } as const
/** In board units. */
export const WayPictureSizes = { desk: 44, phone: 58 } as const
export const HaulPixels = { desk: 40, phone: 34 } as const
/** The least a finger needs. */
export const PressPixels = 44
export function crossPixels(chip: number): number {
    return (2 * DeclineRadius * chip) / ChipHeight
}

/** In px. */
export const PhoneAcross = 300

export interface ChipSize {
    /** Board units for one of the chip's own units. */
    readonly unit: number
    /** Board units for one px on screen. */
    readonly pixel: number
    /** In board units. */
    readonly press: number
    /** In board units. */
    readonly across?: number
    readonly low?: true
    /** In board units. */
    readonly widest?: number
    /** In chip units. */
    readonly gap?: number
    readonly fanned?: true
    readonly room?: PackedRoom
}

export interface ChipSizes {
    readonly pressed: ChipSize
    readonly told: ChipSize
    readonly costTab: ChipSize
    readonly haul: Readonly<Record<'farm' | 'farmer', ChipSize>>
}

function sizeAt(pixels: number, scale: number): ChipSize {
    return {
        unit: pixels / (ChipHeight * scale),
        pixel: 1 / scale,
        press: PressPixels / (2 * scale)
    }
}

/** In px. */
const PackedStep = 4

export function chipSizesAt(
    scale: number,
    phone: boolean,
    sideways = false,
    room?: ViewRoom
): ChipSizes {
    const told = sizeAt(ChipPixels.desk, scale)
    const costTab = sizeAt(CostTabHeight, scale)
    if (!phone) {
        const farm = sizeAt(HaulPixels.desk, scale)
        return { pressed: told, told, costTab, haul: { farm, farmer: told } }
    }
    const held = {
        across: PhoneAcross / scale,
        ...(sideways ? { low: true as const } : {}),
        ...(room
            ? {
                  room: {
                      width: room.width / scale,
                      height: room.height / scale,
                      step: PackedStep / scale,
                      ...(room.part ? { part: true as const } : {}),
                      ...(room.at ? { at: room.at } : {}),
                      ...(room.corner
                          ? {
                                corner: {
                                    width: room.corner.width / scale,
                                    height: room.corner.height / scale
                                }
                            }
                          : {})
                  }
              }
            : {})
    }
    return {
        pressed: { ...sizeAt(ChipPixels.phone, scale), ...held },
        told,
        costTab: { ...costTab, ...held },
        haul: {
            farm: { ...sizeAt(HaulPixels.phone, scale), fanned: true },
            farmer: { ...told, fanned: true }
        }
    }
}

/** A desk's chip unit is a board unit: what a board not yet measured takes. */
export const PlainScale = ChipPixels.desk / ChipHeight
export const PlainSizes = chipSizesAt(PlainScale, false)

export function tabSizeOf(pressed: ChipSize): ChipSize {
    return pressed.low
        ? { ...pressed, unit: (pressed.unit * ChipPixels.desk) / ChipPixels.phone }
        : pressed
}

export function sizeOf(chip: Pick<BoardChip, 'size'>): ChipSize {
    return chip.size ?? PlainSizes.pressed
}

export function sized(chip: BoardChip, size: ChipSize): BoardChip {
    return { ...chip, size }
}

/** In board units. */
export function crossRoomOf({ unit }: ChipSize): number {
    return (DeclineGap + 2 * DeclineRadius) * unit
}
