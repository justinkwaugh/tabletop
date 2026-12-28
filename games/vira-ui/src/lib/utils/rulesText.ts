import { assertExists } from '@tabletop/common'
import {
    Contract,
    definitionOf,
    PinnarPerBet,
    StockUse,
    ThiefPenaltyPinnar,
    type ContractDefinition,
    type PoolRates
} from '@tabletop/vira'
import type { TermLine } from './contractSummary.js'
import { pinnarText } from './contractText.js'

// The rules reminder's sections, for this game's length and bids: rules only, no advice. A section
// may be followed by the table of what each contract takes from the pool or pays into it.
export type RulesSection = { title: string; lines: TermLine[]; poolTable?: boolean }

export function rulesSections({
    tringel,
    totalDeals
}: {
    tringel: boolean
    totalDeals: number
}): RulesSection[] {
    const turnedNames = tringel ? 'turné, vingel or tringel' : 'turné or vingel'
    return [
        {
            title: 'The deal',
            lines: [
                { label: 'Cards', text: '13 each. The other 13 are the stock.' },
                {
                    label: 'Preference',
                    text: 'A card is turned up for each hand. Its suit is Preference, the other suit of its colour is Second Preference, and the other two are Common.'
                }
            ]
        },
        {
            title: 'Bidding',
            lines: [
                {
                    label: 'Order',
                    text: 'Forehand, on the dealer’s left, opens and may not pass. Bidding goes clockwise. Once you pass you are out, and the last player left is the declarer.'
                },
                {
                    label: 'Colour',
                    text: 'A plain bid may name any trumps. The same bid in colour beats it, with Preference or Second Preference as trumps, and in Preference beats both.'
                },
                {
                    label: 'Holding',
                    text: 'Bid higher than the last bid, or the same if you come before its bidder, counting from Forehand.'
                },
                {
                    label: 'Upgrade',
                    text: 'Once you win the auction with solo, köpmisär or gask, you may raise it to a higher contract of its kind.'
                },
                {
                    label: 'Passing on gök',
                    text: `While gök is the last bid, the first player to pass should hold low guards in two suits, and the second in one. Passing without them is a thief pass: if the gök is won, you pay the other opponent ${pinnarText(ThiefPenaltyPinnar)}, unless they made a thief pass too.`
                },
                {
                    label: 'Low guards',
                    text: 'Cards of one suit so low that, led one after another, they force a trick on a declarer holding the rest of the suit. A low guard is an even card, 10 or lower, with enough lower cards of its suit (x). Any other cards you hold in the suit do not spoil it.',
                    items: [
                        { name: '2', text: 'on its own' },
                        { name: '4 x', text: 'with 1 lower card' },
                        { name: '6 x x', text: 'with 2 lower cards' },
                        { name: '8 x x x', text: 'with 3 lower cards' },
                        { name: '10 x x x x', text: 'with 4 lower cards' }
                    ]
                }
            ]
        },
        {
            title: 'Before play',
            lines: [
                {
                    label: 'Declarer',
                    text: 'Exchanges cards with the stock as the contract says. The list button beside the ? tells how, contract by contract.'
                },
                {
                    label: 'Surrender',
                    text: 'The declarer may then surrender instead of playing. It costs a simple loss, or a codille in solo and solo misär.'
                },
                {
                    label: 'Opponents',
                    text: 'Each in turn may exchange cards with what is left of the stock, but not in gask, gök or vira.'
                }
            ]
        },
        {
            title: 'Omköp',
            lines: [
                {
                    label: 'What',
                    text: `After one exchange in begär, spel or köpmisär, the declarer may exchange once more. In ${turnedNames}, they may turn again and name new trumps.`
                },
                {
                    label: 'Price',
                    text: 'The declarer first pays each opponent the contract’s pinnar, at the rate of their trumps.'
                },
                {
                    label: 'Pool',
                    text: 'A win then takes less from the pool, and a loss or surrender pays more into it. The table under Payment gives both.'
                }
            ]
        },
        {
            title: 'Play',
            lines: [
                {
                    label: 'Lead',
                    text: 'Forehand leads first, then the winner of each trick.'
                },
                {
                    label: 'Following',
                    text: 'Follow suit if you can. If not, play any card.'
                },
                {
                    label: 'Winning',
                    text: 'The highest trump, or else the highest card of the suit led. Aces are high. Misär has no trumps.'
                },
                {
                    label: 'Ending',
                    text: 'Play stops once no later trick could change the payment.'
                }
            ]
        },
        {
            title: 'Payment',
            lines: [
                {
                    label: 'Won',
                    text: 'The declarer takes betar from the pool and pinnar from each opponent.'
                },
                {
                    label: 'Lost',
                    text: 'The declarer pays betar into the pool and pinnar to each opponent.'
                },
                {
                    label: 'Simple loss',
                    text: 'One trick short. In misär, taking one trick.'
                },
                {
                    label: 'Codille',
                    text: 'Two or more tricks short. In misär, taking two or more tricks.'
                },
                {
                    label: 'Pinnar',
                    text: `Set by the contract and the trumps: least in Common, most in Preference. The same for a win or a loss. ${PinnarPerBet} pinnar are 1 bet.`
                },
                {
                    label: 'Pool',
                    text: 'When there are not enough betar in the pool to pay the declarer, each player first puts in 1 bet. After the last deal the pool is shared out, a third each.'
                },
                {
                    label: 'Game',
                    text: `The highest balance after ${totalDeals} deals wins.`
                }
            ],
            poolTable: true
        }
    ]
}

// What the pool pays and is paid, laid out as Ray Gallardo's bid table has it: one row for every
// contract but the exceptions, then a row for each of those. Gök has no second exchange.
export type PoolRow = {
    label: string
    // The exceptions the row is for; none for the first row, which is every other contract's.
    contracts: Contract[]
    first: PoolRates
    second?: PoolRates
}

const PoolExceptions: readonly { label: string; contracts: Contract[] }[] = [
    { label: 'Gök', contracts: [Contract.Gok] },
    { label: 'Turné 8', contracts: [Contract.Turne8] },
    { label: 'Vingel 6, 7', contracts: [Contract.Vingel6, Contract.Vingel7] },
    { label: 'Vingel 8', contracts: [Contract.Vingel8] },
    { label: 'Tringel 9', contracts: [Contract.Tringel9] }
]

export function poolRows({ tringel }: { tringel: boolean }): PoolRow[] {
    const usual = definitionOf(Contract.Begar)
    return [
        {
            label: 'All contracts except…',
            contracts: [],
            first: usual.pool,
            second: usual.secondExchangePool
        },
        ...PoolExceptions.filter(
            ({ contracts }) => tringel || !contracts.includes(Contract.Tringel9)
        ).map(({ label, contracts: [contract, ...others] }) => {
            assertExists(contract, `${label} names a contract`)
            const { pool, secondExchangePool } = definitionOf(contract)
            return {
                label,
                contracts: [contract, ...others],
                first: pool,
                second: secondExchangePool
            }
        })
    ]
}

// "omköp", or for turned trumps "turning again".
export function secondName(definition: ContractDefinition): string {
    return definition.stock === StockUse.Turn ? 'turning again' : 'omköp'
}
