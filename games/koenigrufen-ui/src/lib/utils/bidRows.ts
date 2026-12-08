import {
    BonusOrder,
    BonusScope,
    bidRank,
    bidValue,
    Contract,
    contractDefinition,
    Goal,
    isBird,
    Partnership,
    PlayableContracts,
    PointsToWin,
    type BidChoice
} from '@tabletop/koenigrufen'
import { bonusGoal, bonusName } from './announcementText.js'
import {
    bidKey,
    bidValueText,
    StandardRules,
    trischakenTalonDetail,
    type TableRules
} from './contractText.js'

// The bid menu's table: one row per contract open to the player, cheapest first. Besserrufer is a
// single row whose birds are the actual bids. Forehand's opening bid leads with Sechserdreier, then
// the contracts named only after "Mein Spiel", closed, then the ordinary bids.

export type Tone = 'gold' | 'muted' | 'warn'
export type Tag = { text: string; tone: Tone }

export type BirdOption = {
    key: string
    choice: BidChoice
    name: string
    value: number
    goal: string
    open: boolean
}

export type BidRow = {
    key: string
    // The bid a click makes; for Besserrufer, its cheapest open bird.
    choice: BidChoice
    name: string
    value: string
    teams: string
    goal: string
    goalShort: string
    talon: string
    tags: Tag[]
    details: string
    // Besserrufer only: every bird, those not open to the player marked closed.
    birds: BirdOption[]
    // Forehand's opening call, set apart at the head of the table.
    featured: boolean
    // Shown but not open to the player.
    closed: boolean
    // The first ordinary bid after the opening rows.
    startsGroup: boolean
}

const Details: Record<Contract, string> = {
    [Contract.Rufer]:
        'Call a King; its holder is your secret partner. If the King lies in the talon, give up or play alone.',
    [Contract.Trischaken]:
        'Forehand leads; must beat, Pagat only as last trump. {talon} The two highest pay 1 to the two lowest; 36+ pays 2 to each; no trick is paid 2 by each.',
    [Contract.Piccolo]:
        'You lead; must beat, Pagat only as last trump. Ends as soon as you take a second trick.',
    [Contract.Zwiccolo]:
        'You lead; must beat, Pagat only as last trump. Ends as soon as you take a third trick.',
    [Contract.Bettel]:
        'You lead; must beat, Pagat only as last trump. Ends as soon as you take a trick.',
    [Contract.Solorufer]:
        'Call a King without the talon; it goes to the defenders unseen. If the King lies there, you take that half.',
    [Contract.Besserrufer]:
        'Call a King and name a bird with the bid. The bird is announced for your side and its value adds to the game.',
    [Contract.Farbendreier]:
        'Trumps don’t win, but must be played when out of the suit led; never lead one by choice. Lay away trumps first, except the Trull, face down; suit cards laid away are shown.',
    [Contract.Dreier]: 'Take 3 talon cards and play alone.',
    [Contract.Sechserdreier]:
        'Forehand’s opening call, instead of Mein Spiel. Take the whole talon unseen; lose double.',
    [Contract.Farbensolo]:
        'You lead. Trumps don’t win, as in Farbendreier. The talon goes to the defenders unseen.',
    [Contract.PiccoloOuvert]: 'Piccolo with every hand laid open from the second trick.',
    [Contract.BettelOuvert]: 'Bettel with every hand laid open from the second trick.',
    [Contract.Solodreier]: 'The talon goes to the defenders unseen. Bonuses count double.'
}

const Teams: Record<Partnership, string> = {
    [Partnership.CallKing]: '2 v 2',
    [Partnership.Alone]: '1 v 3',
    [Partnership.Individual]: 'None'
}

function goal(contract: Contract): [long: string, short: string] {
    const definition = contractDefinition(contract)
    switch (definition.goal) {
        case Goal.TakePoints:
            return [`${PointsToWin}+ card points`, `${PointsToWin}+ points`]
        case Goal.AvoidPoints:
            return ['Fewest card points', 'Fewest points']
        case Goal.TakeTricks: {
            const tricks = definition.tricksToTake ?? 0
            if (tricks === 0) {
                return ['No tricks', 'No tricks']
            }
            const count = `${tricks} ${tricks === 1 ? 'trick' : 'tricks'}`
            return [`Exactly ${count}`, count]
        }
    }
}

function talon(contract: Contract, rules: TableRules): string {
    const definition = contractDefinition(contract)
    if (definition.talonCards > 0) {
        return `Take ${definition.talonCards}`
    }
    switch (definition.goal) {
        case Goal.TakePoints:
            return 'To defenders'
        case Goal.AvoidPoints:
            return rules.talonByTrick ? '1 per trick' : 'Last trick'
        case Goal.TakeTricks:
            return 'Unused'
    }
}

