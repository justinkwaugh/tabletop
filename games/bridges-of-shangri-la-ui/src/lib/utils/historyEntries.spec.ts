import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import {
    ActionType,
    Discipline,
    MigrationOutcome,
    type BeginJourney,
    type PlaceMaster,
    type RecruitStudents
} from '@tabletop/bridges-of-shangri-la'
import { actionsSinceOwn, marksOf } from './boardMarks.js'
import { describeAction } from './describeAction.js'
import { historyTurns } from './historyEntries.js'

const nameOf = (playerId: string) => playerId

let count = 0
function base(playerId: string) {
    return {
        id: `action-${count}`,
        index: count++,
        gameId: 'game',
        source: ActionSource.User,
        playerId
    }
}

function place(playerId: string, village: number): PlaceMaster {
    return {
        ...base(playerId),
        type: ActionType.PlaceMaster,
        placement: { village, masterType: Discipline.Eye }
    }
}

function recruit(playerId: string, masterType: Discipline): RecruitStudents {
    return {
        ...base(playerId),
        type: ActionType.RecruitStudents,
        placement: { village: 2, masterType }
    }
}

const migration: BeginJourney = {
    ...base('alice'),
    type: ActionType.BeginJourney,
    from: 2,
    to: 1,
    metadata: {
        originStronger: true,
        origin: { scholars: 6, masters: 4 },
        destination: { scholars: 6, masters: 3 },
        migrants: [
            {
                discipline: Discipline.Book,
                playerId: 'alice',
                outcome: MigrationOutcome.Displaces,
                displaced: { playerId: 'bob', scholars: 2 }
            },
            {
                discipline: Discipline.Moon,
                playerId: 'bob',
                outcome: MigrationOutcome.Returns
            }
        ],
        peace: [2]
    }
}

describe('history', () => {
    it('keeps both students recruited in a turn together', () => {
        const turns = historyTurns(
            [recruit('alice', Discipline.Book), recruit('alice', Discipline.Moon), place('bob', 3)],
            0,
            nameOf
        )
        expect(turns.map(({ playerId, lines }) => [playerId, lines.length])).toEqual([
            ['alice', 2],
            ['bob', 1]
        ])
    })

    it('marks off the deployment', () => {
        const actions = [place('alice', 0), place('bob', 1), place('alice', 0)]
        const turns = historyTurns(
            actions.map((action, index) => ({ ...action, index })),
            2,
            nameOf
        )
        expect(turns.map(({ deployment }) => deployment)).toEqual([true, true, false])
    })

    it('leaves a migration to be told from its action', () => {
        expect(describeAction(migration, nameOf)).toEqual({ kind: 'migration', action: migration })
    })
})

describe('board marks', () => {
    it('show the arrivals and the bridge they crossed', () => {
        expect(marksOf([migration])).toEqual({
            slots: [{ village: 1, masterType: Discipline.Book }],
            crossings: [{ from: 2, to: 1, playerId: 'alice' }]
        })
    })

    it("cover what others did since the player's last action", () => {
        const theirs = [place('bob', 3), place('carol', 4)]
        expect(actionsSinceOwn([place('alice', 2), ...theirs], 'alice')).toEqual(theirs)
        expect(actionsSinceOwn([place('alice', 2), ...theirs], undefined)).toEqual(theirs.slice(1))
    })
})
