import { describe, expect, it } from 'vitest'
import * as Value from 'typebox/value'
import * as Type from 'typebox'
import { DateType, jsonDateReviver } from './typebox.js'

describe('Chat Message Data Object Tests', () => {
    it('converts dates', () => {
        type ObjectWithDate = Type.Static<typeof ObjectWithDate>
        const ObjectWithDate = Type.Object({
            timestamp: DateType()
        })

        const dateString = '2024-06-10T12:34:56.789Z'
        const data = {
            timestamp: dateString
        }

        const converted = Value.Convert(ObjectWithDate, data) as ObjectWithDate
        expect(converted.timestamp instanceof Date).toBe(true)
    })

    it('converts composite dates', () => {
        type ObjectWithDate = Type.Static<typeof ObjectWithDate>
        const ObjectWithDate = Type.Object({
            timestamp: DateType()
        })

        type CompositeDate = Type.Static<typeof CompositeDate>
        const CompositeDate = Type.Evaluate(
            Type.Intersect([
                ObjectWithDate,
                Type.Object({
                    foo: Type.String()
                })
            ])
        )

        const dateString = '2024-06-10T12:34:56.789Z'
        const data = {
            timestamp: dateString,
            foo: 'bar'
        }

        const converted = Value.Convert(CompositeDate, data) as CompositeDate
        expect(converted.timestamp instanceof Date).toBe(true)
    })
})

describe('jsonDateReviver', () => {
    const Schema = Type.Object({
        name: Type.String(),
        createdAt: DateType(),
        finishedAt: Type.Optional(DateType()),
        turns: Type.Record(Type.String(), DateType()),
        moves: Type.Array(Type.Object({ at: DateType(), note: Type.String() }))
    })
    const revive = jsonDateReviver(Schema)

    it("turns the strings at the schema's Date fields back into Dates", () => {
        const at = new Date('2026-12-05T10:00:00.000Z')
        const value: unknown = JSON.parse(
            JSON.stringify({
                name: '2026-12-05T10:00:00.000Z',
                createdAt: at,
                turns: { p1: at },
                moves: [{ at, note: 'x' }]
            })
        )
        revive(value)
        expect(value).toEqual({
            name: '2026-12-05T10:00:00.000Z',
            createdAt: at,
            turns: { p1: at },
            moves: [{ at, note: 'x' }]
        })
        expect(value).not.toHaveProperty('finishedAt')
    })

    it('leaves values of the wrong shape for a check to refuse', () => {
        const value = { createdAt: 5, turns: 'none', moves: {} }
        revive(value)
        expect(value).toEqual({ createdAt: 5, turns: 'none', moves: {} })
    })

    it('leaves unparseable date strings untouched instead of producing Invalid Date', () => {
        const value = { name: 'x', createdAt: 'not-a-date', turns: {}, moves: [] }
        revive(value)
        expect(value.createdAt).toBe('not-a-date')
        expect(Value.Check(Schema, value)).toBe(false)
    })

    it('refuses a schema with a Date inside a union', () => {
        expect(() =>
            jsonDateReviver(Type.Object({ at: Type.Union([DateType(), Type.Null()]) }))
        ).toThrow('Dates inside anyOf')
    })
})
