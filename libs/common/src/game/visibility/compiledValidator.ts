import * as Type from 'typebox'
import { Compile, type Validator } from 'typebox/compile'

export function isObject(value: unknown): value is object {
    return typeof value === 'object' && value !== null
}

export function isObjectValue(value: unknown): value is Record<string, unknown> {
    return isObject(value) && !Array.isArray(value)
}

export const emptyDefinitions: Type.TProperties = {}

export function getOrCreate<K, V>(
    store: { get(key: K): V | undefined; set(key: K, value: V): unknown },
    key: K,
    create: () => V
): V {
    let value = store.get(key)
    if (value === undefined) {
        value = create()
        store.set(key, value)
    }
    return value
}

const evaluatedIntersects = new WeakMap<Type.TIntersect, Type.TSchema>()

// Type.Evaluate rebuilds the whole intersected schema; projection meets the same ones on every value.
export function evaluateIntersect(schema: Type.TIntersect): Type.TSchema {
    let evaluated = evaluatedIntersects.get(schema)
    if (evaluated === undefined) {
        evaluated = Type.Evaluate(schema)
        evaluatedIntersects.set(schema, evaluated)
    }
    return evaluated
}

export function isEnumerableOwnProperty(value: object, key: string): boolean {
    return Object.prototype.propertyIsEnumerable.call(value, key)
}

interface CompiledCheckProperty {
    readonly key: string
    readonly required: boolean
    readonly optional: boolean
    readonly node: CompiledCheckNode
}

export type CompiledCheckNode =
    | { readonly kind: 'string' | 'number' | 'integer' | 'boolean' | 'null' }
    | { readonly kind: 'literal'; readonly value: string | number | boolean }
    | { readonly kind: 'leaf'; readonly schema: Type.TSchema; validator: Validator | undefined }
    | {
          readonly kind: 'object'
          readonly properties: readonly CompiledCheckProperty[]
          readonly declaredKeys: ReadonlySet<string>
          readonly additionalProperties: 'allow' | 'forbid' | CompiledCheckNode
      }
    | {
          readonly kind: 'array'
          readonly items: CompiledCheckNode
          readonly minItems: number | undefined
          readonly maxItems: number | undefined
      }
    | {
          readonly kind: 'record'
          readonly pattern: RegExp | undefined
          readonly value: CompiledCheckNode
      }

const metadataKeywords = new Set([
    'title',
    'description',
    '$id',
    'default',
    'examples',
    'readOnly',
    'writeOnly'
])
const objectCheckKeywords = new Set([
    ...metadataKeywords,
    'type',
    'properties',
    'required',
    'additionalProperties'
])
const arrayCheckKeywords = new Set([...metadataKeywords, 'type', 'items', 'minItems', 'maxItems'])
const recordCheckKeywords = new Set([
    ...metadataKeywords,
    'type',
    'patternProperties',
    'additionalProperties'
])
const primitiveCheckKeywords = new Set([...metadataKeywords, 'type'])
const lineTerminator = /[\n\r\u2028\u2029]/

export class CompiledSchemaValidator {
    static compile(schema: Type.TSchema): CompiledCheckNode {
        if (
            Type.IsCyclic(schema) ||
            Type.IsRef(schema) ||
            Type.IsThis(schema) ||
            Type.IsRefine(schema) ||
            Type.IsBase(schema)
        ) {
            return { kind: 'leaf', schema, validator: undefined }
        }
        if (Type.IsIntersect(schema)) {
            const evaluated = evaluateIntersect(schema)
            if (!Type.IsIntersect(evaluated)) return CompiledSchemaValidator.compile(evaluated)
            return { kind: 'leaf', schema, validator: undefined }
        }
        if (Type.IsLiteral(schema)) {
            const literal = schema.const
            if (
                (typeof literal === 'string' ||
                    typeof literal === 'number' ||
                    typeof literal === 'boolean') &&
                Object.keys(schema).every(
                    (key) => key === 'const' || key === 'type' || metadataKeywords.has(key)
                )
            ) {
                return { kind: 'literal', value: literal }
            }
            return { kind: 'leaf', schema, validator: undefined }
        }
        if (CompiledSchemaValidator.hasOnlyKeywords(schema, primitiveCheckKeywords)) {
            if (Type.IsString(schema)) return { kind: 'string' }
            if (Type.IsInteger(schema)) return { kind: 'integer' }
            if (Type.IsNumber(schema)) return { kind: 'number' }
            if (Type.IsBoolean(schema)) return { kind: 'boolean' }
            if (Type.IsNull(schema)) return { kind: 'null' }
        }
        if (
            Type.IsObject(schema) &&
            CompiledSchemaValidator.hasOnlyKeywords(schema, objectCheckKeywords)
        ) {
            const rawAdditional: unknown = Reflect.get(schema, 'additionalProperties')
            let additionalProperties: 'allow' | 'forbid' | CompiledCheckNode = 'allow'
            if (rawAdditional === false) {
                additionalProperties = 'forbid'
            } else if (Type.IsSchema(rawAdditional)) {
                additionalProperties = CompiledSchemaValidator.compile(rawAdditional)
            } else if (rawAdditional !== undefined && rawAdditional !== true) {
                return { kind: 'leaf', schema, validator: undefined }
            }
            const requiredSet = new Set(Array.isArray(schema.required) ? schema.required : [])
            const declaredKeys = new Set<string>()
            const properties: CompiledCheckProperty[] = []
            for (const [key, propSchema] of Object.entries(schema.properties)) {
                declaredKeys.add(key)
                properties.push({
                    key,
                    required: requiredSet.has(key),
                    optional: Type.IsOptional(propSchema),
                    node: CompiledSchemaValidator.compile(propSchema)
                })
            }
            return { kind: 'object', properties, declaredKeys, additionalProperties }
        }
        if (
            Type.IsArray(schema) &&
            CompiledSchemaValidator.hasOnlyKeywords(schema, arrayCheckKeywords) &&
            Type.IsSchema(schema.items)
        ) {
            const rawMin: unknown = Reflect.get(schema, 'minItems')
            const rawMax: unknown = Reflect.get(schema, 'maxItems')
            return {
                kind: 'array',
                items: CompiledSchemaValidator.compile(schema.items),
                minItems: typeof rawMin === 'number' ? rawMin : undefined,
                maxItems: typeof rawMax === 'number' ? rawMax : undefined
            }
        }
        if (
            Type.IsRecord(schema) &&
            CompiledSchemaValidator.hasOnlyKeywords(schema, recordCheckKeywords)
        ) {
            const patterns = Object.keys(schema.patternProperties)
            if (
                patterns.length === 1 &&
                Reflect.get(schema, 'additionalProperties') === undefined
            ) {
                const rawPattern = patterns[0]
                const pattern =
                    rawPattern === '^(.*)$' || rawPattern === '^.*$'
                        ? undefined
                        : new RegExp(rawPattern)
                return {
                    kind: 'record',
                    pattern,
                    value: CompiledSchemaValidator.compile(Type.RecordValue(schema))
                }
            }
        }
        return { kind: 'leaf', schema, validator: undefined }
    }

