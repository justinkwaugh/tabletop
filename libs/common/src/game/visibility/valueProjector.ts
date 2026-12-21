import * as Type from 'typebox'
import { Compile, type Validator } from 'typebox/compile'
import * as Value from 'typebox/value'
import { escapePointerSegment } from '../../util/jsonPointer.js'
import { SimultaneousAuctionVisibility } from '../components/auctions/simultaneous.js'
import type { GameConfig } from '../model/gameConfig.js'
import {
    CompiledSchemaProjector,
    type CompiledNode,
    type CompiledProjectorCompileHooks,
    type CompiledProjectorRunHooks,
    type CompiledRunState
} from './compiledProjector.js'
import {
    CompiledSchemaValidator,
    emptyDefinitions,
    evaluateIntersect,
    getOrCreate,
    isObject,
    isObjectValue,
    type CompiledCheckNode
} from './compiledValidator.js'
import { visitPolicyExpression, type PolicyExpression } from './policyExpression.js'
import { canViewSimultaneousAuctionBid } from '../components/auctions/simultaneousVisibility.js'
import {
    createProjectionSchema,
    EmptyArrayAdapter,
    getScopeName,
    getVisibilityMetadata,
    NeutralPrngAdapter,
    Policy,
    ScopeKey,
    type Metadata,
    type ProjectedSchema,
    type Redaction,
    type ScopeMetadata,
    visitVisibilityMetadata
} from './visibilitySchema.js'

const omitted = Symbol('omitted visibility value')
const customRedaction = Symbol('custom visibility redaction')
const unavailableProjectedValue = Symbol.for(
    '@tabletop/common.visibility.unavailable-projected-value'
)

export type Perspective = Type.Static<typeof Perspective>
export const Perspective = Type.Union([
    Type.Object({ kind: Type.Literal('player'), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal('spectator') })
])

export function perspectiveKey(perspective: Perspective): string {
    return perspective.kind === 'player' ? `player:${perspective.playerId}` : 'spectator'
}

export interface ProjectionContext {
    readonly config: Readonly<GameConfig>
}

export interface PolicyContext<Root> {
    readonly config?: Readonly<GameConfig>
    readonly perspective: Perspective
    readonly root: Readonly<Root>
    readonly value: unknown
    readonly parent: unknown
    readonly path: readonly (string | number)[]
    requireScope<Schema extends Type.TSchema & ScopeMetadata>(
        schema: Schema
    ): Readonly<Type.Static<Schema>>
}

export type PolicyResolver<Root> = (context: PolicyContext<Root>) => boolean
export type PolicyRegistry<Root> = Readonly<Record<string, PolicyResolver<Root>>>

export interface ProjectorOptions<Root> {
    readonly policies?: PolicyRegistry<Root>
}

type RedactionAdapter<Root> = (context: PolicyContext<Root>) => unknown
type RedactionAdapterRegistry<Root> = Readonly<Record<string, RedactionAdapter<Root>>>

interface ProjectionCacheBinding {
    readonly perspective: string
    readonly config: Readonly<GameConfig> | undefined
    configJson: string | undefined
}

export interface ProjectionCache {
    readonly entries: Map<object, WeakMap<object, unknown>>
    readonly valid: Map<object, WeakSet<object>>
    binding?: ProjectionCacheBinding
}

export function createProjectionCache(): ProjectionCache {
    return { entries: new Map(), valid: new Map() }
}

export interface ProjectOptions {
    readonly cache?: ProjectionCache
}

export interface ValueProjector<Canonical, Projected = unknown> {
    readonly schema: Type.TSchema
    project(
        value: Canonical,
        perspective: Perspective,
        context?: ProjectionContext,
        options?: ProjectOptions
    ): Projected
    /** Wraps hydrated state so game runtime code cannot use values unavailable to its Perspective. */
    guardForExecution<Value extends object>(
        value: Value,
        perspective: Perspective,
        context?: ProjectionContext
    ): Value
}

export class UnavailableProjectedValueError extends Error {
    constructor(readonly path: readonly (string | number)[]) {
        const pointer = path.length === 0 ? '/' : `/${path.map(escapePointerSegment).join('/')}`
        super(`Projected execution cannot access protected value at ${pointer}`)
        this.name = 'UnavailableProjectedValueError'
        Reflect.defineProperty(this, unavailableProjectedValue, { value: true })
    }
}

