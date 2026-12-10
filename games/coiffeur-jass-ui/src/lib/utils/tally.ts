import type { Tally } from './scoreSheet.js'

export type ScoreStyle = 'tally' | 'numbers'

// A stick, a potato, or a potato struck through by the stick that cancels it.
export type Mark = 'stick' | 'potato' | 'cancelled'

const GroupSize = 5

// The marks a player has on the slate: each stick cancels a potato, those pairs first, then the
// sticks or potatoes left over, in groups of five.
export function tallyMarks({ sticks, potatoes }: Tally): Mark[][] {
    const cancelled = Math.min(sticks, potatoes)
    const marks: Mark[] = [
        ...Array.from({ length: cancelled }, (): Mark => 'cancelled'),
        ...Array.from({ length: sticks - cancelled }, (): Mark => 'stick'),
        ...Array.from({ length: potatoes - cancelled }, (): Mark => 'potato')
    ]
    const groups: Mark[][] = []
    for (let start = 0; start < marks.length; start += GroupSize) {
        groups.push(marks.slice(start, start + GroupSize))
    }
    return groups
}

export function netOf({ sticks, potatoes }: Tally): number {
    return sticks - potatoes
}

export function signed(value: number): string {
    return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0'
}

function count(value: number, one: string, many: string): string {
    return `${value} ${value === 1 ? one : many}`
}

// "Score +2: 3 sticks, 1 potato".
export function tallyText(tally: Tally): string {
    return `Score ${signed(netOf(tally))}: ${count(tally.sticks, 'stick', 'sticks')}, ${count(tally.potatoes, 'potato', 'potatoes')}`
}
