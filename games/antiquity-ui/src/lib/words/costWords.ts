import type { Cost, Shortfall } from '@tabletop/antiquity'

export function kindsAsked({ food, luxury, varied }: Cost): string[] {
    const words = (count: number | undefined, one: string, many: string) => {
        if (!count) return []
        if (count === 1) return [`1 ${one}`]
        return [varied ? `${count} different ${many}` : `${count} ${many}`]
    }
    return [...words(food, 'food', 'foods'), ...words(luxury, 'luxury', 'luxuries')]
}

export function allMustDiffer({ food = 0, luxury = 0, varied = false }: Cost): boolean {
    return varied && Math.max(food, luxury) > 1
}

export function missingWords(short: Shortfall): string[] {
    const { wood, stone, food, luxury } = short
    return [
        ...(wood ? [`${wood} wood`] : []),
        ...(stone ? [`${stone} stone`] : []),
        ...(food ? [`${food} food`] : []),
        ...(luxury ? [luxury === 1 ? '1 luxury' : `${luxury} luxuries`] : [])
    ]
}