export function isUnavailableProjectedValueError(
    value: unknown
): value is UnavailableProjectedValueError {
    return isObject(value) && Reflect.get(value, unavailableProjectedValue) === true
}

interface TraversalContext<Root> {
    config?: Readonly<GameConfig>
    adapters: RedactionAdapterRegistry<Root>
    definitions: Type.TProperties
    parent?: unknown
    path: readonly (string | number)[]
    policies: PolicyRegistry<Root>
    perspective: Perspective
    recursiveSchema?: Type.TSchema
    root: Root
    scopes: readonly ScopeFrame[]
}

interface ScopeFrame {
    readonly name: string
    readonly value: unknown
}

export interface Projector<Schema extends Type.TSchema> extends ValueProjector<
    Type.Static<Schema>,
    Type.Static<ProjectedSchema<Schema>>
> {
    readonly schema: ProjectedSchema<Schema>
}

function findPolicy<Root>(
    policies: PolicyRegistry<Root>,
    name: string
): PolicyResolver<Root> | undefined {
    return Object.hasOwn(policies, name) ? policies[name] : undefined
}

function findRedactionAdapter<Root>(
    adapters: RedactionAdapterRegistry<Root>,
    name: string
): RedactionAdapter<Root> | undefined {
    return Object.hasOwn(adapters, name) ? adapters[name] : undefined
}

function isBuiltInPolicy(name: string): boolean {
    return (
        name === Policy.Public ||
        name === Policy.Actor ||
        name === Policy.Owner ||
        name === Policy.HostOnly ||
        name === SimultaneousAuctionVisibility.Policy.Bid
    )
}

function isPublicStateField(schema: Type.TSchema, field: string): boolean {
    if (getVisibilityMetadata(schema) !== undefined) return false
    if (Type.IsIntersect(schema)) {
        const evaluated = evaluateIntersect(schema)
        return !Type.IsIntersect(evaluated) && isPublicStateField(evaluated, field)
    }
    if (Type.IsUnion(schema))
        return schema.anyOf.every((branch) => isPublicStateField(branch, field))
    if (!Type.IsObject(schema) || !Object.hasOwn(schema.properties, field)) return false
    let protectedValue = false
    visitVisibilityMetadata(schema.properties[field], () => {
        protectedValue = true
    })
    return !protectedValue
}

function assertSupportedDeclarations<Root>(
    schema: Type.TSchema,
    policies: PolicyRegistry<Root>,
    adapters: RedactionAdapterRegistry<Root>
): boolean {
    let requiresConfig = false
    visitVisibilityMetadata(schema, (metadata) => {
        visitPolicyExpression(metadata.policy, (policy) => {
            if (typeof policy === 'string') {
                if (!isBuiltInPolicy(policy) && findPolicy(policies, policy) === undefined) {
                    throw Error(`No visibility policy registered for "${policy}"`)
                }
            } else if (policy.kind === 'configEquals') requiresConfig = true
            else if (!isPublicStateField(schema, policy.field)) {
                throw Error(
                    `Visibility state condition requires an unconditionally public field: ${policy.field}`
                )
            }
        })
        if (
            metadata.redaction.kind === 'replace' &&
            metadata.redaction.adapter !== EmptyArrayAdapter &&
            metadata.redaction.adapter !== NeutralPrngAdapter &&
            findRedactionAdapter(adapters, metadata.redaction.adapter) === undefined
        ) {
            throw Error(
                `No visibility redaction Adapter registered for "${metadata.redaction.adapter}"`
            )
        }
    })
    return requiresConfig
}

function childContext<Root>(
    context: TraversalContext<Root>,
    parent: unknown,
    segment: string | number
): TraversalContext<Root> {
    return {
        ...context,
        parent,
        path: [...context.path, segment]
    }
}

function enterScope<Root>(
    schema: Type.TSchema,
    value: unknown,
    context: TraversalContext<Root>
): TraversalContext<Root> {
    const name = getScopeName(schema)
    if (name === undefined) {
        return context
    }
    return {
        ...context,
        scopes: [...context.scopes, { name, value }]
    }
}

const scopeValidators = new WeakMap<Type.TSchema, Validator>()

