import { Color } from '@tabletop/common'
import type { HorselessGameSession } from '$lib/model/session.svelte.js'

export type Room = {
    wall: string
    /** What is printed on the wall. */
    print: string
    /** Marks what is chosen or can be: gold, except where the wall is gold itself. */
    pick: string
}

const INK = '#141312'
const CREAM = '#fbf9f4'
const GOLD = '#f2c62f'
const SKY = '#6aa5ff'

// The walls of the companies in the box, a shade calmer than their signs.
const WALLS: Partial<Record<Color, string>> = {
    [Color.Blue]: '#4767bd',
    [Color.Red]: '#c5493a',
    [Color.Yellow]: '#eec545',
    [Color.Green]: '#63b461',
    [Color.Purple]: '#8763b2'
}

/** The wall of a table nobody of ours sits at. */
export const PUBLIC_ROOM: Room = { wall: '#c9b48c', print: INK, pick: GOLD }

function channels(hex: string): number[] {
    return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
}

function lightness(hex: string): number {
    const [red, green, blue] = channels(hex).map((part) =>
        part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
    )
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function isGolden(hex: string): boolean {
    const [red, green, blue] = channels(hex)
    return red > 0.8 && green > 0.6 && blue < 0.4
}

/** The wall behind a player's table, in the color they play. */
export function roomOf(colors: HorselessGameSession['colors'], playerId: string): Room {
    const sign = colors.getPlayerBgColorValue(playerId)
    const wall = (colors.colorBlind ? undefined : WALLS[colors.getPlayerColor(playerId)]) ?? sign
    return {
        wall,
        print: lightness(wall) > 0.3 ? INK : CREAM,
        pick: isGolden(wall) ? SKY : GOLD
    }
}
