import { tokenSize } from '@tabletop/mexica'
import type { Step, TurnEntry } from './historyEntries.js'

// A cost in action points is shown with their mask.
export type Segment =
    | { kind: 'text'; text: string }
    | { kind: 'player'; playerId: string }
    | { kind: 'cost'; points: number }

const text = (value: string): Segment => ({ kind: 'text', text: value })
const player = (playerId: string): Segment => ({ kind: 'player', playerId })

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
// Actions of one kind one after another read as one: "dug a single and two double canals", and a
// turn as its actions in order: "dug a double canal, built a bridge, then moved for 3".
export function turnSegments(entry: TurnEntry): Segment[] {
    if (entry.steps.length === 0) return [text(' ended the turn')]
    return joined(stepGroups(entry.steps).map(groupSegments), ' ')
}

// The sentence of a turn, its player's name included, in at most `letters` letters: where the whole
// is longer, its last actions, as "… took an action token, then moved for 3".
export function turnEnding(
    entry: TurnEntry,
    letters: number,
    nameOf: (playerId: string) => string
): Segment[] {
    const room = letters - nameOf(entry.playerId).length
    const parts = stepGroups(entry.steps).map(groupSegments)
    let ending = turnSegments(entry)
    while (parts.length > 1 && plain(ending, nameOf, String).length > room) {
        parts.shift()
        ending = joined(parts, ' … ')
    }
    return ending
}

const joined = (parts: readonly Segment[][], opening: string): Segment[] =>
    parts.flatMap((part, index) => [
        text(index === 0 ? opening : index === parts.length - 1 ? ', then ' : ', '),
        ...part
    ])

// Segments as plain words, for a screen reader.
export function plain(
    segments: readonly Segment[],
    nameOf: (playerId: string) => string,
    costText: (points: number) => string = costWords
): string {
    return segments
        .map((segment) =>
            segment.kind === 'text'
                ? segment.text
                : segment.kind === 'player'
                  ? nameOf(segment.playerId)
                  : costText(segment.points)
        )
        .join('')
}

export const costWords = (points: number) => `${points} action ${points === 1 ? 'point' : 'points'}`

// A turn's steps with each run of one kind together. Foundings stand alone: each scores on its
// own, with its visitors.
export function stepGroups(steps: readonly Step[]): Step[][] {
    const groups: Step[][] = []
    for (const step of steps) {
        const last = groups.at(-1)
        if (last !== undefined && last[0].kind === step.kind && step.kind !== 'found') {
            last.push(step)
        } else {
            groups.push([step])
        }
    }
    return groups
}

function groupSegments(group: Step[]): Segment[] {
    const [first] = group
    if (group.length === 1) return stepSegments(first)
    switch (first.kind) {
        case 'canal':
            return [text(`dug ${tally(group.map(canalKind), 'canal')}`)]
        case 'bridge':
            return [text(`built ${COUNTS[group.length] ?? group.length} bridges`)]
        case 'moveBridge':
            return [text(`moved ${COUNTS[group.length] ?? group.length} bridges`)]
        case 'temple':
            return [text(`built ${tally([...group].sort(byLevel).map(templeKind), 'temple')}`)]
        case 'token':
            return [text(`took ${COUNTS[group.length] ?? group.length} action tokens`)]
        default:
            return group.flatMap((step, index) =>
                index === 0 ? stepSegments(step) : [text(', '), ...stepSegments(step)]
            )
    }
}

// A single canal fills one space, a double two.
const canalKind = (step: Step) =>
    step.kind === 'canal' && step.cells.length === 1 ? 'single' : 'double'
const templeKind = (step: Step) => (step.kind === 'temple' ? `level ${step.level}` : '')

const levelOf = (step: Step) => (step.kind === 'temple' ? step.level : 0)
const byLevel = (a: Step, b: Step) => levelOf(a) - levelOf(b)

// Each kind counted, in the order each first comes, sharing the noun: "a single and a double
// canal", "two double canals", "a single and two double canals".
function tally(kinds: readonly string[], noun: string): string {
    const counts = new Map<string, number>()
    for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1)
    const parts = [...counts].map(([kind, count]) =>
        count === 1 ? `a ${kind}` : `${COUNTS[count] ?? count} ${kind}`
    )
    const listed =
        parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
    const last = [...counts.values()].at(-1) ?? 1
    return `${listed} ${noun}${last === 1 ? '' : 's'}`
}

// One action in words.
function stepSegments(step: Step): Segment[] {
    switch (step.kind) {
        case 'move':
            return [
                text(`${step.teleport ? 'teleported' : 'moved'} for `),
                { kind: 'cost', points: step.cost }
            ]
        case 'canal':
            return [text(`dug a ${canalKind(step)} canal`)]
        case 'bridge':
            return [text('built a bridge')]
        case 'moveBridge':
            return [text('moved a bridge')]
        case 'temple':
            return [text(`built a ${templeKind(step)} temple`)]
        case 'token':
            return [text('took an action token')]
        case 'found':
            return [
                text(`founded ${aDistrict(tokenSize(step.tokenId))} (+${step.points}`),
                ...step.visitors.flatMap(({ playerId, points }) => [
                    text(', '),
                    player(playerId),
                    text(` +${points}`)
                ]),
                text(')')
            ]
    }
}

const COUNTS = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

const aDistrict = (size: number) =>
    `${[8, 11, 18].includes(size) ? 'an' : 'a'} ${size}-space district`

// The districts the Emperor withdrew: one size as "two 4-space districts", mixed sizes counted
// first, "four districts, of 3, 4, 4 and 8 spaces".
export function withdrawnText(sizes: readonly number[]): string {
    const sorted = [...sizes].sort((a, b) => a - b)
    const howMany = COUNTS[sorted.length] ?? String(sorted.length)
    const listed = sorted.every((size) => size === sorted[0])
        ? sorted.length === 1
            ? aDistrict(sorted[0])
            : `${howMany} ${sorted[0]}-space districts`
        : `${howMany} districts, of ${sorted.slice(0, -1).join(', ')} and ${sorted.at(-1)} spaces`
    return `The Emperor withdrew ${listed}, which can no longer be founded`
}
