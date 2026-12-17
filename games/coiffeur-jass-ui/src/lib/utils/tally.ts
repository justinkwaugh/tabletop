import type { Tally } from './scoreSheet.js'

// A stick, a potato, or a potato struck through by the stick that cancels it.
export type Mark = 'stick' | 'potato' | 'cancelled'
export type MarkGroup = { mark: Mark; count: number }

// Sticks are chalked in gates of five, the fifth across the other four; rings in threes.
export const GateSize = 5
const GroupSizes: Readonly<Record<Mark, number>> = { stick: GateSize, potato: 3, cancelled: 3 }

// The marks chalked for a tally: each stick cancels a potato, those pairs first, then the sticks or
// potatoes left over.
export function markGroups({ sticks, potatoes }: Tally): MarkGroup[] {
    const cancelled = Math.min(sticks, potatoes)
    return [
        ...grouped('cancelled', cancelled),
        ...grouped('stick', sticks - cancelled),
        ...grouped('potato', potatoes - cancelled)
    ]
}

function grouped(mark: Mark, count: number): MarkGroup[] {
    const size = GroupSizes[mark]
    return Array.from({ length: Math.ceil(count / size) }, (_, index) => ({
        mark,
        count: Math.min(size, count - index * size)
    }))
}

export function netOf({ sticks, potatoes }: Tally): number {
    return sticks - potatoes
}

// What is left once the sticks and potatoes have cancelled.
export function netTally(tally: Tally): Tally {
    const net = netOf(tally)
    return { sticks: Math.max(net, 0), potatoes: Math.max(-net, 0) }
}

export function signed(value: number): string {
    return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0'
}

function counted(value: number, one: string, many: string): string {
    return `${value} ${value === 1 ? one : many}`
}

// "3 sticks, 1 potato".
export function marksText({ sticks, potatoes }: Tally): string {
    return `${counted(sticks, 'stick', 'sticks')}, ${counted(potatoes, 'potato', 'potatoes')}`
}

// "Score +2: 3 sticks, 1 potato".
export function tallyText(tally: Tally): string {
    return `Score ${signed(netOf(tally))}: ${marksText(tally)}`
}

// The shortest beginning of each name that tells it from the others: "A", "B", or "An" and "Al".
export function initials(names: readonly string[]): string[] {
    return names.map((name, at) => {
        const others = names.filter((_, index) => index !== at).map((other) => other.toLowerCase())
        const letters = Array.from(name)
        const length = letters.findIndex((_, index) => {
            const start = letters
                .slice(0, index + 1)
                .join('')
                .toLowerCase()
            return others.every((other) => !other.startsWith(start))
        })
        return length === -1 ? name : letters.slice(0, length + 1).join('')
    })
}