function matchesScopeSchema<Schema extends Type.TSchema>(
    schema: Schema,
    value: unknown
): value is Type.Static<Schema> {
    let validator = scopeValidators.get(schema)
    if (validator === undefined) {
        validator = Compile(schema)
        scopeValidators.set(schema, validator)
    }
    return validator.Check(value)
}

function requireScope<Schema extends Type.TSchema & ScopeMetadata>(
    schema: Schema,
    scopes: readonly ScopeFrame[]
): Readonly<Type.Static<Schema>> {
    const name = getScopeName(schema)
    if (name === undefined) {
        throw Error(`Visibility scope schema does not declare ${ScopeKey}`)
    }
    for (let index = scopes.length - 1; index >= 0; index -= 1) {
        const frame = scopes[index]
        if (frame.name !== name) {
            continue
        }
        const value = frame.value
        if (!matchesScopeSchema(schema, value)) {
            throw Error(`Value in visibility scope "${name}" does not match its schema`)
        }
        return value
    }
    throw Error(`No enclosing visibility scope found for "${name}"`)
}

function createPolicyContext<Root>(
    value: unknown,
    context: TraversalContext<Root>
): PolicyContext<Root> {
    return {
        config: context.config,
        perspective: context.perspective,
        root: context.root,
        value,
        parent: context.parent,
        path: context.path,
        requireScope: <Schema extends Type.TSchema & ScopeMetadata>(schema: Schema) =>
            requireScope(schema, context.scopes)
    }
}

function evaluateSimplePolicy(
    policy: PolicyExpression,
    perspective: Perspective,
    parent: unknown,
    root: unknown
): boolean | undefined {
    if (policy === Policy.Public) return true
    if (policy === Policy.HostOnly) return false
    if (policy === Policy.Owner) {
        if (!isObjectValue(parent) || typeof parent.playerId !== 'string') {
            throw Error(
                `The "${Policy.Owner}" visibility policy requires the containing object to have a public playerId`
            )
        }
        return perspective.kind === 'player' && perspective.playerId === parent.playerId
    }
    if (policy === Policy.Actor) {
        if (!isObjectValue(root) || typeof root.playerId !== 'string') {
            throw Error(
                `The "${Policy.Actor}" visibility policy requires the projected root value to have a playerId`
            )
        }
        return perspective.kind === 'player' && perspective.playerId === root.playerId
    }
    return undefined
}

function evaluatePolicy<Root>(
    policy: PolicyExpression,
    value: unknown,
    context: TraversalContext<Root>,
    allowCustomPolicies = false
): boolean | undefined {
    if (typeof policy !== 'string') {
        if (policy.kind === 'anyOf') {
            let unknown = false
            for (const child of policy.policies) {
                const result = evaluatePolicy(child, value, context, allowCustomPolicies)
                if (result === true) return true
                unknown ||= result === undefined
            }
            return unknown ? undefined : false
        }
        if (policy.kind === 'configEquals') {
            if (context.config === undefined)
                throw Error('Visibility policy requires Game configuration')
            const configured = Object.hasOwn(context.config, policy.key)
                ? context.config[policy.key]
                : policy.defaultValue
            if (configured === undefined)
                throw Error(
                    `Visibility policy requires config option "${policy.key}" or an explicit default`
                )
            return configured === policy.value
        }
        return (
            isObjectValue(context.root) &&
            Object.hasOwn(context.root, policy.field) &&
            context.root[policy.field] === policy.value
        )
    }
    const simple = evaluateSimplePolicy(policy, context.perspective, context.parent, context.root)
    if (simple !== undefined) return simple
    if (policy === SimultaneousAuctionVisibility.Policy.Bid) {
        return canViewSimultaneousAuctionBid(createPolicyContext(value, context))
    }
    if (!allowCustomPolicies) return undefined
    const resolver = findPolicy(context.policies, policy)
    if (resolver === undefined) throw Error(`No visibility policy registered for "${policy}"`)
    return resolver(createPolicyContext(value, context))
}

function resolveReference(definitions: Type.TProperties, reference: string): Type.TSchema {
    const schema: unknown = Reflect.get(definitions, reference)
    if (!Type.IsSchema(schema)) {
        throw Error(`Cannot resolve visibility schema reference "${reference}"`)
    }
    return schema
}

