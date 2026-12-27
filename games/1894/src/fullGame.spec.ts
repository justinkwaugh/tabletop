import { describe, expect, it } from 'vitest'
import { validateGameResult } from '@tabletop/common'
import { EmergencyTrainFunding } from '@tabletop/18xx'
import { playExample } from '@tabletop/18xx/scenarios'
import { expectReplayableRecord } from '../../../libs/18xx/test/replayableRecord.js'
import { playOut } from '../test/bot.js'
import { EighteenNinetyFourScenarios } from './scenarios/index.js'
import { EighteenNinetyFourStockRules } from './stockRules.js'
import { EighteenNinetyFourTrainFundingRules } from './trainFundingRules.js'
import { EighteenNinetyFourTrainRules } from './trainRules.js'

describe('whole games', () => {
    it('plays a three-player game to the end of phase D and leaves a replayable record', () => {
        const play = playExample(EighteenNinetyFourScenarios, 'opening', 3)
        const opening = play.state
        playOut(play)
        expect(play.state.machineState).toBe('GameOver')
        expect(play.state.gameEnding?.reason).toBe('Phase D')
        expect(play.state.phaseId).toBe('D')
        expect(() => validateGameResult(play.state)).not.toThrow()
        expectReplayableRecord({ ...play, actions: play.processed }, opening)
    }, 120_000)

    it('ends in bankruptcy when a president cannot fund the cheapest train', () => {
        const play = playExample(EighteenNinetyFourScenarios, 'bankruptcy')
        const [purchase] = new EmergencyTrainFunding(
            play.state,
            EighteenNinetyFourTrainFundingRules,
            EighteenNinetyFourStockRules,
            EighteenNinetyFourTrainRules
        ).purchases()
        play.act('FundTrain', {
            companyId: purchase.companyId,
            trainId: purchase.trainId,
            definitionId: purchase.definitionId,
            expectedPrice: purchase.price
        })
        expect(play.state.machineState).toBe('GameOver')
        expect(play.state.gameEnding?.reason).toBe('Bankruptcy')
        expect(() => validateGameResult(play.state)).not.toThrow()
    })
})
