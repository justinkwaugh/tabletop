import { Saint } from '@tabletop/antiquity'

export type SaintWords = { aim: string; gift: string; counted: string }

export const SAINT_WORDS: Record<Saint, SaintWords> = {
    [Saint.Nicolo]: {
        aim: 'Have 20 men',
        gift: 'Build two houses and pay only for the one with the higher number.',
        counted: 'men'
    },
    [Saint.Barbara]: {
        aim: 'Have every kind of building, free of graves',
        gift: 'Rearrange the buildings of your cities, every round.',
        counted: 'kinds'
    },
    [Saint.Christofori]: {
        aim: 'Hold 3 of every food and every luxury',
        gift: 'Store all your goods, without a storage or a man.',
        counted: 'goods'
    },
    [Saint.Giorgio]: {
        aim: 'Have a rival’s whole zone of control inside yours',
        gift: 'Take a fish for every cathedral built in the round.',
        counted: 'hexes'
    },
    [Saint.Maria]: {
        aim: 'Fulfill any two of the other saints’ wishes',
        gift: 'All the gifts of the other four. Her cathedral can never be razed.',
        counted: 'wishes'
    }
}