interface GuardFrame {
    readonly schema: Type.TSchema
    readonly context: TraversalContext<unknown>
}

interface GuardedChild {
    readonly source: object
    readonly guarded: object
}

const visibilityMetadataPresence = new WeakMap<object, boolean>()

function containsVisibilityMetadata(schema: Type.TSchema): boolean {
    const cached = visibilityMetadataPresence.get(schema)
    if (cached !== undefined) {
        return cached
    }
    let found = false
    visitVisibilityMetadata(schema, () => {
        found = true
    })
    visibilityMetadataPresence.set(schema, found)
    return found
}

function arrayIndex(property: PropertyKey): number | undefined {
    if (typeof property !== 'string' || property === '') {
        return undefined
    }
    const index = Number(property)
    return Number.isSafeInteger(index) && index >= 0 && String(index) === property
        ? index
        : undefined
}

class ProjectedExecutionGuard {
    private readonly rawValues = new WeakMap<object, object>()

    constructor(
        private readonly perspective: Perspective,
        private readonly config?: Readonly<GameConfig>
    ) {}

    guard<Value extends object>(schema: Type.TSchema, value: Value): Value {
        const frame = this.prepareFrame(schema, value, {
            config: this.config,
            adapters: {},
            definitions: {},
            path: [],
            policies: {},
            perspective: this.perspective,
            root: Object.freeze({ ...value }),
            scopes: []
        })
        if (!this.requiresGuard(frame)) {
            return value
        }
        return this.createProxy(frame, value)
    }

    private prepareFrame(
        schema: Type.TSchema,
        value: unknown,
        context: TraversalContext<unknown>
    ): GuardFrame {
        const scopedContext = enterScope(schema, value, context)
        const metadata = getVisibilityMetadata(schema)
        if (metadata !== undefined) {
            // Custom policies may depend on canonical data absent from this projection. Only a
            // built-in policy whose answer is reproducible locally can prove access is safe.
            const policyResult = evaluatePolicy(metadata.policy, value, scopedContext)
            if (policyResult !== true) {
                throw new UnavailableProjectedValueError(scopedContext.path)
            }
        }

        if (value === undefined && Type.IsOptional(schema)) {
            return { schema, context: scopedContext }
        }
        if (Type.IsIntersect(schema)) {
            const evaluated = evaluateIntersect(schema)
            if (Type.IsIntersect(evaluated)) {
                throw new UnavailableProjectedValueError(scopedContext.path)
            }
            return this.prepareFrame(evaluated, value, scopedContext)
        }
        if (Type.IsUnion(schema)) {
            const matchingSchemas = schema.anyOf.filter(
                (candidate) =>
                    Value.Check(scopedContext.definitions, candidate, value) ||
                    Value.Check(scopedContext.definitions, createProjectionSchema(candidate), value)
            )
            if (matchingSchemas.length !== 1) {
                throw new UnavailableProjectedValueError(scopedContext.path)
            }
            return this.prepareFrame(matchingSchemas[0], value, scopedContext)
        }
        if (Type.IsCyclic(schema)) {
            const recursiveSchema = resolveReference(schema.$defs, schema.$ref)
            return this.prepareFrame(recursiveSchema, value, {
                ...scopedContext,
                definitions: schema.$defs,
                recursiveSchema
            })
        }
        if (Type.IsRef(schema)) {
            return this.prepareFrame(
                resolveReference(scopedContext.definitions, schema.$ref),
                value,
                scopedContext
            )
        }
        if (Type.IsThis(schema)) {
            if (scopedContext.recursiveSchema === undefined) {
                throw new UnavailableProjectedValueError(scopedContext.path)
            }
            return this.prepareFrame(scopedContext.recursiveSchema, value, scopedContext)
        }
        return { schema, context: scopedContext }
    }

