import { Color } from '@tabletop/common'
import { StationType, STATION_NAMES } from './stations.js'

export enum Brand {
    Ford = 'ford',
    Fiat = 'fiat',
    Benz = 'benz',
    Vauxhall = 'vauxhall',
    Peugeot = 'peugeot'
}

export const BRANDS = [Brand.Ford, Brand.Fiat, Brand.Benz, Brand.Vauxhall, Brand.Peugeot] as const

type BrandDetails = { name: string; color: Color; dealers: readonly [string, string, string] }

export const BRAND_DETAILS: Record<Brand, BrandDetails> = {
    [Brand.Ford]: {
        name: 'Ford',
        color: Color.Blue,
        dealers: ['Detroit', 'Dearborn', 'Kansas City']
    },
    [Brand.Fiat]: {
        name: 'Fiat',
        color: Color.Red,
        dealers: ['Torino', 'Grugliasco', 'Pomigliano']
    },
    [Brand.Benz]: {
        name: 'Benz',
        color: Color.Yellow,
        dealers: ['Mannheim', 'Ladenburg', 'Stuttgart']
    },
    [Brand.Vauxhall]: {
        name: 'Vauxhall',
        color: Color.Green,
        dealers: ['Luton', 'Dunstable', 'Ellesmere Port']
    },
    [Brand.Peugeot]: {
        name: 'Peugeot',
        color: Color.Purple,
        dealers: ['Sochaux', 'Fives-Lille', 'Audincourt']
    }
}

export function brandOf(color: Color): Brand {
    const brand = BRANDS.find((candidate) => BRAND_DETAILS[candidate].color === color)
    if (!brand) throw Error(`No industrialist plays ${color}`)
    return brand
}

export function stationName(type: StationType, brand: Brand): string {
    const [small, medium, large] = BRAND_DETAILS[brand].dealers
    switch (type) {
        case StationType.SmallDealer:
            return small
        case StationType.MediumDealer:
            return medium
        case StationType.LargeDealer:
            return large
        default:
            return STATION_NAMES[type]
    }
}
