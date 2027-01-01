import { Good, ProducerKind } from '@tabletop/antiquity'

export const GOOD_NAMES: Record<Good, string> = {
    [Good.Wood]: 'Wood',
    [Good.Stone]: 'Stone',
    [Good.Grain]: 'Grain',
    [Good.Olives]: 'Olives',
    [Good.Sheep]: 'Sheep',
    [Good.Fish]: 'Fish',
    [Good.Wine]: 'Wine',
    [Good.Pearls]: 'Pearls',
    [Good.Dye]: 'Dye',
    [Good.Gold]: 'Gold'
}

const PRODUCER_NAMES: Record<Good, string> = {
    [Good.Wood]: 'Woodcutter',
    [Good.Stone]: 'Stone mine',
    [Good.Grain]: 'Grain farm',
    [Good.Olives]: 'Olive farm',
    [Good.Sheep]: 'Sheep farm',
    [Good.Fish]: 'Fishery',
    [Good.Wine]: 'Vineyard',
    [Good.Pearls]: 'Pearl fishery',
    [Good.Dye]: 'Dye fishery',
    [Good.Gold]: 'Gold mine'
}

export function producerName(good: Good): string {
    return PRODUCER_NAMES[good]
}

export function aProducer(good: Good): string {
    const name = PRODUCER_NAMES[good].toLowerCase()
    return `${'aeiou'.includes(name[0]) ? 'an' : 'a'} ${name}`
}

export const PRODUCER_KIND_WORDS: Record<ProducerKind, { name: string; gist: string }> = {
    [ProducerKind.Woodcutter]: { name: 'Woodcutter', gist: 'Wood, in a forest' },
    [ProducerKind.Farm]: { name: 'Farm', gist: 'Grain, olives, sheep or wine, on grass' },
    [ProducerKind.Mine]: { name: 'Mine', gist: 'Stone or gold, in the mountains' },
    [ProducerKind.Fishery]: { name: 'Fishery', gist: 'Fish, pearls or dye, on the shore' }
}

export const GROUND_NAMES: Record<ProducerKind, string> = {
    [ProducerKind.Woodcutter]: 'forest',
    [ProducerKind.Farm]: 'grass',
    [ProducerKind.Mine]: 'mountain',
    [ProducerKind.Fishery]: 'shore'
}

export function counted(count: number, one: string, many = `${one}s`): string {
    return `${count} ${count === 1 ? one : many}`
}
