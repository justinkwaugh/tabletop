import { BuildingType } from '@tabletop/antiquity'

// `gist` fits one short line beside the piece; `use` is what its card says.
export type BuildingWords = { short: string; gist: string; use: string }

export const BUILDING_WORDS: Record<BuildingType, BuildingWords> = {
    [BuildingType.House]: {
        short: 'House',
        gist: 'One more man',
        use: 'Brings one more man, for the rest of the game.'
    },
    [BuildingType.CartShop]: {
        short: 'Cart shop',
        gist: 'Builds in the countryside',
        use: 'A man here builds one producer, inn or city. At a producer he stays until it is empty.'
    },
    [BuildingType.Storage]: {
        short: 'Storage',
        gist: 'Keeps goods for next round',
        use: 'A man here keeps one good a square. The rest are lost before the harvest.'
    },
    [BuildingType.Market]: {
        short: 'Market',
        gist: 'Trades 2 for 1',
        use: 'A man here trades any two goods for one, and lets you trade with other players.'
    },
    [BuildingType.Explorer]: {
        short: 'Explorer',
        gist: 'Looks under a counter',
        use: 'A man here takes one counter in your zone, and its good. Food raises the famine by 1.'
    },
    [BuildingType.Harbour]: {
        short: 'Harbour',
        gist: 'Your zone follows the sea',
        use: 'A man here adds to your zone all the sea beside your cities and inns, and its coast.'
    },
    [BuildingType.Brewery]: {
        short: 'Brewery',
        gist: 'Lets carts build inns',
        use: 'Your cart shops may build inns, which carry your zone further. It needs no man.'
    },
    [BuildingType.Granary]: {
        short: 'Granary',
        gist: 'Famine 3 lower for you',
        use: 'You suffer the famine as if it were 3 lower. It needs no man.'
    },
    [BuildingType.University]: {
        short: 'University',
        gist: 'One man for the faculties beside it',
        use: 'A man here works every faculty that touches the University.'
    },
    [BuildingType.Fountain]: {
        short: 'Fountain',
        gist: 'Pollution 1 lower for you',
        use: 'The famine falls by 1 when it is built, and you pollute 1 hex less a round. It needs no man.'
    },
    [BuildingType.Hospital]: {
        short: 'Hospital',
        gist: 'Clears 5 graves a round',
        use: 'A man here clears up to five graves a round. Buildings freed of graves work again.'
    },
    [BuildingType.Stables]: {
        short: 'Stables',
        gist: 'Your zone grows by 1 hex',
        use: 'With a man here your zone of control reaches three hexes instead of two.'
    },
    [BuildingType.Cathedral]: {
        short: 'Cathedral',
        gist: 'Names your patron saint',
        use: 'Dedicated to a saint, who gives you a gift and tells you how to win.'
    },
    [BuildingType.Dump]: {
        short: 'Dump',
        gist: 'Pollution 4 lower for you',
        use: 'A man here saves you 4 hexes of pollution, and nobody else may pollute in your zone.'
    },
    [BuildingType.ForcedLabour]: {
        short: 'Forced labour',
        gist: 'Harvests 3, throws 1 away',
        use: 'With a man here producers give three goods: one is thrown away, two are kept.'
    },
    [BuildingType.Theology]: {
        short: 'Theology',
        gist: 'Lets you change your saint',
        use: 'With a man here you may raze your cathedral, and build a new one for another saint.'
    },
    [BuildingType.Philosophy]: {
        short: 'Philosophy',
        gist: 'Goods you pay may be alike',
        use: 'With a man here the goods you pay need not differ from one another.'
    },
    [BuildingType.Biology]: {
        short: 'Biology',
        gist: 'One farm without seed',
        use: 'With a man here you may build one farm a round without a seed, of any kind.'
    },
    [BuildingType.Alchemy]: {
        short: 'Alchemy',
        gist: 'Cleans polluted land',
        use: 'A man here cleans a polluted hex in your zone, and all those around it, once a round.'
    }
}

export type PaletteGroup = { title: string; buildings: readonly BuildingType[] }

export const PALETTE: readonly PaletteGroup[] = [
    {
        title: 'Work and goods',
        buildings: [
            BuildingType.CartShop,
            BuildingType.Storage,
            BuildingType.Market,
            BuildingType.Explorer,
            BuildingType.ForcedLabour,
            BuildingType.Cathedral
        ]
    },
    {
        title: 'Reach',
        buildings: [BuildingType.Harbour, BuildingType.Brewery, BuildingType.Stables]
    },
    {
        title: 'Famine and pollution',
        buildings: [
            BuildingType.Granary,
            BuildingType.Fountain,
            BuildingType.Hospital,
            BuildingType.Dump
        ]
    },
    {
        title: 'Learning',
        buildings: [
            BuildingType.University,
            BuildingType.Philosophy,
            BuildingType.Theology,
            BuildingType.Biology,
            BuildingType.Alchemy
        ]
    }
]

const FEW = 6

export function fewLeft(left: number | undefined): string | undefined {
    if (left === undefined || left > FEW) return undefined
    return left === 0 ? 'None left' : `${left} left`
}
