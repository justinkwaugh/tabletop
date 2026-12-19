import * as Type from 'typebox'

// ------------------------------------------------------------------
// Definition
// ------------------------------------------------------------------
export class TDate extends Type.Base<globalThis.Date> {
    constructor(public readonly format = 'date-time') {
        super()
    }
    public override Check(value: unknown): value is globalThis.Date {
        return value instanceof globalThis.Date
    }

    public override Errors(value: unknown): object[] {
        return this.Check(value) ? [] : [{ message: 'must be Date' }]
    }

    public override Create(): globalThis.Date {
        return new globalThis.Date(0)
    }

    public override Clone(): TDate {
        return new TDate(this.format)
    }

    public override Convert(value: unknown): unknown {
        if (typeof value === 'string' || typeof value === 'number') {
            const date = new Date(value)
            if (!isNaN(date.getTime())) {
                return date
            }
        }
        return value
    }
}

// ------------------------------------------------------------------
// Factory
// ------------------------------------------------------------------
export function DateType(): TDate {
    return new TDate()
}

// ------------------------------------------------------------------
// JSON dates
// ------------------------------------------------------------------
type DatePlan = 'date' | { properties: Map<string, DatePlan>; values?: DatePlan; items?: DatePlan }

/**
 * Turns the ISO strings JSON left at a schema's Date fields back into Dates, in place. Far cheaper
 * than Value.Convert for values that were valid when written; anything else is left for a check.
 * Throws for a schema with a Date inside a union, which this cannot place.
 */
export function jsonDateReviver(schema: Type.TSchema): (value: unknown) => void {
    const plan = datePlan(schema)
    return (value) => {
        if (plan) reviveDates(plan, value)
    }
}

function datePlan(schema: unknown): DatePlan | undefined {
    if (schema instanceof TDate) return 'date'
    if (!isRecord(schema)) return undefined
    for (const keyword of ['anyOf', 'oneOf', 'allOf']) {
        const branches = schema[keyword]
        if (Array.isArray(branches) && branches.some((branch) => datePlan(branch))) {
            throw new Error(`Dates inside ${keyword} are not revived from JSON`)
        }
    }
    const properties = new Map<string, DatePlan>()
    if (isRecord(schema.properties)) {
        for (const [key, property] of Object.entries(schema.properties)) {
            const plan = datePlan(property)
            if (plan) properties.set(key, plan)
        }
    }
    const values = isRecord(schema.patternProperties)
        ? Object.values(schema.patternProperties)
              .map(datePlan)
              .find((plan) => plan)
        : undefined
    const items = datePlan(schema.items)
    if (properties.size === 0 && !values && !items) return undefined
    return { properties, values, items }
}

function reviveDates(plan: DatePlan, value: unknown): void {
    if (plan === 'date') return
    if (Array.isArray(value)) {
        if (plan.items)
            for (let index = 0; index < value.length; index++) {
                value[index] = revived(plan.items, value[index])
            }
        return
    }
    if (!isRecord(value)) return
    for (const [key, child] of plan.properties) {
        if (key in value) value[key] = revived(child, value[key])
    }
    if (plan.values)
        for (const key of Object.keys(value)) value[key] = revived(plan.values, value[key])
}

function revived(plan: DatePlan, value: unknown): unknown {
    if (plan !== 'date') {
        reviveDates(plan, value)
        return value
    }
    if (typeof value !== 'string') return value
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}
