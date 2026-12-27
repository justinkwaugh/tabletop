import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, BuildingType, Good, ProducerKind, Saint } from '@tabletop/antiquity'
import { undoableStagedSelection } from '@tabletop/frontend-components'
import { restaged } from './restaged.js'
import { STAGES, type Selection } from './stagedSelection.js'

function action<T extends object>(details: T): GameAction & T {
    return {
        id: 'a',
        gameId: 'g',
        type: '',
        source: ActionSource.User,
        playerId: 'ann',
        ...details
    }
}

function undoSteps(from: Selection | undefined): string[][] {
    let selection = from ?? {}
    const staged = undoableStagedSelection(
        STAGES,
        () => selection,
        (next) => {
            selection = next
        }
    )
    const steps: string[][] = []
    while (staged.hasManual() && steps.length < 9) {
        steps.push(STAGES.filter((stage) => selection[stage] !== undefined))
        staged.undo()
    }
    return steps
}

const place = { cityId: 'city-1', x: 2, y: 3, turn: 1 } as const

describe('what an undone press leaves in hand', () => {
    it('takes a house back into the hand, with what was paid for it', () => {
        const order = {
            building: BuildingType.House,
            house: 8,
            placement: place,
            payment: [Good.Grain]
        }
        const selection = restaged(action({ type: ActionType.Build, order }))
        expect(selection?.tool?.value).toEqual({
            kind: 'building',
            building: BuildingType.House,
            house: 8
        })
        expect(selection?.payment?.value).toEqual([Good.Grain])
        expect(undoSteps(selection)).toEqual([['tool', 'payment']])
    })

    it('leaves a piece that can be turned lying where it was', () => {
        const order = {
            building: BuildingType.Cathedral,
            saint: Saint.Nicolo,
            placement: place,
            payment: []
        }
        const selection = restaged(action({ type: ActionType.Build, order }))
        expect(selection?.citySpot?.value).toEqual({ placement: place })
        expect(undoSteps(selection)).toEqual([
            ['tool', 'saint', 'payment', 'citySpot'],
            ['tool', 'saint', 'payment'],
            ['tool']
        ])
    })

    it('takes a producer back into the hand', () => {
        const built = { kind: ProducerKind.Farm, good: Good.Grain, hex: '1,2' }
        expect(restaged(action({ type: ActionType.BuildProducer, ...built }))?.tool?.value).toEqual(
            {
                kind: 'producer',
                producer: ProducerKind.Farm,
                good: Good.Grain
            }
        )
    })

    it('gives back polluted hexes one at a time', () => {
        const selection = restaged(
            action({ type: ActionType.PlacePollution, hexes: ['0,1', '0,2'] })
        )
        expect(selection?.hexes?.value).toEqual(['0,1', '0,2'])
        expect(undoSteps(selection)).toHaveLength(2)
        expect(
            restaged(action({ type: ActionType.PlacePollution, hexes: ['0,1'] }))
        ).toBeUndefined()
    })
})
