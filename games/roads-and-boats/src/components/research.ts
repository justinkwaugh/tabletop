import { Good, type Goods } from './goods.js'

export enum Subject {
    Trucks = 'trucks',
    Rowboats = 'rowboats',
    Steamers = 'steamers',
    OilRigs = 'oilRigs',
    SpecializedMines = 'specializedMines',
    BigMines = 'bigMines',
    NewShafts = 'newShafts',
    Fundamental = 'fundamental'
}

export const SUBJECTS: readonly Subject[] = Object.values(Subject)

export const SUBJECT_NAMES: Record<Subject, string> = {
    [Subject.Trucks]: 'Trucks',
    [Subject.Rowboats]: 'Rowboats',
    [Subject.Steamers]: 'Steamers',
    [Subject.OilRigs]: 'Oil rigs',
    [Subject.SpecializedMines]: 'Specialized mines',
    [Subject.BigMines]: 'Big mines',
    [Subject.NewShafts]: 'New shafts',
    [Subject.Fundamental]: 'Fundamental research'
}

export const RESEARCH_COST: Goods = [
    { good: Good.Goose, count: 2 },
    { good: Good.Paper, count: 1 }
]

export const LATER_RESEARCH_COST: Goods = [
    { good: Good.Goose, count: 1 },
    { good: Good.Paper, count: 1 }
]
