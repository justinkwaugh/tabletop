import { Color } from '@tabletop/common'
import type { PyramidColor } from './pyramid.js'

type Tone = { light: string; deep?: string }

// What the turns since yours did, in each colour's plastic lit up to read on the cloth; black's is
// pale, as black would not show. Deep for a mark lying on a card: most of the deck's art is pale or
// yellow, where the light tones vanish. The yellows have none, as a deep yellow reads as red or
// green. The colorblind palette's are spaced to be told apart with red or green unseen.
const TONES: Record<PyramidColor, Tone> = {
    [Color.Red]: { light: '#ff5446', deep: '#c0150f' },
    [Color.Yellow]: { light: '#ffd83a' },
    [Color.Green]: { light: '#45d86a', deep: '#11803a' },
    [Color.Blue]: { light: '#6f7dff', deep: '#2a36d0' },
    [Color.Purple]: { light: '#c47cff', deep: '#7a22c0' },
    [Color.Black]: { light: '#c9c9d6', deep: '#24242c' },
    vermilion: { light: '#ff9a4d', deep: '#c25400' },
    lemon: { light: '#f7ea45' },
    teal: { light: '#1dcd98', deep: '#00523c' },
    azure: { light: '#42a7f0', deep: '#004170' },
    rose: { light: '#e755a8', deep: '#c24791' }
}

// A recent mark's line, and its edge where that is not the usual white: a line still bright on a
// card is edged in black, which alone parts it from the art.
export function recentTone(color: PyramidColor, onCard = false): { line: string; edge?: string } {
    const { light, deep } = TONES[color]
    if (!onCard) return { line: light }
    return deep ? { line: deep } : { line: light, edge: 'rgb(0 0 0 / 0.75)' }
}
