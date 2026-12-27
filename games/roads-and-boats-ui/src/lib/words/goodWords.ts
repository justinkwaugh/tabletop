import { Good, countIn, type Goods } from '@tabletop/roads-and-boats'

const NAMES: Record<Good, readonly [one: string, many: string]> = {
    [Good.Trunks]: ['trunk', 'trunks'],
    [Good.Boards]: ['board', 'boards'],
    [Good.Stone]: ['stone', 'stone'],
    [Good.Clay]: ['clay', 'clay'],
    [Good.Fuel]: ['fuel', 'fuel'],
    [Good.Paper]: ['paper', 'paper'],
    [Good.Gold]: ['gold', 'gold'],
    [Good.Iron]: ['iron', 'iron'],
    [Good.Coins]: ['coin', 'coins'],
    [Good.Stock]: ['stock', 'stock'],
    [Good.Goose]: ['goose', 'geese'],
    [Good.Marble]: ['marble', 'marble'],
    [Good.Pearl]: ['pearl', 'pearls'],
    [Good.Bomb]: ['bomb', 'bombs'],
    [Good.Manager]: ['manager', 'managers'],
    [Good.Carving]: ['wood carving', 'wood carvings'],
    [Good.Ring]: ['ring', 'rings'],
    [Good.Sketch]: ['sketch', 'sketches'],
    [Good.Pottery]: ['pottery', 'pottery'],
    [Good.Statue]: ['statue', 'statues']
}

export function goodName(good: Good, count = 1): string {
    return NAMES[good][count === 1 ? 0 : 1]
}

export function countedGood(good: Good, count: number): string {
    return `${count} ${goodName(good, count)}`
}

export function goodsWords(goods: Goods): string {
    return joined(goods.map(({ good, count }) => countedGood(good, count)))
}

export function joined(words: readonly string[]): string {
    if (words.length < 2) return words.join('')
    return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

export function oreWords(goods: Goods): string {
    const gold = countIn(goods, Good.Gold)
    const iron = countIn(goods, Good.Iron)
    return gold + iron === 0 ? 'Empty' : `${gold} gold and ${iron} iron left`
}
