import * as Type from 'typebox'
import type { Validator } from 'typebox/compile'
import * as Value from 'typebox/value'
import { SimultaneousAuctionVisibility } from '../components/auctions/simultaneous.js'
import {
    emptyDefinitions,
    evaluateIntersect,
    getOrCreate,
    isEnumerableOwnProperty,
    isObject,
    isObjectValue
} from './compiledValidator.js'
import { visitPolicyExpression, type PolicyExpression } from './policyExpression.js'
import {
    EmptyArrayAdapter,
    getScopeName,
    getVisibilityMetadata,
    NeutralPrngAdapter,
    Policy,
    type Metadata,
    type Redaction
} from './visibilitySchema.js'

export interface CompiledPolicyDependencies {
    dependsOnRoot: boolean
    dependsOnParent: boolean
    dependsOnAnyScope: boolean
    readonly requiredScopes: Set<string>
    hasCustom: boolean
    isCyclic: boolean
}

interface CompiledNodeBase {
    readonly scopeName: string | undefined
    readonly metadata: Metadata | undefined
    cacheable: boolean
    deps: CompiledPolicyDependencies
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

export type CompiledNode =
    | CompiledObjectNode
    | CompiledArrayNode
    | CompiledTupleNode
    | CompiledRecordNode
    | CompiledUnionNode
    | CompiledLeafNode
    | CompiledRefNode

export interface CompiledScopeFrame {
    readonly name: string
    readonly value: unknown
}

export interface CompiledRunState<Perspective> {
    readonly perspective: Perspective
    readonly root: unknown
    readonly cache: Map<object, WeakMap<object, unknown>> | undefined
    readonly trackPath: boolean
    parent: unknown
    readonly path: (string | number)[]
    readonly scopes: CompiledScopeFrame[]
}

export interface CompiledProjectorCompileHooks {
    readonly unionValidator: (definitions: Type.TProperties, schema: Type.TSchema) => Validator
    readonly resolveReference: (definitions: Type.TProperties, reference: string) => Type.TSchema
}

export interface CompiledProjectorRunHooks<
    Perspective,
    State extends CompiledRunState<Perspective>
> {
    readonly omitted: symbol
    readonly customRedaction: symbol
    readonly evaluateSimplePolicy: (
        policy: PolicyExpression,
        perspective: Perspective,
        parent: unknown,
        root: unknown
    ) => boolean | undefined
    readonly canViewSlow: (metadata: Metadata, value: unknown, run: State) => boolean
    readonly redactBuiltIn: (redaction: Redaction) => unknown
    readonly redactSlow: (metadata: Metadata, value: unknown, run: State) => unknown
    readonly projectionsEqual: (left: unknown, right: unknown) => boolean
}

interface CompileState {
    readonly compiled: Map<Type.TProperties, Map<Type.TSchema, CompiledRefNode>>
    readonly active: Map<Type.TProperties, Set<Type.TSchema>>
}

export class CompiledSchemaProjector {
    static compile(schema: Type.TSchema, hooks: CompiledProjectorCompileHooks): CompiledNode {
        const state: CompileState = { compiled: new Map(), active: new Map() }
        return CompiledSchemaProjector.compileNode(
            schema,
            emptyDefinitions,
            undefined,
            state,
            hooks
        )
    }

