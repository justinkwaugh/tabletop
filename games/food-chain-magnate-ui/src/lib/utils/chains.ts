import { Color } from '@tabletop/common'
import { CHAIN_ART, type ChainArt } from './art.js'

export type Chain = {
    name: string
    short: string
    art: ChainArt
    fill: string
    deep: string
    ink: string
}

const Ink = '#1d1a1b'
const Paper = '#f7edd6'

const CHAINS: Partial<Record<Color, Chain>> = {
    [Color.Green]: {
        name: 'Xango Blues Bar',
        short: 'Xango',
        art: CHAIN_ART['xango-blues-bar'],
        fill: '#86bf4b',
        deep: '#3f7d22',
        ink: Ink
    },
    [Color.Red]: {
        name: 'Gluttony Inc. Burgers',
        short: 'Gluttony',
        art: CHAIN_ART['gluttony-burgers'],
        fill: '#c8372d',
        deep: '#b02a22',
        ink: Paper
    },
    [Color.Purple]: {
        name: 'Fried Geese & Donkey',
        short: 'Fried Geese',
        art: CHAIN_ART['fried-geese-and-donkey'],
        fill: '#d39ad0',
        deep: '#8e4a8b',
        ink: Ink
    },
    [Color.Blue]: {
        name: 'Golden Duck Diner',
        short: 'Golden Duck',
        art: CHAIN_ART['golden-duck-diner'],
        fill: '#6fc3cf',
        deep: '#1c7c8a',
        ink: Ink
    },
    [Color.Orange]: {
        name: 'Santa Maria Pizza',
        short: 'Santa Maria',
        art: CHAIN_ART['santa-maria'],
        fill: '#ef8f7c',
        deep: '#b2492f',
        ink: Ink
    },
    [Color.Black]: {
        name: 'Siap Faji',
        short: 'Siap Faji',
        art: CHAIN_ART['siap-faji'],
        fill: '#1d1a1b',
        deep: '#1d1a1b',
        ink: Paper
    }
}

const FALLBACK: Chain = {
    name: 'Diner',
    short: 'Diner',
    art: CHAIN_ART['gluttony-burgers'],
    fill: '#8a9096',
    deep: '#5a524c',
    ink: Ink
}

export function chainOf(color: Color | undefined): Chain {
    return (color && CHAINS[color]) ?? FALLBACK
}
