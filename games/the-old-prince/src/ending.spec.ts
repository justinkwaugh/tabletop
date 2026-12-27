import { expect, it } from 'vitest'
import { finalWealth } from '@tabletop/18xx'
import { exampleGame } from '@tabletop/18xx/scenarios'
import { TheOldPrinceEndingRules } from './endingRules.js'
import { TheOldPrinceScenarios } from './scenarios/index.js'

it('ends after the operating set that follows the first D', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'diesel')
    expect(TheOldPrinceEndingRules.trigger(state)).toBeUndefined()
    state.phaseId = 'D'
    expect(TheOldPrinceEndingRules.trigger(state)).toEqual({
        reason: 'First D',
        finalOperatingSet: state.operatingSet!.number + 1
    })
})

it('values PEIR shares at $80 and counts Union Bank’s holdings once, for its owner', () => {
    const { state } = exampleGame(TheOldPrinceScenarios)
    const wealth = finalWealth(state, TheOldPrinceEndingRules)
    const union = state.certificates.find((certificate) => certificate.companyId === 'UB')!
    if (union.owner.kind !== 'player') throw Error('Expected a player to own Union Bank')
    const ownerId = union.owner.playerId
    const owner = wealth.find((player) => player.playerId === ownerId)!
    const unionItems = owner.items.filter((item) => item.label.startsWith('Union Bank:'))
    expect(unionItems.find((item) => item.assetId === 'cash:company:UB')!.value).toBe(40)
    expect(owner.items.some((item) => item.assetId === union.id)).toBe(false)
    const items = wealth.flatMap((player) => player.items)
    expect(
        unionItems.every(
            (unionItem) => items.filter((item) => item.assetId === unionItem.assetId).length === 1
        )
    ).toBe(true)
    const peir = items.filter((item) =>
        state.certificates.some(
            (certificate) => certificate.id === item.assetId && certificate.companyId === 'PEIR'
        )
    )
    expect(peir.length).toBeGreaterThan(0)
    expect(peir.every((item) => item.value === 80)).toBe(true)
})