    static project<Perspective, State extends CompiledRunState<Perspective>>(
        node: CompiledNode,
        value: unknown,
        run: State,
        hooks: CompiledProjectorRunHooks<Perspective, State>
    ): unknown {
        const isObj = isObject(value)
        const nodeCache = isObj ? CompiledSchemaProjector.getNodeCache(run, node) : undefined
        if (nodeCache !== undefined && isObj && nodeCache.has(value)) {
            return nodeCache.get(value)
        }

        const scopeName = node.scopeName
        if (scopeName !== undefined) {
            run.scopes.push({ name: scopeName, value })
        }
        try {
            let output: unknown
            if (node.metadata !== undefined) {
                const simple = hooks.evaluateSimplePolicy(
                    node.metadata.policy,
                    run.perspective,
                    run.parent,
                    run.root
                )
                const allowed =
                    simple !== undefined ? simple : hooks.canViewSlow(node.metadata, value, run)
                if (!allowed) {
                    const builtIn = hooks.redactBuiltIn(node.metadata.redaction)
                    output =
                        builtIn !== hooks.customRedaction
                            ? builtIn
                            : hooks.redactSlow(node.metadata, value, run)
                    if (nodeCache !== undefined && isObj) nodeCache.set(value, output)
                    return output
                }
            }

            switch (node.kind) {
                case 'object':
                    output = CompiledSchemaProjector.projectObject(node, value, run, hooks)
                    break
                case 'array':
                    output = CompiledSchemaProjector.projectArray(node, value, run, hooks)
                    break
                case 'tuple':
                    output = CompiledSchemaProjector.projectTuple(node, value, run, hooks)
                    break
                case 'record':
                    output = CompiledSchemaProjector.projectRecord(node, value, run, hooks)
                    break
                case 'union':
                    output = CompiledSchemaProjector.projectUnion(node, value, run, hooks)
                    break
                case 'ref':
                    if (node.target === undefined) {
                        throw Error('Cannot resolve recursive visibility schema')
                    }
                    output = CompiledSchemaProjector.project(node.target, value, run, hooks)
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
            if (scopeName !== undefined) run.scopes.pop()
        }
    }

    private static emptyDependencies(): CompiledPolicyDependencies {
        return {
            dependsOnRoot: false,
            dependsOnParent: false,
            dependsOnAnyScope: false,
            requiredScopes: new Set(),
            hasCustom: false,
            isCyclic: false
        }
    }

    private static cyclicDependencies(): CompiledPolicyDependencies {
        return {
            dependsOnRoot: true,
            dependsOnParent: true,
            dependsOnAnyScope: true,
            requiredScopes: new Set(),
            hasCustom: true,
            isCyclic: true
        }
    }

    private static mergeDependencies(
        target: CompiledPolicyDependencies,
        source: CompiledPolicyDependencies,
        includeParent: boolean
    ): void {
        target.dependsOnRoot ||= source.dependsOnRoot
        if (includeParent) target.dependsOnParent ||= source.dependsOnParent
        target.dependsOnAnyScope ||= source.dependsOnAnyScope
        for (const scope of source.requiredScopes) target.requiredScopes.add(scope)
        target.hasCustom ||= source.hasCustom
        target.isCyclic ||= source.isCyclic
    }

    private static analyzePolicyDependencies(
        metadata: Metadata | undefined
    ): CompiledPolicyDependencies {
        const deps = CompiledSchemaProjector.emptyDependencies()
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
                deps.requiredScopes.add(SimultaneousAuctionVisibility.Scope)
            } else {
                deps.dependsOnRoot = true
                deps.dependsOnParent = true
                deps.dependsOnAnyScope = true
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
            deps.dependsOnAnyScope = true
            deps.hasCustom = true
        }
        return deps
    }

    private static finalizeNode<T extends CompiledNode>(
        node: T,
        ownDeps: CompiledPolicyDependencies,
        childDeps: CompiledPolicyDependencies
    ): T {
        const deps = CompiledSchemaProjector.emptyDependencies()
        CompiledSchemaProjector.mergeDependencies(deps, ownDeps, true)
        CompiledSchemaProjector.mergeDependencies(deps, childDeps, true)
        if (node.scopeName !== undefined) {
            deps.requiredScopes.delete(node.scopeName)
        }
        node.deps = deps
        node.cacheable =
            !deps.isCyclic &&
            !deps.dependsOnRoot &&
            !deps.dependsOnParent &&
            !deps.dependsOnAnyScope &&
            deps.requiredScopes.size === 0 &&
            !deps.hasCustom
        return node
    }

