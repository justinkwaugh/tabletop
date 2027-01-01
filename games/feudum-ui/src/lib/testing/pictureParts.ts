import type { Good, SpaceId } from '@tabletop/feudum'
import type { Looker } from '$lib/model/perspective.js'
import type { ActionPicture, Part } from '$lib/model/rowParts.js'

export const Actor: Looker = { viewerId: 'p1' }
export const Other: Looker = { viewerId: 'p3' }
export const Watcher: Looker = { viewerId: undefined }
export const Host: Looker = { viewerId: 'p3', hostView: true }

export const one = (change?: 'gained' | 'spent', count = 1) => ({
    count,
    ...(change ? { change } : {})
})
export const Arrow: Part = { kind: 'arrow' }
export const Nothing: Part = { kind: 'none' }

export const at = (spaceId: SpaceId): Part => ({ kind: 'space', spaceId })
export const seat = (playerId: string): Part => ({ kind: 'seat', playerId })
export const vp = (points: number): Part => ({ kind: 'vp', vp: points })
export const good = (name: Good, tally = one('gained')): Part => ({
    kind: 'good',
    good: name,
    tally
})
export const shillings = (change: 'gained' | 'spent', count: number): Part => ({
    kind: 'shillings',
    tally: one(change, count)
})

export function partsOf(picture: ActionPicture | undefined): Part[] {
    return picture ? [...(picture.card ? [picture.card] : []), ...picture.rows.flat()] : []
}

function numbersOf(part: Part): number[] {
    const tally = 'tally' in part && part.tally ? [part.tally.count] : []
    switch (part.kind) {
        case 'vp':
        case 'score':
            return [Math.abs(part.vp)]
        case 'bead':
            return [...tally, ...(part.value === undefined ? [] : [part.value])]
        case 'guild':
            return part.number === undefined ? [] : [part.number]
        case 'tally':
            return [part.attack, part.defence]
        case 'bars':
            return [part.finished]
        case 'laurel':
            return [part.score]
        case 'barrel':
            return [...tally, ...(part.held === undefined ? [] : [part.held])]
        case 'under-deck':
            return [part.count]
        default:
            return tally
    }
}

export function numbersIn(picture: ActionPicture | undefined): number[] {
    return partsOf(picture).flatMap(numbersOf)
}

/** The row draws what these numbers add up to, or the place itself. */
const LeftToTheName: readonly RegExp[] = [
    / · filled [^·]*on the market/g,
    /: filled [^·]*on the market/g,
    /: moved [^·]*/g,
    / \(\d+s\)/g,
    /\d+ rows?, (?=\d+ columns?, counting columns)/g,
    /, \d+ columns?(?=, counting rows)/g,
    /\b0 (?:rows?|columns?|food|chicken beads)\b/g,
    /\b0s?\b/g,
    /\d+ completions?/g,
    /for chicken \d+/g,
    /took \d+ markers?/g,
    /charity \d+s/g,
    /general supply \d+s/g,
    /\d+ stays/g,
    /to keep \d+/g,
    /Mandate \d+/g,
    / \(\+\d+ attack\)/g
]

export function numbersSaid(sentence: string): number[] {
    const kept = LeftToTheName.reduce((said, fact) => said.replace(fact, ''), sentence)
    return (kept.match(/\d+/g) ?? []).map(Number)
}

export function numbersMissing(said: readonly number[], shown: readonly number[]): number[] {
    const left = [...shown]
    return said.filter((number) => {
        const found = left.indexOf(number)
        if (found >= 0) {
            left.splice(found, 1)
        }
        return found < 0
    })
}
