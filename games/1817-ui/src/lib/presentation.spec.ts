import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    EighteenSeventeenAcquisitionRounds,
    EighteenSeventeenConversionRounds,
    type EighteenSeventeenState
} from '@tabletop/1817'
import { playExample, type ExamplePlay } from '@tabletop/18xx/scenarios'
import { EighteenSeventeenScenarios } from '@tabletop/1817/scenarios'
import { EighteenSeventeenPresentation } from './presentation.js'

const Passes = [
    'FinishTrack',
    'FinishTrains',
    'FinishOperatingTurn',
    'PassMerger',
    'PassConvertedShares',
    'FinishConversionLoans',
    'DeclineOffer',
    'PassOnCompany',
    'FinishStockTurn'
]

function actingCompanyId(state: EighteenSeventeenState): string | undefined {
    return (
        state.trackStep?.companyId ??
        state.trainPurchaseStep?.companyId ??
        EighteenSeventeenConversionRounds.companyId(state) ??
        EighteenSeventeenAcquisitionRounds.companyId(state)
    )
}

function passUntil(
    play: ExamplePlay<EighteenSeventeenState>,
    until: (state: EighteenSeventeenState) => boolean
) {
    for (let step = 0; step < 100 && !until(play.state); step++) {
        const actions = play.valid(play.state.activePlayerIds[0])
        const pass = Passes.find((type) => actions.includes(type))
        assertExists(pass, `No passing action in ${play.state.machineState}`)
        const companyId = actingCompanyId(play.state)
        play.act(pass, companyId ? { companyId } : {})
    }
    expect(until(play.state)).toBe(true)
}

describe('company prices', () => {
    it('shows no par, as shares always trade at the current share price', () => {
        expect(EighteenSeventeenPresentation.companyPricePresentation?.showPar).toBe(false)
    })

    it('calls the share price Price, as 1817 keeps market value for price times shares issued', () => {
        expect(EighteenSeventeenPresentation.companyPricePresentation?.label).toBe('Price')
    })

    it('never calls a stock market zone par', () => {
        const words = (EighteenSeventeenPresentation.marketZones ?? []).flatMap((zone) => [
            zone.name,
            zone.description,
            zone.label ?? '',
            zone.banner?.label ?? ''
        ])
        expect(words.filter((word) => /\bpar\b/i.test(word))).toEqual([])
    })
})

describe('title rounds', () => {
    it('follow the merger and acquisition rounds as the game records them', () => {
        const [merger, acquisition] = EighteenSeventeenPresentation.titleRounds ?? []
        assertExists(acquisition, '1817 has merger and acquisition rounds')
        const play = playExample(EighteenSeventeenScenarios, 'construction', 3)
        passUntil(play, (state) => state.machineState === 'MergerRound')
        expect([merger.inProgress(play.state), acquisition.inProgress(play.state)]).toEqual([
            true,
            false
        ])
        passUntil(play, (state) => state.machineState === 'AcquisitionRound')
        expect([merger.inProgress(play.state), acquisition.inProgress(play.state)]).toEqual([
            false,
            true
        ])
        passUntil(play, (state) => !acquisition.inProgress(state))
        const marks = play.processed.flatMap((action) =>
            [merger, acquisition].flatMap((round) => [
                ...(round.starts(action) ? [`${round.abbreviation} starts`] : []),
                ...(round.ends(action) ? [`${round.abbreviation} ends`] : [])
            ])
        )
        expect(marks).toEqual(['MR starts', 'MR ends', 'AR starts', 'AR ends'])
    })
})
