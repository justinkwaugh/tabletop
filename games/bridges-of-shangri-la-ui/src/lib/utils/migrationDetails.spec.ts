import { describe, expect, it } from 'vitest'
import { Discipline, MigrationOutcome, type Migration } from '@tabletop/bridges-of-shangri-la'
import {
    arrivedScholars,
    peaceNote,
    returnedScholars,
    strongerVillage
} from './migrationDetails.js'

const migration: Migration = {
    originStronger: true,
    origin: { scholars: 9, masters: 5 },
    destination: { scholars: 5, masters: 4 },
    migrants: [
        {
            discipline: Discipline.Book,
            playerId: 'black',
            outcome: MigrationOutcome.Displaces,
            displaced: { playerId: 'white', scholars: 1 }
        },
        { discipline: Discipline.Mask, playerId: 'white', outcome: MigrationOutcome.Joins },
        { discipline: Discipline.Claw, playerId: 'blue', outcome: MigrationOutcome.Settles },
        { discipline: Discipline.Eye, playerId: 'red', outcome: MigrationOutcome.Returns },
        {
            discipline: Discipline.Moon,
            playerId: 'blue',
            outcome: MigrationOutcome.Displaces,
            displaced: { playerId: 'red', scholars: 2 }
        }
    ],
    peace: [2]
}

describe('migration details', () => {
    it('tells which scholars arrived, and as what', () => {
        expect(arrivedScholars(migration)).toEqual([
            { discipline: Discipline.Book, playerId: 'black', rank: 'master' },
            { discipline: Discipline.Mask, playerId: 'white', rank: 'student' },
            { discipline: Discipline.Claw, playerId: 'blue', rank: 'master' },
            { discipline: Discipline.Moon, playerId: 'blue', rank: 'master' }
        ])
    })

    it('tells every scholar that went back to a supply', () => {
        expect(returnedScholars(migration)).toEqual([
            { discipline: Discipline.Book, playerId: 'white', rank: 'master' },
            { discipline: Discipline.Eye, playerId: 'red', rank: 'student' },
            { discipline: Discipline.Moon, playerId: 'red', rank: 'master' },
            { discipline: Discipline.Moon, playerId: 'red', rank: 'student' }
        ])
    })

    it('says what made a village stronger', () => {
        const tied = { scholars: 5, masters: 5 }
        expect(strongerVillage(migration)).toBe('Origin stronger')
        expect(strongerVillage({ ...migration, origin: tied })).toBe(
            'Origin stronger, 5 masters to 4'
        )
        expect(
            strongerVillage({
                ...migration,
                originStronger: false,
                origin: tied,
                destination: tied
            })
        ).toBe('Destination stronger, tie')
    })

    it('says which village is at peace', () => {
        expect(peaceNote(migration, 2)).toBe('Origin at peace')
        expect(peaceNote(migration, 1)).toBe('Destination at peace')
        expect(peaceNote({ ...migration, peace: [2, 1] }, 2)).toBe('Both villages at peace')
        expect(peaceNote({ ...migration, peace: [] }, 2)).toBeUndefined()
    })
})
