import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { placeStockMarker } from '@tabletop/18xx'
import { playExample } from '@tabletop/18xx/scenarios'
import { EighteenSeventeenScenarios } from '@tabletop/1817/scenarios'
import { eighteenSeventeenCompanyFacts, eighteenSeventeenGameFacts } from './titleFacts.js'

describe('1817’s game facts', () => {
    it('show the seed money while the opening auction lasts', () => {
        const opening = playExample(EighteenSeventeenScenarios, 'opening', 3)
        expect(eighteenSeventeenGameFacts(opening.state)).toEqual([
            { label: 'Seed money', value: '$200' }
        ])
        const trading = playExample(EighteenSeventeenScenarios, 'trading', 3)
        expect(eighteenSeventeenGameFacts(trading.state)).toEqual([])
    })

    it('show when the game ends once the 8-train has set it', () => {
        const play = playExample(EighteenSeventeenScenarios, 'trading', 3, (state) => {
            state.gameEnding = {
                reason: 'First 8-train',
                finalOperatingSet: 7,
                finalOperatingRounds: 2
            }
        })
        expect(eighteenSeventeenGameFacts(play.state)).toEqual([
            { label: 'Game ends', value: 'after AR 7.2' }
        ])
    })
})

it('gives a company’s interest and closing zone in its details', () => {
    const play = playExample(EighteenSeventeenScenarios, 'construction', 3, (state) => {
        state.interestRate = 10
        const company = state.companies.find((item) => item.id === 'PLE')
        assertExists(company, 'PLE is in the game')
        company.loans = 2
        placeStockMarker(state.stockMarket, 'PLE', '0:2')
    })
    expect(eighteenSeventeenCompanyFacts(play.state, 'PLE')).toEqual([
        { label: 'Size', value: '2' },
        { label: 'Interest', value: '$20' },
        { label: 'Zone', value: 'Acquisition' }
    ])
})
