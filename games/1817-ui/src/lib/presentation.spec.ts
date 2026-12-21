import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { playExample } from '@tabletop/18xx/scenarios'
import { EighteenSeventeenScenarios } from '@tabletop/1817/scenarios'
import { passUntil } from '../../../1817/test/passTurns.js'
import { EighteenSeventeenPresentation } from './presentation.js'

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
