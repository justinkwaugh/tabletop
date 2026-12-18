import * as Type from 'typebox'
import { Compile, type Validator } from 'typebox/compile'
import * as Value from 'typebox/value'
import { escapePointerSegment } from '../../util/jsonPointer.js'
import { SimultaneousAuctionVisibility } from '../components/auctions/simultaneous.js'
import type { GameConfig } from '../model/gameConfig.js'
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
    type ScopeMetadata,
    visitVisibilityMetadata
} from './visibilitySchema.js'

const omitted = Symbol('omitted visibility value')
const unavailableProjectedValue = Symbol.for(
    '@tabletop/common.visibility.unavailable-projected-value'
)

export type Perspective = Type.Static<typeof Perspective>
export const Perspective = Type.Union([
    Type.Object({ kind: Type.Literal('player'), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal('spectator') })
])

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

export interface ProjectionCache {
    readonly entries: Map<object, WeakMap<object, unknown>>
}

export function createProjectionCache(): ProjectionCache {
    return { entries: new Map() }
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

function isObjectValue(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isObject(value: unknown): value is object {
    return typeof value === 'object' && value !== null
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

const evaluatedIntersects = new WeakMap<Type.TIntersect, Type.TSchema>()

// Type.Evaluate rebuilds the whole intersected schema; projection meets the same ones on every value.
function evaluateIntersect(schema: Type.TIntersect): Type.TSchema {
    let evaluated = evaluatedIntersects.get(schema)
    if (evaluated === undefined) {
        evaluated = Type.Evaluate(schema)
        evaluatedIntersects.set(schema, evaluated)
    }
    return evaluated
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
        if (!Value.Check(schema, value)) {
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
    if (policy === Policy.Public) return true
    if (policy === Policy.HostOnly) {
        return false
    }
    if (policy === Policy.Owner) {
        if (!isObjectValue(context.parent) || typeof context.parent.playerId !== 'string') {
            throw Error(
                `The "${Policy.Owner}" visibility policy requires the containing object to have a public playerId`
            )
        }
        return (
            context.perspective.kind === 'player' &&
            context.perspective.playerId === context.parent.playerId
        )
    }
    if (policy === Policy.Actor) {
        if (!isObjectValue(context.root) || typeof context.root.playerId !== 'string') {
            throw Error(
                `The "${Policy.Actor}" visibility policy requires the projected root value to have a playerId`
            )
        }
        return (
            context.perspective.kind === 'player' &&
            context.perspective.playerId === context.root.playerId
        )
    }
    if (policy === SimultaneousAuctionVisibility.Policy.Bid) {
        return canViewSimultaneousAuctionBid(createPolicyContext(value, context))
    }
    if (!allowCustomPolicies) return undefined
    const resolver = findPolicy(context.policies, policy)
    if (resolver === undefined) throw Error(`No visibility policy registered for "${policy}"`)
    return resolver(createPolicyContext(value, context))
}

function canViewCanonicalValue<Root>(
    metadata: Metadata,
    value: unknown,
    context: TraversalContext<Root>
): boolean {
    return evaluatePolicy(metadata.policy, value, context, true) === true
}

function redactValue<Root>(
    metadata: Metadata,
    value: unknown,
    context: TraversalContext<Root>
): unknown {
    if (metadata.redaction.kind === 'omit') {
        return omitted
    }
    if (metadata.redaction.adapter === EmptyArrayAdapter) {
        return []
    }
    if (metadata.redaction.adapter === NeutralPrngAdapter) {
        return { seed: 0, invocations: 0 }
    }
    const adapter = findRedactionAdapter(context.adapters, metadata.redaction.adapter)
    if (adapter !== undefined) {
        return adapter(createPolicyContext(value, context))
    }
    throw Error(`No visibility redaction Adapter registered for "${metadata.redaction.adapter}"`)
}

function projectionsEqual(left: unknown, right: unknown): boolean {
    if (left === omitted || right === omitted) {
        return left === right
    }
    return Value.Equal(left, right)
}

const emptyDefinitions: Type.TProperties = {}
const unionValidators = new WeakMap<Type.TProperties, WeakMap<Type.TSchema, Validator>>()

function unionValidator(definitions: Type.TProperties, schema: Type.TSchema): Validator {
    let validators = unionValidators.get(definitions)
    if (validators === undefined) {
        validators = new WeakMap()
        unionValidators.set(definitions, validators)
    }
    let validator = validators.get(schema)
    if (validator === undefined) {
        validator = Compile(definitions, schema)
        validators.set(schema, validator)
    }
    return validator
}

function resolveReference(definitions: Type.TProperties, reference: string): Type.TSchema {
    const schema: unknown = Reflect.get(definitions, reference)
    if (!Type.IsSchema(schema)) {
        throw Error(`Cannot resolve visibility schema reference "${reference}"`)
    }
    return schema
}

interface CompiledNodeBase {
    readonly scopeName: string | undefined
    readonly metadata: Metadata | undefined
    cacheable: boolean
    dependsOnRoot: boolean
    dependsOnParent: boolean
    dependsOnScope: boolean
    hasCustom: boolean
}

interface CompiledProperty {
    readonly key: string
    readonly optional: boolean
    readonly node: CompiledNode
}

interface CompiledObjectNode extends CompiledNodeBase {
    readonly kind: 'object'
    readonly properties: readonly CompiledProperty[]
    readonly declaredKeys: ReadonlySet<string>
    readonly additionalProperties: 'strip' | 'keep' | CompiledNode
}

interface CompiledArrayNode extends CompiledNodeBase {
    readonly kind: 'array'
    readonly items: CompiledNode
}

interface CompiledTupleNode extends CompiledNodeBase {
    readonly kind: 'tuple'
    readonly items: readonly (CompiledNode | undefined)[]
}

interface CompiledRecordNode extends CompiledNodeBase {
    readonly kind: 'record'
    readonly value: CompiledNode
}

interface CompiledUnionBranch {
    readonly validator: Validator
    readonly node: CompiledNode
}

interface CompiledUnionNode extends CompiledNodeBase {
    readonly kind: 'union'
    readonly branches: readonly CompiledUnionBranch[]
    readonly discriminatorKey: string | undefined
    readonly branchesByTag: ReadonlyMap<string | number | boolean, CompiledUnionBranch> | undefined
}

interface CompiledLeafNode extends CompiledNodeBase {
    readonly kind: 'leaf'
}

interface CompiledRefNode extends CompiledNodeBase {
    readonly kind: 'ref'
    target: CompiledNode | undefined
}

type CompiledNode =
    | CompiledObjectNode
    | CompiledArrayNode
    | CompiledTupleNode
    | CompiledRecordNode
    | CompiledUnionNode
    | CompiledLeafNode
    | CompiledRefNode

interface PolicyDependencies {
    dependsOnRoot: boolean
    dependsOnParent: boolean
    dependsOnScope: boolean
    hasCustom: boolean
}

function analyzePolicyDependencies(metadata: Metadata | undefined): PolicyDependencies {
    const deps: PolicyDependencies = {
        dependsOnRoot: false,
        dependsOnParent: false,
        dependsOnScope: false,
        hasCustom: false
    }
    if (metadata === undefined) return deps
    visitPolicyExpression(metadata.policy, (policy) => {
        if (typeof policy !== 'string') {
            if (policy.kind === 'stateEquals') deps.dependsOnRoot = true
            return
        }
        if (policy === Policy.Public || policy === Policy.HostOnly) return
        if (policy === Policy.Owner) {
            deps.dependsOnParent = true
        } else if (policy === Policy.Actor) {
            deps.dependsOnRoot = true
        } else if (policy === SimultaneousAuctionVisibility.Policy.Bid) {
            deps.dependsOnParent = true
            deps.dependsOnScope = true
        } else {
            deps.dependsOnRoot = true
            deps.dependsOnParent = true
            deps.dependsOnScope = true
            deps.hasCustom = true
        }
    })
    if (
        metadata.redaction.kind === 'replace' &&
        metadata.redaction.adapter !== EmptyArrayAdapter &&
        metadata.redaction.adapter !== NeutralPrngAdapter
    ) {
        deps.dependsOnRoot = true
        deps.dependsOnParent = true
        deps.dependsOnScope = true
        deps.hasCustom = true
    }
    return deps
}

function unwrapObjectSchema(schema: Type.TSchema): Type.TObject | undefined {
    if (Type.IsObject(schema)) return schema
    if (Type.IsIntersect(schema)) {
        const evaluated = evaluateIntersect(schema)
        if (Type.IsObject(evaluated)) return evaluated
    }
    return undefined
}

function findDiscriminator(
    candidates: readonly Type.TSchema[],
    branches: readonly CompiledUnionBranch[]
): { key: string; map: Map<string | number | boolean, CompiledUnionBranch> } | undefined {
    if (candidates.length < 2) return undefined
    const objects: Type.TObject[] = []
    for (const candidate of candidates) {
        const obj = unwrapObjectSchema(candidate)
        if (obj === undefined) return undefined
        objects.push(obj)
    }
    const firstProps = objects[0].properties
    for (const key of Object.keys(firstProps)) {
        const firstProp = firstProps[key]
        if (Type.IsOptional(firstProp) || !Type.IsLiteral(firstProp)) continue
        const map = new Map<string | number | boolean, CompiledUnionBranch>()
        let valid = true
        for (let i = 0; i < objects.length; i++) {
            const props = objects[i].properties
            if (!Object.hasOwn(props, key)) {
                valid = false
                break
            }
            const prop = props[key]
            if (Type.IsOptional(prop) || !Type.IsLiteral(prop)) {
                valid = false
                break
            }
            const literal = prop.const
            if (
                typeof literal !== 'string' &&
                typeof literal !== 'number' &&
                typeof literal !== 'boolean'
            ) {
                valid = false
                break
            }
            if (map.has(literal)) {
                valid = false
                break
            }
            map.set(literal, branches[i])
        }
        if (valid && map.size === branches.length) {
            return { key, map }
        }
    }
    return undefined
}

function finalizeNode<T extends CompiledNode>(
    node: T,
    deps: PolicyDependencies,
    childDependsOnRoot: boolean,
    childDependsOnParent: boolean,
    childDependsOnScope: boolean,
    childHasCustom: boolean,
    isCyclic: boolean
): T {
    const dependsOnRoot = deps.dependsOnRoot || childDependsOnRoot
    const dependsOnParent = deps.dependsOnParent || childDependsOnParent
    const rawScope = deps.dependsOnScope || childDependsOnScope
    const dependsOnScope = node.scopeName !== undefined ? false : rawScope
    const hasCustom = deps.hasCustom || childHasCustom
    node.dependsOnRoot = dependsOnRoot
    node.dependsOnParent = dependsOnParent
    node.dependsOnScope = dependsOnScope
    node.hasCustom = hasCustom
    node.cacheable =
        !isCyclic && !dependsOnRoot && !dependsOnParent && !dependsOnScope && !hasCustom
    return node
}

function compileProjectorNode(
    schema: Type.TSchema,
    definitions: Type.TProperties,
    recursiveNode: CompiledRefNode | undefined,
    compiling: Map<Type.TProperties, Map<Type.TSchema, CompiledRefNode>>
): CompiledNode {
    const scopeName = getScopeName(schema)
    const metadata = getVisibilityMetadata(schema)
    const deps = analyzePolicyDependencies(metadata)
    const base: CompiledNodeBase = {
        scopeName,
        metadata,
        cacheable: false,
        dependsOnRoot: false,
        dependsOnParent: false,
        dependsOnScope: false,
        hasCustom: false
    }

    if (Type.IsIntersect(schema)) {
        const evaluated = evaluateIntersect(schema)
        if (Type.IsIntersect(evaluated)) {
            throw Error('Cannot evaluate intersected visibility schema')
        }
        const inner = compileProjectorNode(evaluated, definitions, recursiveNode, compiling)
        if (scopeName === undefined && metadata === undefined) return inner
        const ref: CompiledRefNode = { ...base, kind: 'ref', target: inner }
        return finalizeNode(
            ref,
            deps,
            inner.dependsOnRoot,
            inner.dependsOnParent,
            inner.dependsOnScope,
            inner.hasCustom,
            false
        )
    }

    if (Type.IsCyclic(schema)) {
        const recursiveSchema = resolveReference(schema.$defs, schema.$ref)
        const placeholder: CompiledRefNode = { ...base, kind: 'ref', target: undefined }
        let defMap = compiling.get(schema.$defs)
        if (defMap === undefined) {
            defMap = new Map()
            compiling.set(schema.$defs, defMap)
        }
        defMap.set(recursiveSchema, placeholder)
        const target = compileProjectorNode(recursiveSchema, schema.$defs, placeholder, compiling)
        placeholder.target = target
        return finalizeNode(
            placeholder,
            deps,
            target.dependsOnRoot,
            target.dependsOnParent,
            target.dependsOnScope,
            target.hasCustom,
            true
        )
    }

    if (Type.IsRef(schema)) {
        const targetSchema = resolveReference(definitions, schema.$ref)
        const existing = compiling.get(definitions)?.get(targetSchema)
        if (existing !== undefined) {
            if (scopeName === undefined && metadata === undefined) return existing
            const ref: CompiledRefNode = { ...base, kind: 'ref', target: existing }
            return finalizeNode(ref, deps, false, false, false, false, true)
        }
        const placeholder: CompiledRefNode = { ...base, kind: 'ref', target: undefined }
        let defMap = compiling.get(definitions)
        if (defMap === undefined) {
            defMap = new Map()
            compiling.set(definitions, defMap)
        }
        defMap.set(targetSchema, placeholder)
        const target = compileProjectorNode(targetSchema, definitions, recursiveNode, compiling)
        placeholder.target = target
        return finalizeNode(
            placeholder,
            deps,
            target.dependsOnRoot,
            target.dependsOnParent,
            target.dependsOnScope,
            target.hasCustom,
            true
        )
    }

    if (Type.IsThis(schema)) {
        if (recursiveNode === undefined) {
            throw Error('Cannot resolve recursive visibility schema')
        }
        if (scopeName === undefined && metadata === undefined) return recursiveNode
        const ref: CompiledRefNode = { ...base, kind: 'ref', target: recursiveNode }
        return finalizeNode(ref, deps, false, false, false, false, true)
    }

    if (Type.IsObject(schema)) {
        const properties: CompiledProperty[] = []
        const declaredKeys = new Set<string>()
        let childRoot = false
        let childScope = false
        let childCustom = false
        for (const [key, propertySchema] of Object.entries(schema.properties)) {
            declaredKeys.add(key)
            const child = compileProjectorNode(
                propertySchema,
                definitions,
                recursiveNode,
                compiling
            )
            properties.push({ key, optional: Type.IsOptional(propertySchema), node: child })
            childRoot ||= child.dependsOnRoot
            childScope ||= child.dependsOnScope
            childCustom ||= child.hasCustom
        }
        const rawAdditional: unknown = Reflect.get(schema, 'additionalProperties')
        let additionalProperties: 'strip' | 'keep' | CompiledNode = 'strip'
        if (rawAdditional === true) {
            additionalProperties = 'keep'
        } else if (Type.IsSchema(rawAdditional)) {
            const child = compileProjectorNode(rawAdditional, definitions, recursiveNode, compiling)
            additionalProperties = child
            childRoot ||= child.dependsOnRoot
            childScope ||= child.dependsOnScope
            childCustom ||= child.hasCustom
        }
        const node: CompiledObjectNode = {
            ...base,
            kind: 'object',
            properties,
            declaredKeys,
            additionalProperties
        }
        return finalizeNode(node, deps, childRoot, false, childScope, childCustom, false)
    }

    if (Type.IsArray(schema)) {
        const items = compileProjectorNode(schema.items, definitions, recursiveNode, compiling)
        const node: CompiledArrayNode = { ...base, kind: 'array', items }
        return finalizeNode(
            node,
            deps,
            items.dependsOnRoot,
            false,
            items.dependsOnScope,
            items.hasCustom,
            false
        )
    }

    if (Type.IsTuple(schema)) {
        const items: (CompiledNode | undefined)[] = []
        let childRoot = false
        let childScope = false
        let childCustom = false
        for (const itemSchema of schema.items) {
            if (!Type.IsSchema(itemSchema)) {
                items.push(undefined)
                continue
            }
            const child = compileProjectorNode(itemSchema, definitions, recursiveNode, compiling)
            items.push(child)
            childRoot ||= child.dependsOnRoot
            childScope ||= child.dependsOnScope
            childCustom ||= child.hasCustom
        }
        const node: CompiledTupleNode = { ...base, kind: 'tuple', items }
        return finalizeNode(node, deps, childRoot, false, childScope, childCustom, false)
    }

    if (Type.IsRecord(schema)) {
        const value = compileProjectorNode(
            Type.RecordValue(schema),
            definitions,
            recursiveNode,
            compiling
        )
        const node: CompiledRecordNode = { ...base, kind: 'record', value }
        return finalizeNode(
            node,
            deps,
            value.dependsOnRoot,
            false,
            value.dependsOnScope,
            value.hasCustom,
            false
        )
    }

    if (Type.IsUnion(schema)) {
        const branches: CompiledUnionBranch[] = []
        let childRoot = false
        let childParent = false
        let childScope = false
        let childCustom = false
        for (const candidate of schema.anyOf) {
            const child = compileProjectorNode(candidate, definitions, recursiveNode, compiling)
            branches.push({ validator: unionValidator(definitions, candidate), node: child })
            childRoot ||= child.dependsOnRoot
            childParent ||= child.dependsOnParent
            childScope ||= child.dependsOnScope
            childCustom ||= child.hasCustom
        }
        const discriminator = findDiscriminator(schema.anyOf, branches)
        const node: CompiledUnionNode = {
            ...base,
            kind: 'union',
            branches,
            discriminatorKey: discriminator?.key,
            branchesByTag: discriminator?.map
        }
        return finalizeNode(node, deps, childRoot, childParent, childScope, childCustom, false)
    }

    const node: CompiledLeafNode = { ...base, kind: 'leaf' }
    return finalizeNode(node, deps, false, false, false, false, false)
}

interface RunState<Root> {
    readonly config: Readonly<GameConfig> | undefined
    readonly adapters: RedactionAdapterRegistry<Root>
    readonly policies: PolicyRegistry<Root>
    readonly perspective: Perspective
    readonly root: Root
    readonly cache: Map<object, WeakMap<object, unknown>> | undefined
    readonly trackPath: boolean
    parent: unknown
    readonly path: (string | number)[]
    readonly scopes: ScopeFrame[]
}

function runToTraversalContext<Root>(run: RunState<Root>): TraversalContext<Root> {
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

function getNodeCache<Root>(
    run: RunState<Root>,
    node: CompiledNode
): WeakMap<object, unknown> | undefined {
    if (!node.cacheable || run.cache === undefined) return undefined
    let map = run.cache.get(node)
    if (map === undefined) {
        map = new WeakMap()
        run.cache.set(node, map)
    }
    return map
}

function projectCompiledChild<Root>(
    node: CompiledNode,
    value: unknown,
    segment: string | number,
    run: RunState<Root>
): unknown {
    if (!run.trackPath) {
        return projectCompiledNode(node, value, run)
    }
    run.path.push(segment)
    try {
        return projectCompiledNode(node, value, run)
    } finally {
        run.path.pop()
    }
}

function projectCompiledObject<Root>(
    node: CompiledObjectNode,
    value: unknown,
    run: RunState<Root>
): Record<string, unknown> {
    if (!isObjectValue(value)) {
        throw Error('Cannot project a non-object value with an object schema')
    }
    const properties = node.properties
    const result: Record<string, unknown> = {}
    let seenDeclared = 0
    const prevParent = run.parent
    run.parent = value
    try {
        for (let i = 0; i < properties.length; i++) {
            const prop = properties[i]
            if (!Object.hasOwn(value, prop.key)) continue
            seenDeclared++
            const raw = value[prop.key]
            if (raw === undefined && prop.optional) continue
            const projected = projectCompiledChild(prop.node, raw, prop.key, run)
            if (projected !== omitted) {
                result[prop.key] = projected
            }
        }

        const additional = node.additionalProperties
        if (additional !== 'strip') {
            const ownKeys = Object.keys(value)
            if (ownKeys.length > seenDeclared) {
                if (additional === 'keep') {
                    for (let i = 0; i < ownKeys.length; i++) {
                        const key = ownKeys[i]
                        if (node.declaredKeys.has(key)) continue
                        result[key] = Value.Clone(value[key])
                    }
                } else {
                    for (let i = 0; i < ownKeys.length; i++) {
                        const key = ownKeys[i]
                        if (node.declaredKeys.has(key)) continue
                        const projected = projectCompiledChild(additional, value[key], key, run)
                        if (projected !== omitted) {
                            result[key] = projected
                        }
                    }
                }
            }
        }
    } finally {
        run.parent = prevParent
    }
    return result
}

function projectCompiledArray<Root>(
    node: CompiledArrayNode,
    value: unknown,
    run: RunState<Root>
): unknown[] {
    if (!Array.isArray(value)) {
        throw Error('Cannot project a non-array value with an array schema')
    }
    const result: unknown[] = []
    const prevParent = run.parent
    run.parent = value
    try {
        for (let i = 0; i < value.length; i++) {
            const projected = projectCompiledChild(node.items, value[i], i, run)
            if (projected !== omitted) {
                result.push(projected)
            }
        }
    } finally {
        run.parent = prevParent
    }
    return result
}

function projectCompiledTuple<Root>(
    node: CompiledTupleNode,
    value: unknown,
    run: RunState<Root>
): unknown[] {
    if (!Array.isArray(value)) {
        throw Error('Cannot project a non-array value with a tuple schema')
    }
    const result: unknown[] = []
    const prevParent = run.parent
    run.parent = value
    try {
        for (let i = 0; i < value.length; i++) {
            const itemNode = node.items[i]
            if (itemNode === undefined) {
                throw Error(`Cannot find tuple schema for item ${i}`)
            }
            const projected = projectCompiledChild(itemNode, value[i], i, run)
            if (projected === omitted) {
                throw Error(`Cannot omit tuple item ${i}`)
            }
            result.push(projected)
        }
    } finally {
        run.parent = prevParent
    }
    return result
}

function projectCompiledRecord<Root>(
    node: CompiledRecordNode,
    value: unknown,
    run: RunState<Root>
): Record<string, unknown> {
    if (!isObjectValue(value)) {
        throw Error('Cannot project a non-object value with a record schema')
    }
    const keys = Object.keys(value)
    const result: Record<string, unknown> = {}
    const prevParent = run.parent
    run.parent = value
    try {
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i]
            const projected = projectCompiledChild(node.value, value[key], key, run)
            if (projected !== omitted) {
                result[key] = projected
            }
        }
    } finally {
        run.parent = prevParent
    }
    return result
}

function projectCompiledUnion<Root>(
    node: CompiledUnionNode,
    value: unknown,
    run: RunState<Root>
): unknown {
    if (node.discriminatorKey !== undefined && node.branchesByTag !== undefined) {
        if (!isObjectValue(value)) {
            throw Error('Cannot find a matching visibility union branch')
        }
        const tag = value[node.discriminatorKey]
        if (typeof tag !== 'string' && typeof tag !== 'number' && typeof tag !== 'boolean') {
            throw Error('Cannot find a matching visibility union branch')
        }
        const branch = node.branchesByTag.get(tag)
        if (branch === undefined || !branch.validator.Check(value)) {
            throw Error('Cannot find a matching visibility union branch')
        }
        return projectCompiledNode(branch.node, value, run)
    }

    let first: unknown
    let matched = false
    for (let i = 0; i < node.branches.length; i++) {
        const branch = node.branches[i]
        if (!branch.validator.Check(value)) continue
        const projected = projectCompiledNode(branch.node, value, run)
        if (!matched) {
            first = projected
            matched = true
        } else if (!projectionsEqual(first, projected)) {
            throw Error('Visibility projection is ambiguous across matching union branches')
        }
    }
    if (!matched) {
        throw Error('Cannot find a matching visibility union branch')
    }
    return first
}

function projectCompiledNode<Root>(
    node: CompiledNode,
    value: unknown,
    run: RunState<Root>
): unknown {
    const isObj = typeof value === 'object' && value !== null
    const nodeCache = isObj ? getNodeCache(run, node) : undefined
    if (nodeCache !== undefined && isObj && nodeCache.has(value)) {
        return nodeCache.get(value)
    }

    const pushedScope = node.scopeName !== undefined
    if (pushedScope && node.scopeName !== undefined) {
        run.scopes.push({ name: node.scopeName, value })
    }
    try {
        let output: unknown
        if (node.metadata !== undefined) {
            const policy = node.metadata.policy
            let allowed: boolean
            if (policy === Policy.HostOnly) {
                allowed = false
            } else if (policy === Policy.Public) {
                allowed = true
            } else if (policy === Policy.Owner) {
                if (!isObjectValue(run.parent) || typeof run.parent.playerId !== 'string') {
                    throw Error(
                        `The "${Policy.Owner}" visibility policy requires the containing object to have a public playerId`
                    )
                }
                allowed =
                    run.perspective.kind === 'player' &&
                    run.perspective.playerId === run.parent.playerId
            } else if (policy === Policy.Actor) {
                if (!isObjectValue(run.root) || typeof run.root.playerId !== 'string') {
                    throw Error(
                        `The "${Policy.Actor}" visibility policy requires the projected root value to have a playerId`
                    )
                }
                allowed =
                    run.perspective.kind === 'player' &&
                    run.perspective.playerId === run.root.playerId
            } else {
                allowed = canViewCanonicalValue(node.metadata, value, runToTraversalContext(run))
            }
            if (!allowed) {
                if (node.metadata.redaction.kind === 'omit') {
                    output = omitted
                } else if (node.metadata.redaction.adapter === EmptyArrayAdapter) {
                    output = []
                } else if (node.metadata.redaction.adapter === NeutralPrngAdapter) {
                    output = { seed: 0, invocations: 0 }
                } else {
                    output = redactValue(node.metadata, value, runToTraversalContext(run))
                }
                if (nodeCache !== undefined && isObj) nodeCache.set(value, output)
                return output
            }
        }

        switch (node.kind) {
            case 'object':
                output = projectCompiledObject(node, value, run)
                break
            case 'array':
                output = projectCompiledArray(node, value, run)
                break
            case 'tuple':
                output = projectCompiledTuple(node, value, run)
                break
            case 'record':
                output = projectCompiledRecord(node, value, run)
                break
            case 'union':
                output = projectCompiledUnion(node, value, run)
                break
            case 'ref':
                if (node.target === undefined) {
                    throw Error('Cannot resolve recursive visibility schema')
                }
                output = projectCompiledNode(node.target, value, run)
                break
            case 'leaf':
                if (!isObj) {
                    output = value
                } else if (value instanceof Date) {
                    output = new Date(value.getTime())
                } else {
                    output = Value.Clone(value)
                }
                break
        }
        if (nodeCache !== undefined && isObj) nodeCache.set(value, output)
        return output
    } finally {
        if (pushedScope) run.scopes.pop()
    }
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

class BuiltInProjector<Schema extends Type.TSchema> implements Projector<Schema> {
    readonly schema: ProjectedSchema<Schema>
    private readonly requiresConfig: boolean
    private readonly canonicalValidator: Validator<Type.TProperties, Schema>
    private projectionValidator: Validator<Type.TProperties, ProjectedSchema<Schema>> | undefined
    private compiledRoot: CompiledNode | undefined

    constructor(
        private readonly canonicalSchema: Schema,
        private readonly policies: PolicyRegistry<Type.Static<Schema>>,
        private readonly adapters: RedactionAdapterRegistry<Type.Static<Schema>>
    ) {
        this.requiresConfig = assertSupportedDeclarations(canonicalSchema, policies, adapters)
        this.schema = createProjectionSchema(canonicalSchema)
        this.canonicalValidator = Compile(canonicalSchema)
    }

    private policyConfiguration(context?: ProjectionContext): Readonly<GameConfig> | undefined {
        if (context?.config === undefined) {
            if (this.requiresConfig) throw Error('Visibility policy requires Game configuration')
            return undefined
        }
        return Object.freeze({ ...context.config })
    }

    private getCompiledRoot(): CompiledNode {
        if (this.compiledRoot === undefined) {
            this.compiledRoot = compileProjectorNode(
                this.canonicalSchema,
                emptyDefinitions,
                undefined,
                new Map()
            )
        }
        return this.compiledRoot
    }

    private getProjectionValidator(): Validator<Type.TProperties, ProjectedSchema<Schema>> {
        if (this.projectionValidator === undefined) {
            this.projectionValidator = Compile(this.schema)
        }
        return this.projectionValidator
    }

    project(
        value: Type.Static<Schema>,
        perspective: Perspective,
        context?: ProjectionContext,
        options?: ProjectOptions
    ): Type.Static<ProjectedSchema<Schema>> {
        if (!this.canonicalValidator.Check(value)) {
            throw Error('Cannot project a value that does not match its canonical schema')
        }

        const rootNode = this.getCompiledRoot()
        const result = projectCompiledNode(rootNode, value, {
            config: this.policyConfiguration(context),
            adapters: this.adapters,
            policies: this.policies,
            perspective,
            root: value,
            cache: options?.cache?.entries,
            trackPath: rootNode.hasCustom,
            parent: undefined,
            path: [],
            scopes: []
        })
        const projected = result === omitted ? undefined : result
        if (!this.getProjectionValidator().Check(projected)) {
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