    private createProxy<Value extends object>(frame: GuardFrame, value: Value): Value {
        const memberSchema = Type.IsArray(frame.schema)
            ? frame.schema.items
            : Type.IsRecord(frame.schema)
              ? Type.RecordValue(frame.schema)
              : undefined
        if (memberSchema !== undefined && this.canOmitMember(memberSchema, frame.context)) {
            throw new UnavailableProjectedValueError(frame.context.path)
        }
        const children = new Map<PropertyKey, GuardedChild>()
        const guarded = new Proxy(value, {
            get: (target, property, receiver) => {
                const child = this.childFrame(frame, target, property)
                if (child === undefined) {
                    return Reflect.get(target, property, receiver)
                }
                const childValue = Reflect.get(target, property, receiver)
                if (isObject(childValue)) {
                    const existing = children.get(property)
                    if (existing?.source === childValue) {
                        return existing.guarded
                    }
                }
                const guardedChild = this.guardValue(child, childValue)
                if (isObject(childValue) && isObject(guardedChild)) {
                    children.set(property, { source: childValue, guarded: guardedChild })
                }
                return guardedChild
            },
            set: (target, property, nextValue) => {
                const child = this.childFrame(frame, target, property)
                const rawValue = this.unwrap(nextValue)
                if (child !== undefined) {
                    this.prepareFrame(child.schema, rawValue, child.context)
                }
                children.delete(property)
                return Reflect.set(target, property, rawValue, target)
            },
            has: (target, property) => {
                this.assertPropertyAccess(frame, target, property)
                return Reflect.has(target, property)
            },
            deleteProperty: (target, property) => {
                this.assertPropertyAccess(frame, target, property)
                children.delete(property)
                return Reflect.deleteProperty(target, property)
            },
            defineProperty: (target, property, descriptor) => {
                const child = this.childFrame(frame, target, property)
                if (child !== undefined) {
                    const nextValue = Object.hasOwn(descriptor, 'value')
                        ? descriptor.value
                        : Reflect.get(target, property)
                    this.prepareFrame(child.schema, nextValue, child.context)
                }
                children.delete(property)
                return Reflect.defineProperty(target, property, descriptor)
            },
            getOwnPropertyDescriptor: (target, property) => {
                this.assertPropertyAccess(frame, target, property)
                return Reflect.getOwnPropertyDescriptor(target, property)
            },
            ownKeys: (target) => {
                this.assertKeyEnumeration(frame, target)
                return Reflect.ownKeys(target)
            }
        })
        this.rawValues.set(guarded, value)
        return guarded
    }

    private canOmitMember(
        schema: Type.TSchema,
        context: TraversalContext<unknown>,
        visited = new Set<Type.TSchema>()
    ): boolean {
        if (visited.has(schema)) {
            return true
        }
        const ancestors = new Set(visited).add(schema)
        const metadata = getVisibilityMetadata(schema)
        if (metadata !== undefined) {
            const alwaysVisible =
                metadata.policy === Policy.Actor &&
                evaluatePolicy(metadata.policy, undefined, context) === true
            if (!alwaysVisible && metadata.redaction.kind === 'omit') {
                return true
            }
            if (
                !alwaysVisible &&
                (metadata.policy === Policy.HostOnly || metadata.policy === Policy.Actor)
            ) {
                return false
            }
        }
        if (Type.IsUnion(schema)) {
            return schema.anyOf.some((candidate) =>
                this.canOmitMember(candidate, context, ancestors)
            )
        }
        if (Type.IsIntersect(schema)) {
            const evaluated = evaluateIntersect(schema)
            return Type.IsIntersect(evaluated) || this.canOmitMember(evaluated, context, ancestors)
        }
        if (Type.IsCyclic(schema)) {
            const recursiveSchema = resolveReference(schema.$defs, schema.$ref)
            return this.canOmitMember(
                recursiveSchema,
                {
                    ...context,
                    definitions: schema.$defs,
                    recursiveSchema
                },
                ancestors
            )
        }
        if (Type.IsRef(schema)) {
            return this.canOmitMember(
                resolveReference(context.definitions, schema.$ref),
                context,
                ancestors
            )
        }
        if (Type.IsThis(schema)) {
            return (
                context.recursiveSchema === undefined ||
                this.canOmitMember(context.recursiveSchema, context, ancestors)
            )
        }
        return false
    }

    private guardValue(frame: GuardFrame, value: unknown): unknown {
        const prepared = this.prepareFrame(frame.schema, value, frame.context)
        if (!isObject(value) || !this.requiresGuard(prepared)) {
            return value
        }
        return this.createProxy(prepared, value)
    }

