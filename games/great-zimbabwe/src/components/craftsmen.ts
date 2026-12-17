import * as Type from 'typebox'
import { assertExists } from '@tabletop/common'
import { GodId } from './gods.js'
import { Resource } from './map.js'

export enum CraftsmanType {
    WoodCarver = 'woodCarver',
    Potter = 'potter',
    IvoryCarver = 'ivoryCarver',
    DiamondCutter = 'diamondCutter',
    Sculptor = 'sculptor',
    VesselMaker = 'vesselMaker',
    ThroneMaker = 'throneMaker',
    Blacksmith = 'blacksmith'
}

export const CRAFTSMAN_TYPES: readonly CraftsmanType[] = [
    CraftsmanType.Potter,
    CraftsmanType.IvoryCarver,
    CraftsmanType.WoodCarver,
    CraftsmanType.DiamondCutter,
    CraftsmanType.VesselMaker,
    CraftsmanType.ThroneMaker,
    CraftsmanType.Sculptor,
    CraftsmanType.Blacksmith
]

export type CraftsmanDefinition = {
    name: string
    good: string
    resource: Resource
    // A craftsman that works two resources of different kinds takes them from these.
    pair?: readonly Resource[]
    // The god whose player alone is given the technology card; nobody takes it from a stack.
    grantedBy?: GodId
    // The primary craftsman whose good a secondary craftsman works on.
    input?: CraftsmanType
    // Squares the tile covers before it is turned.
    width: 1 | 2
    height: 2
    cost: number
    victoryPoints: number
    // Victory requirement of each technology card, from the top of the stack down.
    requirements: readonly number[]
}

export const CRAFTSMEN: Record<CraftsmanType, CraftsmanDefinition> = {
    [CraftsmanType.Potter]: {
        name: 'Potter',
        good: 'Pottery',
        resource: Resource.Clay,
        width: 1,
        height: 2,
        cost: 2,
        victoryPoints: 1,
        requirements: [3, 4]
    },
    [CraftsmanType.IvoryCarver]: {
        name: 'Ivory carver',
        good: 'Ivory carving',
        resource: Resource.Ivory,
        width: 2,
        height: 2,
        cost: 2,
        victoryPoints: 1,
        requirements: [2, 3]
    },
    [CraftsmanType.WoodCarver]: {
        name: 'Wood carver',
        good: 'Wood carving',
        resource: Resource.Wood,
        width: 1,
        height: 2,
        cost: 2,
        victoryPoints: 1,
        requirements: [3, 4]
    },
    [CraftsmanType.DiamondCutter]: {
        name: 'Diamond cutter',
        good: 'Cut diamond',
        resource: Resource.Diamond,
        width: 2,
        height: 2,
        cost: 10,
        victoryPoints: 3,
        requirements: [1, 2]
    },
    [CraftsmanType.VesselMaker]: {
        name: 'Vessel maker',
        good: 'Vessel',
        resource: Resource.Clay,
        input: CraftsmanType.Potter,
        width: 2,
        height: 2,
        cost: 4,
        victoryPoints: 2,
        requirements: [3, 4]
    },
    [CraftsmanType.ThroneMaker]: {
        name: 'Throne maker',
        good: 'Throne',
        resource: Resource.Wood,
        input: CraftsmanType.IvoryCarver,
        width: 1,
        height: 2,
        cost: 4,
        victoryPoints: 2,
        requirements: [3, 4]
    },
    [CraftsmanType.Sculptor]: {
        name: 'Sculptor',
        good: 'Sculpture',
        resource: Resource.Wood,
        input: CraftsmanType.WoodCarver,
        width: 2,
        height: 2,
        cost: 4,
        victoryPoints: 2,
        requirements: [3, 4]
    },
    [CraftsmanType.Blacksmith]: {
        name: 'Blacksmith',
        good: 'Ritual knife',
        resource: Resource.Ivory,
        pair: [Resource.Ivory, Resource.Clay, Resource.Wood],
        grantedBy: GodId.Ogun,
        width: 2,
        height: 2,
        cost: 2,
        victoryPoints: 1,
        requirements: [0]
    }
}

export const CRAFTSMAN_TILES_PER_TYPE = 3

export type Price = Type.Static<typeof Price>
export const Price = Type.Union([Type.Literal(1), Type.Literal(2), Type.Literal(3)])

export const PRICES: readonly Price[] = Price.anyOf.map((literal) => literal.const)

export function resourceKindsOf(type: CraftsmanType): readonly Resource[] {
    return CRAFTSMEN[type].pair ?? [CRAFTSMEN[type].resource]
}

export function refinerOf(type: CraftsmanType): CraftsmanType | undefined {
    return CRAFTSMAN_TYPES.find((candidate) => CRAFTSMEN[candidate].input === type)
}

// Goods of one family replace each other: a primary good and the secondary good made from it.
export function goodFamily(type: CraftsmanType): CraftsmanType {
    return CRAFTSMEN[type].input ?? type
}

export type TechnologyCardId = string

export const TECHNOLOGY_COPIES = [1, 2] as const
export type TechnologyCopy = (typeof TECHNOLOGY_COPIES)[number]

export function technologyCardId(type: CraftsmanType, copy: TechnologyCopy): TechnologyCardId {
    return `${type}:${copy}`
}

export type TechnologyCard = {
    id: TechnologyCardId
    type: CraftsmanType
    copy: TechnologyCopy
    requirement: number
}

export const TECHNOLOGY_CARDS: readonly TechnologyCard[] = CRAFTSMAN_TYPES.flatMap((type) =>
    TECHNOLOGY_COPIES.slice(0, CRAFTSMEN[type].requirements.length).map((copy) => ({
        id: technologyCardId(type, copy),
        type,
        copy,
        requirement: CRAFTSMEN[type].requirements[copy - 1]
    }))
)

export function technologyCard(id: TechnologyCardId): TechnologyCard {
    const card = TECHNOLOGY_CARDS.find((candidate) => candidate.id === id)
    assertExists(card, `No technology card ${id}`)
    return card
}