    static check(
        node: CompiledCheckNode,
        value: unknown,
        valid: Map<object, WeakSet<object>>
    ): boolean {
        switch (node.kind) {
            case 'string':
                return typeof value === 'string'
            case 'number':
                return typeof value === 'number' && Number.isFinite(value)
            case 'integer':
                return typeof value === 'number' && Number.isInteger(value)
            case 'boolean':
                return typeof value === 'boolean'
            case 'null':
                return value === null
            case 'literal':
                return value === node.value
            case 'leaf': {
                const isObj = isObject(value)
                if (isObj && valid.get(node)?.has(value)) return true
                if (node.validator === undefined) {
                    node.validator = Compile(node.schema)
                }
                if (!node.validator.Check(value)) return false
                if (isObj) getOrCreate(valid, node, () => new WeakSet()).add(value)
                return true
            }
            case 'object': {
                if (!isObjectValue(value)) return false
                if (valid.get(node)?.has(value)) return true
                let seenDeclared = 0
                const properties = node.properties
                for (let i = 0; i < properties.length; i++) {
                    const prop = properties[i]
                    if (!Object.hasOwn(value, prop.key)) {
                        if (prop.required) return false
                        continue
                    }
                    seenDeclared++
                    const raw = value[prop.key]
                    if (raw === undefined && prop.optional) continue
                    if (!CompiledSchemaValidator.check(prop.node, raw, valid)) return false
                }
                const additional = node.additionalProperties
                if (additional !== 'allow') {
                    const ownKeys = Object.getOwnPropertyNames(value)
                    if (ownKeys.length > seenDeclared) {
                        if (additional === 'forbid') return false
                        for (let i = 0; i < ownKeys.length; i++) {
                            const key = ownKeys[i]
                            if (node.declaredKeys.has(key)) continue
                            if (!CompiledSchemaValidator.check(additional, value[key], valid)) {
                                return false
                            }
                        }
                    }
                }
                getOrCreate(valid, node, () => new WeakSet()).add(value)
                return true
            }
            case 'array': {
                if (!Array.isArray(value)) return false
                if (node.minItems !== undefined && value.length < node.minItems) return false
                if (node.maxItems !== undefined && value.length > node.maxItems) return false
                if (valid.get(node)?.has(value)) return true
                for (let i = 0; i < value.length; i++) {
                    if (!CompiledSchemaValidator.check(node.items, value[i], valid)) return false
                }
                getOrCreate(valid, node, () => new WeakSet()).add(value)
                return true
            }
            case 'record': {
                if (!isObjectValue(value)) return false
                if (valid.get(node)?.has(value)) return true
                const keys = Object.keys(value)
                for (let i = 0; i < keys.length; i++) {
                    const key = keys[i]
                    if (
                        node.pattern === undefined
                            ? lineTerminator.test(key)
                            : !node.pattern.test(key)
                    ) {
                        continue
                    }
                    if (!CompiledSchemaValidator.check(node.value, value[key], valid)) return false
                }
                getOrCreate(valid, node, () => new WeakSet()).add(value)
                return true
            }
        }
    }

    private static hasOnlyKeywords(schema: object, allowed: ReadonlySet<string>): boolean {
        for (const key of Object.keys(schema)) {
            if (!allowed.has(key)) return false
        }
        return true
    }
}