    private requiresGuard(frame: GuardFrame): boolean {
        return (
            containsVisibilityMetadata(frame.schema) ||
            Object.values(frame.context.definitions).some(containsVisibilityMetadata) ||
            (frame.context.recursiveSchema !== undefined &&
                containsVisibilityMetadata(frame.context.recursiveSchema))
        )
    }

    // A new array or object built from guarded members, such as a filtered collection, is copied
    // with raw members so the stored state holds no proxies and can still be cloned.
    private unwrap(value: unknown, copies = new Map<object, unknown>()): unknown {
        if (!isObject(value)) {
            return value
        }
        const raw = this.rawValues.get(value)
        if (raw !== undefined) {
            return raw
        }
        const prototype: unknown = Object.getPrototypeOf(value)
        const isPlain = Array.isArray(value) || prototype === Object.prototype || prototype === null
        if (!isPlain) {
            return value
        }
        if (copies.has(value)) {
            return copies.get(value)
        }
        copies.set(value, value)
        const entries = Object.entries(value)
        const unwrapped = entries.map(([key, member]) => [key, this.unwrap(member, copies)])
        if (unwrapped.every(([, member], index) => member === entries[index][1])) {
            return value
        }
        const copy: Record<string, unknown> = Array.isArray(value)
            ? []
            : Object.create(prototype as object | null)
        for (const [key, member] of unwrapped) {
            copy[key as string] = member
        }
        copies.set(value, copy)
        return copy
    }

    private assertPropertyAccess(frame: GuardFrame, target: object, property: PropertyKey) {
        const child = this.childFrame(frame, target, property)
        if (child !== undefined) {
            this.prepareFrame(child.schema, Reflect.get(target, property), child.context)
        }
    }

    private assertKeyEnumeration(frame: GuardFrame, target: object) {
        if (!Type.IsObject(frame.schema)) {
            return
        }
        const additionalProperties: unknown = Reflect.get(frame.schema, 'additionalProperties')
        if (
            Type.IsSchema(additionalProperties) &&
            this.canOmitMember(additionalProperties, frame.context)
        ) {
            throw new UnavailableProjectedValueError(frame.context.path)
        }
        for (const [property, schema] of Object.entries(frame.schema.properties)) {
            const context = childContext(frame.context, target, property)
            this.prepareFrame(schema, Reflect.get(target, property), context)
        }
    }

    private childFrame(
        frame: GuardFrame,
        target: object,
        property: PropertyKey
    ): GuardFrame | undefined {
        if (Type.IsObject(frame.schema) && typeof property === 'string') {
            const propertySchema = frame.schema.properties[property]
            if (Type.IsSchema(propertySchema)) {
                return {
                    schema: propertySchema,
                    context: childContext(frame.context, target, property)
                }
            }
            const additionalProperties: unknown = Reflect.get(frame.schema, 'additionalProperties')
            if (Type.IsSchema(additionalProperties)) {
                return {
                    schema: additionalProperties,
                    context: childContext(frame.context, target, property)
                }
            }
            return undefined
        }

        if (
            Type.IsRecord(frame.schema) &&
            typeof property === 'string' &&
            (Object.hasOwn(target, property) || !(property in Object.prototype))
        ) {
            return {
                schema: Type.RecordValue(frame.schema),
                context: childContext(frame.context, target, property)
            }
        }

        const index = arrayIndex(property)
        if (index === undefined) {
            return undefined
        }
        if (Type.IsArray(frame.schema)) {
            return {
                schema: frame.schema.items,
                context: childContext(frame.context, target, index)
            }
        }
        if (Type.IsTuple(frame.schema)) {
            const itemSchema = frame.schema.items[index]
            if (Type.IsSchema(itemSchema)) {
                return {
                    schema: itemSchema,
                    context: childContext(frame.context, target, index)
                }
            }
        }
        return undefined
    }
}

interface ProjectorRunState<Root> extends CompiledRunState<Perspective> {
    readonly root: Root
    readonly config: Readonly<GameConfig> | undefined
    readonly adapters: RedactionAdapterRegistry<Root>
    readonly policies: PolicyRegistry<Root>
}

class BuiltInProjector<Schema extends Type.TSchema> implements Projector<Schema> {
    private static readonly unionValidators = new WeakMap<
        Type.TProperties,
        WeakMap<Type.TSchema, Validator>
    >()

