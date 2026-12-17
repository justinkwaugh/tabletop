import { describe, expect, it } from 'vitest'
import { Discipline, MigrationOutcome, type Migration } from '@tabletop/bridges-of-shangri-la'
import {
    arrivedScholars,
    eliminatedScholars,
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
            { discipline: Discipline.Book, playerId: 'black', shows: 'master' },
            { discipline: Discipline.Mask, playerId: 'white', shows: 'student' },
            { discipline: Discipline.Claw, playerId: 'blue', shows: 'master' },
            { discipline: Discipline.Moon, playerId: 'blue', shows: 'master' }
        ])
    })

    it('tells which rivals a stronger origin eliminated from the destination', () => {
        expect(eliminatedScholars(migration)).toEqual([
            { discipline: Discipline.Book, playerId: 'white', shows: 'master' },
            { discipline: Discipline.Moon, playerId: 'red', shows: 'stack' }
        ])
    })

    it('tells which students a stronger destination eliminated from the origin', () => {
        const weaker: Migration = {
            originStronger: false,
            origin: { scholars: 5, masters: 4 },
            destination: { scholars: 8, masters: 5 },
            migrants: [
                { discipline: Discipline.Eye, playerId: 'red', outcome: MigrationOutcome.Settles },
                {
                    discipline: Discipline.Mask,
                    playerId: 'white',
                    outcome: MigrationOutcome.Returns
                },
                { discipline: Discipline.Moon, playerId: 'blue', outcome: MigrationOutcome.Returns }
            ],
            peace: []
        }
        expect(arrivedScholars(weaker)).toEqual([
            { discipline: Discipline.Eye, playerId: 'red', shows: 'master' }
        ])
        expect(eliminatedScholars(weaker)).toEqual([
            { discipline: Discipline.Mask, playerId: 'white', shows: 'student' },
            { discipline: Discipline.Moon, playerId: 'blue', shows: 'student' }
        ])
        expect(returnedScholars(weaker)).toEqual([])
    })

    it('tells which students found their own master and student already there', () => {
        expect(returnedScholars(migration)).toEqual([
            { discipline: Discipline.Eye, playerId: 'red', shows: 'student' }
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
