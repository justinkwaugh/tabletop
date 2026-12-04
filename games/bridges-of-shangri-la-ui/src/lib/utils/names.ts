import { Discipline } from '@tabletop/bridges-of-shangri-la'

export const DisciplineNames: Record<Discipline, string> = {
    [Discipline.Book]: 'Book',
    [Discipline.Mask]: 'Mask',
    [Discipline.Claw]: 'Claw',
    [Discipline.Eye]: 'Eye',
    [Discipline.Mushroom]: 'Mushroom',
    [Discipline.Candle]: 'Candle',
    [Discipline.Moon]: 'Moon'
}

export function plural(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? '' : 's'}`
}