    private static unionValidator(definitions: Type.TProperties, schema: Type.TSchema): Validator {
        const validators = getOrCreate(
            BuiltInProjector.unionValidators,
            definitions,
            () => new WeakMap()
        )
        return getOrCreate(validators, schema, () => Compile(definitions, schema))
    }

    private static canViewCanonicalValue<Root>(
        metadata: Metadata,
        value: unknown,
        context: TraversalContext<Root>
    ): boolean {
        return evaluatePolicy(metadata.policy, value, context, true) === true
    }

    private static redactBuiltIn(redaction: Redaction): unknown {
        if (redaction.kind === 'omit') return omitted
        if (redaction.adapter === EmptyArrayAdapter) return []
        if (redaction.adapter === NeutralPrngAdapter) return { seed: 0, invocations: 0 }
        return customRedaction
    }

    private static redactCustom<Root>(
        metadata: Metadata,
        value: unknown,
        context: TraversalContext<Root>
    ): unknown {
        if (metadata.redaction.kind === 'omit') return omitted
        const adapter = findRedactionAdapter(context.adapters, metadata.redaction.adapter)
        if (adapter !== undefined) {
            return adapter(createPolicyContext(value, context))
        }
        throw Error(
            `No visibility redaction Adapter registered for "${metadata.redaction.adapter}"`
        )
    }

    private static projectionsEqual(left: unknown, right: unknown): boolean {
        if (left === omitted || right === omitted) {
            return left === right
        }
        return Value.Equal(left, right)
    }

    private static readonly compileHooks: CompiledProjectorCompileHooks = {
        unionValidator: BuiltInProjector.unionValidator,
        resolveReference
    }

    readonly schema: ProjectedSchema<Schema>
    private readonly requiresConfig: boolean
    private readonly runHooks: CompiledProjectorRunHooks<
        Perspective,
        ProjectorRunState<Type.Static<Schema>>
    >
    private canonicalValidator: Validator<Type.TProperties, Schema> | undefined
    private projectionValidator: Validator<Type.TProperties, ProjectedSchema<Schema>> | undefined
    private canonicalCheckNode: CompiledCheckNode | undefined
    private projectionCheckNode: CompiledCheckNode | undefined
    private compiledRoot: CompiledNode | undefined

    constructor(
        private readonly canonicalSchema: Schema,
        private readonly policies: PolicyRegistry<Type.Static<Schema>>,
        private readonly adapters: RedactionAdapterRegistry<Type.Static<Schema>>
    ) {
        this.requiresConfig = assertSupportedDeclarations(canonicalSchema, policies, adapters)
        this.schema = createProjectionSchema(canonicalSchema)
        this.runHooks = {
            omitted,
            customRedaction,
            evaluateSimplePolicy,
            canViewSlow: (metadata, value, run) =>
                BuiltInProjector.canViewCanonicalValue(
                    metadata,
                    value,
                    BuiltInProjector.toTraversalContext(run)
                ),
            redactBuiltIn: BuiltInProjector.redactBuiltIn,
            redactSlow: (metadata, value, run) =>
                BuiltInProjector.redactCustom(
                    metadata,
                    value,
                    BuiltInProjector.toTraversalContext(run)
                ),
            projectionsEqual: BuiltInProjector.projectionsEqual
        }
    }

    private static toTraversalContext<Root>(run: ProjectorRunState<Root>): TraversalContext<Root> {
        return {
            config: run.config,
            adapters: run.adapters,
            definitions: emptyDefinitions,
            parent: run.parent,
            path: run.trackPath ? [...run.path] : [],
            policies: run.policies,
            perspective: run.perspective,
            root: run.root,
            scopes: run.scopes
        }
    }

    private static assertCacheScope(
        cache: ProjectionCache,
        perspective: Perspective,
        config: Readonly<GameConfig> | undefined
    ): void {
        const perspectiveId = perspectiveKey(perspective)
        const binding = cache.binding
        if (binding === undefined) {
            cache.binding = { perspective: perspectiveId, config, configJson: undefined }
            return
        }
        if (binding.perspective !== perspectiveId) {
            throw Error('ProjectionCache cannot be reused across different perspectives')
        }
        if (Object.is(binding.config, config)) return
        if (binding.config === undefined || config === undefined) {
            throw Error('ProjectionCache cannot be reused across different game configurations')
        }
        binding.configJson ??= JSON.stringify(binding.config)
        if (binding.configJson !== JSON.stringify(config)) {
            throw Error('ProjectionCache cannot be reused across different game configurations')
        }
    }

