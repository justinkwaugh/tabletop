import { expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { playExample } from '@tabletop/18xx/scenarios'
import {
    EighteenThirtyTwoTileSet,
    mergerDecision,
    type EighteenThirtyTwoState
} from '@tabletop/1832'
import { EighteenThirtyTwoScenarios } from '@tabletop/1832/scenarios'
import { EighteenThirtyTwoPresentation } from './presentation.js'

function joinCharlestonAndSavannahInPhase4(state: EighteenThirtyTwoState) {
    state.phaseId = '4'
    state.tileInventory = EighteenThirtyTwoTileSet.createInventory([
        { locationId: 'T29', definitionId: '18xx:57', rotation: 0 },
        { locationId: 'U28', definitionId: '18xx:57', rotation: 0 }
    ])
}

it('follows the merger phase as the game records it', () => {
    const [mergerPhase] = EighteenThirtyTwoPresentation.titleRounds ?? []
    assertExists(mergerPhase, '1832 has merger phases')
    const play = playExample(
        EighteenThirtyTwoScenarios,
        'trading',
        3,
        joinCharlestonAndSavannahInPhase4
    )
    for (let turn = 0; turn < 3; turn++) play.act('FinishStockTurn')
    expect(mergerPhase.inProgress(play.state)).toBe(true)
    for (let decision = mergerDecision(play.state); decision; decision = mergerDecision(play.state))
        play.act('PassMerger', {}, decision.playerId)
    expect(mergerPhase.inProgress(play.state)).toBe(false)
    const marks = play.processed.flatMap((action) => [
        ...(mergerPhase.starts(action) ? ['MP starts'] : []),
        ...(mergerPhase.ends(action) ? ['MP ends'] : [])
    ])
    expect(marks).toEqual(['MP starts', 'MP ends'])
})