function tags(contract: Contract, closed: boolean): Tag[] {
    const definition = contractDefinition(contract)
    const result: Tag[] = []
    if (closed) {
        result.push({ text: 'After Mein Spiel', tone: 'muted' })
    }
    if (definition.namesBird) {
        result.push({ text: 'Names a bird', tone: 'gold' })
    }
    if (definition.forehandOpening) {
        result.push({ text: 'Opening only', tone: 'muted' })
    } else if (definition.forehandOnly && !closed) {
        result.push({ text: 'Forehand only', tone: 'muted' })
    }
    if (definition.bonusesDoubled) {
        result.push({ text: 'Bonuses ×2', tone: 'gold' })
    }
    if (definition.bonuses === BonusScope.None) {
        result.push({ text: 'No bonuses', tone: 'warn' })
    }
    if (definition.bonuses === BonusScope.ValatAndFourKings) {
        result.push({ text: 'Only Valat and Four Kings', tone: 'warn' })
    }
    if (!definition.trumpsWin) {
        result.push({ text: 'No trumps', tone: 'warn' })
    }
    if (definition.ouvert) {
        result.push({ text: 'Open hands', tone: 'muted' })
    }
    return result
}

// Every bid there is, in rank order; Besserrufer once per bird.
const AllChoices: BidChoice[] = PlayableContracts.flatMap((contract) =>
    contractDefinition(contract).namesBird
        ? BonusOrder.filter(isBird).map((bird) => ({ contract, bird }))
        : [{ contract }]
).toSorted((a, b) => bidRank(a) - bidRank(b))

function row(
    choice: BidChoice,
    value: string,
    birds: BirdOption[],
    rules: TableRules,
    closed = false
): BidRow {
    const { contract } = choice
    const [goalLong, goalShort] = goal(contract)
    return {
        key: contractDefinition(contract).namesBird ? contract : bidKey(choice),
        choice,
        name: contractDefinition(contract).name,
        value,
        teams: Teams[contractDefinition(contract).partnership],
        goal: goalLong,
        goalShort,
        talon: talon(contract, rules),
        tags: tags(contract, closed),
        details: Details[contract].replace('{talon}', trischakenTalonDetail(rules)),
        birds,
        featured: contractDefinition(contract).forehandOpening,
        closed,
        startsGroup: false
    }
}

function birdOptions(contract: Contract, keys: readonly string[]): BirdOption[] {
    return AllChoices.flatMap((choice) => {
        if (choice.contract !== contract || choice.bird === undefined) {
            return []
        }
        const key = bidKey(choice)
        return [
            {
                key,
                choice,
                name: bonusName(choice.bird),
                value: bidValue(choice),
                goal: bonusGoal(choice.bird),
                open: keys.includes(key)
            }
        ]
    })
}

function valueRange(birds: BirdOption[]): string {
    const low = birds[0].value
    const high = birds[birds.length - 1].value
    return low === high ? String(low) : `${low}–${high}`
}

// The rows for the bids open to the player, cheapest first. A contract that names a bird sits where
// its cheapest open bird ranks, its value the range of its open birds. Forehand's opening call comes
// first, followed by the contracts only named after "Mein Spiel", closed.
export function bidRows(
    choices: readonly BidChoice[],
    rules: TableRules = StandardRules
): BidRow[] {
    const rows = openRows(choices, rules)
    if (!rows.some((row) => row.featured)) {
        return rows
    }
    const named = AllChoices.filter((choice) => {
        const definition = contractDefinition(choice.contract)
        return definition.forehandOnly && !definition.forehandOpening
    }).map((choice) => row(choice, bidValueText(choice), [], rules, true))
    const ordinary = rows.filter((row) => !row.featured && !named.some((n) => n.key === row.key))
    return [
        ...rows.filter((row) => row.featured),
        ...named,
        ...ordinary.map((row, index) => ({ ...row, startsGroup: index === 0 }))
    ]
}

function openRows(choices: readonly BidChoice[], rules: TableRules): BidRow[] {
    const keys = choices.map(bidKey)
    const placed = new Set<Contract>()
    return AllChoices.flatMap((choice): BidRow[] => {
        if (!keys.includes(bidKey(choice))) {
            return []
        }
        if (choice.bird === undefined) {
            return [row(choice, bidValueText(choice), [], rules)]
        }
        if (placed.has(choice.contract)) {
            return []
        }
        placed.add(choice.contract)
        const birds = birdOptions(choice.contract, keys)
        return [row(choice, valueRange(birds.filter((bird) => bird.open)), birds, rules)]
    })
}

// Every contract, cheapest first, for the rules reference: nothing featured or closed, Besserrufer
// valued across all four birds.
export function referenceRows(rules: TableRules = StandardRules): BidRow[] {
    return openRows(AllChoices, rules).map((reference) => ({
        ...reference,
        featured: false,
        closed: false
    }))
}