    private policyConfiguration(context?: ProjectionContext): Readonly<GameConfig> | undefined {
        if (context?.config === undefined) {
            if (this.requiresConfig) throw Error('Visibility policy requires Game configuration')
            return undefined
        }
        return Object.isFrozen(context.config)
            ? context.config
            : Object.freeze({ ...context.config })
    }

    private getCompiledRoot(): CompiledNode {
        if (this.compiledRoot === undefined) {
            this.compiledRoot = CompiledSchemaProjector.compile(
                this.canonicalSchema,
                BuiltInProjector.compileHooks
            )
        }
        return this.compiledRoot
    }

    private getCanonicalValidator(): Validator<Type.TProperties, Schema> {
        this.canonicalValidator ??= Compile<Schema, Validator<Type.TProperties, Schema>>(
            this.canonicalSchema
        )
        return this.canonicalValidator
    }

    private getProjectionValidator(): Validator<Type.TProperties, ProjectedSchema<Schema>> {
        this.projectionValidator ??= Compile<
            ProjectedSchema<Schema>,
            Validator<Type.TProperties, ProjectedSchema<Schema>>
        >(this.schema)
        return this.projectionValidator
    }

    private isValidCanonical(value: unknown, cache: ProjectionCache | undefined): boolean {
        if (cache === undefined) return this.getCanonicalValidator().Check(value)
        if (this.canonicalCheckNode === undefined) {
            this.canonicalCheckNode = CompiledSchemaValidator.compile(this.canonicalSchema)
        }
        return CompiledSchemaValidator.check(this.canonicalCheckNode, value, cache.valid)
    }

    private isValidProjected(
        value: unknown,
        cache: ProjectionCache | undefined
    ): value is Type.Static<ProjectedSchema<Schema>> {
        if (cache === undefined) return this.getProjectionValidator().Check(value)
        if (this.projectionCheckNode === undefined) {
            this.projectionCheckNode = CompiledSchemaValidator.compile(this.schema)
        }
        return CompiledSchemaValidator.check(this.projectionCheckNode, value, cache.valid)
    }

    project(
        value: Type.Static<Schema>,
        perspective: Perspective,
        context?: ProjectionContext,
        options?: ProjectOptions
    ): Type.Static<ProjectedSchema<Schema>> {
        const cache = options?.cache
        const config = this.policyConfiguration(context)
        if (cache !== undefined) {
            BuiltInProjector.assertCacheScope(cache, perspective, config)
        }
        if (!this.isValidCanonical(value, cache)) {
            throw Error('Cannot project a value that does not match its canonical schema')
        }

        const rootNode = this.getCompiledRoot()
        const result = CompiledSchemaProjector.project(
            rootNode,
            value,
            {
                config,
                adapters: this.adapters,
                policies: this.policies,
                perspective,
                root: value,
                cache: cache?.entries,
                trackPath: rootNode.deps.hasCustom,
                parent: undefined,
                path: [],
                scopes: []
            },
            this.runHooks
        )
        const projected = result === omitted ? undefined : result
        if (!this.isValidProjected(projected, cache)) {
            throw Error('Visibility projection does not match its projection schema')
        }
        return projected
    }

    guardForExecution<Value extends object>(
        value: Value,
        perspective: Perspective,
        context?: ProjectionContext
    ): Value {
        return new ProjectedExecutionGuard(perspective, this.policyConfiguration(context)).guard(
            this.canonicalSchema,
            value
        )
    }
}

export function createProjector<Schema extends Type.TSchema>(
    schema: Schema,
    options: ProjectorOptions<Type.Static<Schema>> = {}
): Projector<Schema> {
    return createProjectorWithRedactionAdapters(schema, options, {})
}

export function createProjectorWithRedactionAdapters<Schema extends Type.TSchema>(
    schema: Schema,
    options: ProjectorOptions<Type.Static<Schema>>,
    redactionAdapters: RedactionAdapterRegistry<Type.Static<Schema>>
): Projector<Schema> {
    return new BuiltInProjector(schema, options.policies ?? {}, redactionAdapters)
}