    private static unwrapObjectSchema(schema: Type.TSchema): Type.TObject | undefined {
        if (Type.IsObject(schema)) return schema
        if (Type.IsIntersect(schema)) {
            const evaluated = evaluateIntersect(schema)
            if (Type.IsObject(evaluated)) return evaluated
        }
        return undefined
    }

    private static findDiscriminator(
        candidates: readonly Type.TSchema[],
        branches: readonly CompiledUnionBranch[]
    ): { key: string; map: Map<string | number | boolean, CompiledUnionBranch> } | undefined {
        if (candidates.length < 2) return undefined
        const objects: Type.TObject[] = []
        for (const candidate of candidates) {
            const unwrapped = CompiledSchemaProjector.unwrapObjectSchema(candidate)
            if (unwrapped === undefined) return undefined
            objects.push(unwrapped)
        }
        for (const key of Object.keys(objects[0].properties)) {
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

    private static compileReferenced(
        targetSchema: Type.TSchema,
        definitions: Type.TProperties,
        base: CompiledNodeBase,
        ownDeps: CompiledPolicyDependencies,
        setAsRecursive: boolean,
        recursiveNode: CompiledRefNode | undefined,
        state: CompileState,
        hooks: CompiledProjectorCompileHooks
    ): CompiledRefNode {
        const placeholder: CompiledRefNode = {
            scopeName: undefined,
            metadata: undefined,
            cacheable: false,
            kind: 'ref',
            target: undefined,
            deps: CompiledSchemaProjector.cyclicDependencies()
        }
        const compiledMap = getOrCreate(state.compiled, definitions, () => new Map())
        const activeSet = getOrCreate(state.active, definitions, () => new Set())
        compiledMap.set(targetSchema, placeholder)
        activeSet.add(targetSchema)
        let compiled: CompiledRefNode
        try {
            const target = CompiledSchemaProjector.compileNode(
                targetSchema,
                definitions,
                setAsRecursive ? placeholder : recursiveNode,
                state,
                hooks
            )
            placeholder.target = target
            compiled = CompiledSchemaProjector.finalizeNode(
                placeholder,
                CompiledSchemaProjector.emptyDependencies(),
                target.deps
            )
        } finally {
            activeSet.delete(targetSchema)
        }
        if (base.scopeName === undefined && base.metadata === undefined) return compiled
        const wrapped: CompiledRefNode = { ...base, kind: 'ref', target: compiled }
        return CompiledSchemaProjector.finalizeNode(wrapped, ownDeps, compiled.deps)
    }

    private static compileNode(
        schema: Type.TSchema,
        definitions: Type.TProperties,
        recursiveNode: CompiledRefNode | undefined,
        state: CompileState,
        hooks: CompiledProjectorCompileHooks
    ): CompiledNode {
        const scopeName = getScopeName(schema)
        const metadata = getVisibilityMetadata(schema)
        const ownDeps = CompiledSchemaProjector.analyzePolicyDependencies(metadata)
        const base: CompiledNodeBase = {
            scopeName,
            metadata,
            cacheable: false,
            deps: CompiledSchemaProjector.emptyDependencies()
        }

        if (Type.IsIntersect(schema)) {
            const evaluated = evaluateIntersect(schema)
            if (Type.IsIntersect(evaluated)) {
                throw Error('Cannot evaluate intersected visibility schema')
            }
            const inner = CompiledSchemaProjector.compileNode(
                evaluated,
                definitions,
                recursiveNode,
                state,
                hooks
            )
            if (scopeName === undefined && metadata === undefined) return inner
            const ref: CompiledRefNode = { ...base, kind: 'ref', target: inner }
            return CompiledSchemaProjector.finalizeNode(ref, ownDeps, inner.deps)
        }

        if (Type.IsCyclic(schema)) {
            const recursiveSchema = hooks.resolveReference(schema.$defs, schema.$ref)
            return CompiledSchemaProjector.compileReferenced(
                recursiveSchema,
                schema.$defs,
                base,
                ownDeps,
                true,
                recursiveNode,
                state,
                hooks
            )
        }

        if (Type.IsRef(schema)) {
            const targetSchema = hooks.resolveReference(definitions, schema.$ref)
            const existing = state.compiled.get(definitions)?.get(targetSchema)
            if (existing !== undefined) {
                const isBackEdge = state.active.get(definitions)?.has(targetSchema) === true
                if (scopeName === undefined && metadata === undefined) return existing
                const ref: CompiledRefNode = { ...base, kind: 'ref', target: existing }
                const targetDeps = isBackEdge
                    ? CompiledSchemaProjector.cyclicDependencies()
                    : existing.deps
                return CompiledSchemaProjector.finalizeNode(ref, ownDeps, targetDeps)
            }
            return CompiledSchemaProjector.compileReferenced(
                targetSchema,
                definitions,
                base,
                ownDeps,
                false,
                recursiveNode,
                state,
                hooks
            )
        }

        if (Type.IsThis(schema)) {
            if (recursiveNode === undefined) {
                throw Error('Cannot resolve recursive visibility schema')
            }
            if (scopeName === undefined && metadata === undefined) return recursiveNode
            const ref: CompiledRefNode = { ...base, kind: 'ref', target: recursiveNode }
            return CompiledSchemaProjector.finalizeNode(
                ref,
                ownDeps,
                CompiledSchemaProjector.cyclicDependencies()
            )
        }

        if (Type.IsObject(schema)) {
            const properties: CompiledProperty[] = []
            const declaredKeys = new Set<string>()
            const childDeps = CompiledSchemaProjector.emptyDependencies()
            for (const [key, propertySchema] of Object.entries(schema.properties)) {
                declaredKeys.add(key)
                const child = CompiledSchemaProjector.compileNode(
                    propertySchema,
                    definitions,
                    recursiveNode,
                    state,
                    hooks
                )
                properties.push({ key, optional: Type.IsOptional(propertySchema), node: child })
                CompiledSchemaProjector.mergeDependencies(childDeps, child.deps, false)
            }
            const rawAdditional: unknown = Reflect.get(schema, 'additionalProperties')
            let additionalProperties: 'strip' | 'keep' | CompiledNode = 'strip'
            if (rawAdditional === true) {
                additionalProperties = 'keep'
            } else if (Type.IsSchema(rawAdditional)) {
                const child = CompiledSchemaProjector.compileNode(
                    rawAdditional,
                    definitions,
                    recursiveNode,
                    state,
                    hooks
                )
                additionalProperties = child
                CompiledSchemaProjector.mergeDependencies(childDeps, child.deps, false)
            }
            const node: CompiledObjectNode = {
                ...base,
                kind: 'object',
                properties,
                declaredKeys,
                additionalProperties
            }
            return CompiledSchemaProjector.finalizeNode(node, ownDeps, childDeps)
        }

        if (Type.IsArray(schema)) {
            const items = CompiledSchemaProjector.compileNode(
                schema.items,
                definitions,
                recursiveNode,
                state,
                hooks
            )
            const childDeps = CompiledSchemaProjector.emptyDependencies()
            CompiledSchemaProjector.mergeDependencies(childDeps, items.deps, false)
            const node: CompiledArrayNode = { ...base, kind: 'array', items }
            return CompiledSchemaProjector.finalizeNode(node, ownDeps, childDeps)
        }

        if (Type.IsTuple(schema)) {
            const items: (CompiledNode | undefined)[] = []
            const childDeps = CompiledSchemaProjector.emptyDependencies()
            for (const itemSchema of schema.items) {
                if (!Type.IsSchema(itemSchema)) {
                    items.push(undefined)
                    continue
                }
                const child = CompiledSchemaProjector.compileNode(
                    itemSchema,
                    definitions,
                    recursiveNode,
                    state,
                    hooks
                )
                items.push(child)
                CompiledSchemaProjector.mergeDependencies(childDeps, child.deps, false)
            }
            const node: CompiledTupleNode = { ...base, kind: 'tuple', items }
            return CompiledSchemaProjector.finalizeNode(node, ownDeps, childDeps)
        }

        if (Type.IsRecord(schema)) {
            const value = CompiledSchemaProjector.compileNode(
                Type.RecordValue(schema),
                definitions,
                recursiveNode,
                state,
                hooks
            )
            const childDeps = CompiledSchemaProjector.emptyDependencies()
            CompiledSchemaProjector.mergeDependencies(childDeps, value.deps, false)
            const node: CompiledRecordNode = { ...base, kind: 'record', value }
            return CompiledSchemaProjector.finalizeNode(node, ownDeps, childDeps)
        }

        if (Type.IsUnion(schema)) {
            const branches: CompiledUnionBranch[] = []
            const childDeps = CompiledSchemaProjector.emptyDependencies()
            for (const candidate of schema.anyOf) {
                const child = CompiledSchemaProjector.compileNode(
                    candidate,
                    definitions,
                    recursiveNode,
                    state,
                    hooks
                )
                branches.push({
                    validator: hooks.unionValidator(definitions, candidate),
                    node: child
                })
                CompiledSchemaProjector.mergeDependencies(childDeps, child.deps, true)
            }
            const discriminator = CompiledSchemaProjector.findDiscriminator(schema.anyOf, branches)
            const node: CompiledUnionNode = {
                ...base,
                kind: 'union',
                branches,
                discriminatorKey: discriminator?.key,
                branchesByTag: discriminator?.map
            }
            return CompiledSchemaProjector.finalizeNode(node, ownDeps, childDeps)
        }

        const node: CompiledLeafNode = { ...base, kind: 'leaf' }
        return CompiledSchemaProjector.finalizeNode(
            node,
            ownDeps,
            CompiledSchemaProjector.emptyDependencies()
        )
    }

    private static setOwnProperty(
        target: Record<string, unknown>,
        key: string,
        value: unknown
    ): void {
        if (key === '__proto__') {
            Object.defineProperty(target, key, {
                value,
                enumerable: true,
                writable: true,
                configurable: true
            })
        } else {
            target[key] = value
        }
    }

    private static getNodeCache<Perspective>(
        run: CompiledRunState<Perspective>,
        node: CompiledNode
    ): WeakMap<object, unknown> | undefined {
        if (!node.cacheable || run.cache === undefined) return undefined
        return getOrCreate(run.cache, node, () => new WeakMap())
    }

    private static projectChild<Perspective, State extends CompiledRunState<Perspective>>(
        node: CompiledNode,
        value: unknown,
        segment: string | number,
        run: State,
        hooks: CompiledProjectorRunHooks<Perspective, State>
    ): unknown {
        if (!run.trackPath) {
            return CompiledSchemaProjector.project(node, value, run, hooks)
        }
        run.path.push(segment)
        try {
            return CompiledSchemaProjector.project(node, value, run, hooks)
        } finally {
            run.path.pop()
        }
    }

    private static projectObject<Perspective, State extends CompiledRunState<Perspective>>(
        node: CompiledObjectNode,
        value: unknown,
        run: State,
        hooks: CompiledProjectorRunHooks<Perspective, State>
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
                if (isEnumerableOwnProperty(value, prop.key)) seenDeclared++
                const raw = value[prop.key]
                if (raw === undefined && prop.optional) continue
                const projected = CompiledSchemaProjector.projectChild(
                    prop.node,
                    raw,
                    prop.key,
                    run,
                    hooks
                )
                if (projected !== hooks.omitted) {
                    CompiledSchemaProjector.setOwnProperty(result, prop.key, projected)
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
                            CompiledSchemaProjector.setOwnProperty(
                                result,
                                key,
                                Value.Clone(value[key])
                            )
                        }
                    } else {
                        for (let i = 0; i < ownKeys.length; i++) {
                            const key = ownKeys[i]
                            if (node.declaredKeys.has(key)) continue
                            const projected = CompiledSchemaProjector.projectChild(
                                additional,
                                value[key],
                                key,
                                run,
                                hooks
                            )
                            if (projected !== hooks.omitted) {
                                CompiledSchemaProjector.setOwnProperty(result, key, projected)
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

    private static projectArray<Perspective, State extends CompiledRunState<Perspective>>(
        node: CompiledArrayNode,
        value: unknown,
        run: State,
        hooks: CompiledProjectorRunHooks<Perspective, State>
    ): unknown[] {
        if (!Array.isArray(value)) {
            throw Error('Cannot project a non-array value with an array schema')
        }
        const result: unknown[] = []
        const prevParent = run.parent
        run.parent = value
        try {
            for (let i = 0; i < value.length; i++) {
                const projected = CompiledSchemaProjector.projectChild(
                    node.items,
                    value[i],
                    i,
                    run,
                    hooks
                )
                if (projected !== hooks.omitted) {
                    result.push(projected)
                }
            }
        } finally {
            run.parent = prevParent
        }
        return result
    }

    private static projectTuple<Perspective, State extends CompiledRunState<Perspective>>(
        node: CompiledTupleNode,
        value: unknown,
        run: State,
        hooks: CompiledProjectorRunHooks<Perspective, State>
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
                const projected = CompiledSchemaProjector.projectChild(
                    itemNode,
                    value[i],
                    i,
                    run,
                    hooks
                )
                if (projected === hooks.omitted) {
                    throw Error(`Cannot omit tuple item ${i}`)
                }
                result.push(projected)
            }
        } finally {
            run.parent = prevParent
        }
        return result
    }

    private static projectRecord<Perspective, State extends CompiledRunState<Perspective>>(
        node: CompiledRecordNode,
        value: unknown,
        run: State,
        hooks: CompiledProjectorRunHooks<Perspective, State>
    ): Record<string, unknown> {
        if (!isObjectValue(value)) {
            throw Error('Cannot project a non-object value with a record schema')
        }
        const result: Record<string, unknown> = {}
        const prevParent = run.parent
        run.parent = value
        try {
            const keys = Object.keys(value)
            for (let i = 0; i < keys.length; i++) {
                const key = keys[i]
                const projected = CompiledSchemaProjector.projectChild(
                    node.value,
                    value[key],
                    key,
                    run,
                    hooks
                )
                if (projected !== hooks.omitted) {
                    CompiledSchemaProjector.setOwnProperty(result, key, projected)
                }
            }
        } finally {
            run.parent = prevParent
        }
        return result
    }

    private static projectUnion<Perspective, State extends CompiledRunState<Perspective>>(
        node: CompiledUnionNode,
        value: unknown,
        run: State,
        hooks: CompiledProjectorRunHooks<Perspective, State>
    ): unknown {
        if (
            node.discriminatorKey !== undefined &&
            node.branchesByTag !== undefined &&
            isObjectValue(value) &&
            Object.hasOwn(value, node.discriminatorKey)
        ) {
            const tag = value[node.discriminatorKey]
            if (typeof tag === 'string' || typeof tag === 'number' || typeof tag === 'boolean') {
                const branch = node.branchesByTag.get(tag)
                if (branch !== undefined && branch.validator.Check(value)) {
                    return CompiledSchemaProjector.project(branch.node, value, run, hooks)
                }
            }
        }
        let matched = false
        let first: unknown
        for (let i = 0; i < node.branches.length; i++) {
            const branch = node.branches[i]
            if (!branch.validator.Check(value)) continue
            const projected = CompiledSchemaProjector.project(branch.node, value, run, hooks)
            if (!matched) {
                first = projected
                matched = true
            } else if (!hooks.projectionsEqual(first, projected)) {
                throw Error('Visibility projection is ambiguous across matching union branches')
            }
        }
        if (!matched) {
            throw Error('Cannot find a matching visibility union branch')
        }
        return first
    }
}
