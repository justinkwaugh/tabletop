import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType, EmployeeType, type EndTurn } from '@tabletop/food-chain-magnate'
import {
    borrowedHiresText,
    hireToTrainText,
    idleTrainingText,
    oneWayText,
    tell
} from './describe.js'

describe('the warning about hires from an empty stock', () => {
    it('names the one card and what happens to it', () => {
        expect(borrowedHiresText([EmployeeType.KitchenTrainee])).toBe(
            'You hired a kitchen trainee with none left in the supply. Train it today or you lose it.'
        )
        expect(borrowedHiresText([EmployeeType.ErrandBoy])).toBe(
            'You hired an errand boy with none left in the supply. Train it today or you lose it.'
        )
    })

    it('counts cards of a kind and speaks of them together', () => {
        expect(
            borrowedHiresText([
                EmployeeType.KitchenTrainee,
                EmployeeType.ErrandBoy,
                EmployeeType.KitchenTrainee
            ])
        ).toBe(
            'You hired 2 kitchen trainees and an errand boy with none left in the supply. Train them today or you lose them.'
        )
    })
})

describe('the warning about trainings nobody on the beach can take', () => {
    it('says a trainer has no one at all', () => {
        expect(idleTrainingText({ trainings: 1, taken: 0 })).toBe(
            'Your trainer has no one on the beach to train. Only someone you hire today could be trained.'
        )
        expect(idleTrainingText({ trainings: 3, taken: 0 })).toBe(
            'Your trainers have no one on the beach to train. Only someone you hire today could be trained.'
        )
    })

    it('counts the trainings left over', () => {
        expect(idleTrainingText({ trainings: 2, taken: 1 })).toBe(
            'You have 2 trainings today, but the staff on the beach can use only 1. The other can go only to someone you hire today.'
        )
        expect(idleTrainingText({ trainings: 4, taken: 1 })).toBe(
            'You have 4 trainings today, but the staff on the beach can use only 1. The other 3 can go only to someone you hire today.'
        )
    })
})

describe('the reminder to hire someone a trainer can train', () => {
    it('counts the trainings waiting', () => {
        expect(hireToTrainText(1)).toBe(
            'A trainer has no one on the beach to train. Hire someone who can be trained.'
        )
        expect(hireToTrainText(2)).toBe(
            '2 trainings have no one on the beach to take them. Hire people who can be trained.'
        )
    })
})

describe('a campaign tile that lies only one way', () => {
    it('says what the rules hold against turning it', () => {
        expect(oneWayText('That is out of this marketeer’s range')).toBe(
            'It fits only this way on this square: turned, it would be out of this marketeer’s range.'
        )
        expect(oneWayText('A campaign needs empty squares')).toContain('squares that are taken')
    })

    it('still says so when the reason is one it has no words for', () => {
        expect(oneWayText('Something new')).toBe('It fits only this way on this square.')
    })
})

describe('a card hired from an empty stock and never trained', () => {
    function endOfDay(untrained: EmployeeType[]): EndTurn {
        return {
            id: 'a1',
            gameId: 'g1',
            type: ActionType.EndTurn,
            source: ActionSource.User,
            playerId: 'flo',
            metadata: { untrained }
        }
    }

    it('is told with the action that moved past training', () => {
        expect(tell(endOfDay([EmployeeType.KitchenTrainee]))?.text).toBe(
            'ended the working day; the kitchen trainee hired from an empty supply left untrained'
        )
        expect(tell(endOfDay([EmployeeType.KitchenTrainee, EmployeeType.ErrandBoy]))?.text).toBe(
            'ended the working day; the kitchen trainee and errand boy hired from an empty supply left untrained'
        )
    })

    it('adds nothing when every hire was trained', () => {
        expect(tell(endOfDay([]))?.text).toBe('ended the working day')
    })
})
