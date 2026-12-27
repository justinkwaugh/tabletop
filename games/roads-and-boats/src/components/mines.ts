import * as Type from 'typebox'
import { Good, type Goods } from './goods.js'
import { Subject } from './research.js'

export type Ore = Type.Static<typeof Ore>
export const Ore = Type.Object({ gold: Type.Integer(), iron: Type.Integer() })

export enum Mixture {
    Normal = 'normal',
    AllGold = 'allGold',
    AllIron = 'allIron',
    Big = 'big'
}

export const MIXTURES: Record<Mixture, { ore: Ore; research?: Subject }> = {
    [Mixture.Normal]: { ore: { gold: 3, iron: 3 } },
    [Mixture.AllGold]: { ore: { gold: 4, iron: 0 }, research: Subject.SpecializedMines },
    [Mixture.AllIron]: { ore: { gold: 0, iron: 4 }, research: Subject.SpecializedMines },
    [Mixture.Big]: { ore: { gold: 5, iron: 5 }, research: Subject.BigMines }
}

export const SHAFT_COST: Goods = [
    { good: Good.Fuel, count: 1 },
    { good: Good.Iron, count: 1 }
]
