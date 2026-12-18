import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { AuctionType } from '../components/auctions/auction.js'
import {
    SimultaneousAuction,
    SimultaneousAuctionParticipant,
    SimultaneousAuctionVisibility,
    TieResolutionStrategy
} from '../components/auctions/simultaneous.js'
import { DrawBag } from '../components/drawBag.js'
import * as Visibility from './index.js'

const playerPerspective: Visibility.Perspective = { kind: 'player', playerId: 'player-1' }
const spectatorPerspective: Visibility.Perspective = { kind: 'spectator' }

describe('visibility value projection', () => {
    it('omits protected fields and copies only schema-declared public fields', () => {
        const Canonical = Type.Object({
            publicValue: Type.String(),
            nested: Type.Object({
                entries: Type.Array(
                    Type.Object({
                        id: Type.String(),
                        secret: Visibility.protect(Type.Number(), {
                            policy: Visibility.Policy.HostOnly
                        })
                    })
                )
            })
        })
        const canonical = {
            publicValue: 'visible',
            nested: { entries: [{ id: 'entry-1', secret: 42 }] },
            undeclared: 'not part of the projection'
        }

        const projector = Visibility.createProjector(Canonical)
        const projected = projector.project(canonical, playerPerspective)

        expect(projected).toEqual({
            publicValue: 'visible',
            nested: { entries: [{ id: 'entry-1' }] }
        })
        expect(canonical).toEqual({
            publicValue: 'visible',
            nested: { entries: [{ id: 'entry-1', secret: 42 }] },
            undeclared: 'not part of the projection'
        })
        expect(Compile(projector.schema).Check(projected)).toBe(true)
        expectTypeOf(projected).toEqualTypeOf<{
            publicValue: string
            nested: { entries: { id: string; secret?: number }[] }
        }>()
    })

    it('executes the built-in empty-array redaction without mutating the canonical bag', () => {
        const Canonical = DrawBag(Type.String())
        const canonical = { items: ['first', 'second'], remaining: 2 }

        const projector = Visibility.createProjector(Canonical)
        const playerProjection = projector.project(canonical, playerPerspective)
        const spectatorProjection = projector.project(canonical, spectatorPerspective)

        expect(playerProjection).toEqual({ items: [], remaining: 2 })
        expect(spectatorProjection).toEqual(playerProjection)
        expect(playerProjection).not.toBe(canonical)
        expect(canonical).toEqual({ items: ['first', 'second'], remaining: 2 })
        expect(Compile(projector.schema).Check(playerProjection)).toBe(true)
        expect(Compile(projector.schema).Check(spectatorProjection)).toBe(true)
    })

    it('guards redacted contents while leaving public aggregates available to execution', () => {
        const Canonical = DrawBag(Type.String())
        const projector = Visibility.createProjector(Canonical)
        const projected = projector.project(
            { items: ['first', 'second'], remaining: 2 },
            playerPerspective
        )

        const guarded = projector.guardForExecution(projected, playerPerspective)

        expect(guarded.remaining).toBe(2)
        let thrown: unknown
        try {
            Reflect.get(guarded, 'items')
        } catch (error) {
            thrown = error
        }
        expect(thrown).toHaveProperty(
            'message',
            'Projected execution cannot access protected value at /items'
        )
        expect(Visibility.isUnavailableProjectedValueError(thrown)).toBe(true)
        expect(
            Visibility.isUnavailableProjectedValueError(
                new Error('Projected execution cannot access protected value at /items')
            )
        ).toBe(false)
    })

    it('omits optional structured properties whose canonical value is explicitly undefined', () => {
        const Canonical = Type.Object({
            coordinates: Type.Optional(Type.Tuple([Type.Number(), Type.Number()]))
        })
        const canonical: Type.Static<typeof Canonical> = { coordinates: undefined }

        const projector = Visibility.createProjector(Canonical)
        const projected = projector.project(canonical, spectatorPerspective)

        expect(projected).toEqual({})
        expect(Compile(projector.schema).Check(projected)).toBe(true)
    })

    it('shows actor-protected fields only to the Player attributed by the root value', () => {
        const Action = Type.Object({
            playerId: Type.String(),
            publicValue: Type.String(),
            privateValue: Visibility.protect(Type.Number(), {
                policy: Visibility.Policy.Actor
            })
        })
        const canonical = {
            playerId: 'player-1',
            publicValue: 'submitted',
            privateValue: 42
        }
        const projector = Visibility.createProjector(Action)

        const actorProjection = projector.project(canonical, playerPerspective)
        const opponentProjection = projector.project(canonical, {
            kind: 'player',
            playerId: 'player-2'
        })
        const spectatorProjection = projector.project(canonical, spectatorPerspective)

        expect(actorProjection).toEqual(canonical)
        expect(opponentProjection).toEqual({
            playerId: 'player-1',
            publicValue: 'submitted'
        })
        expect(spectatorProjection).toEqual(opponentProjection)
        expect(Compile(projector.schema).Check(actorProjection)).toBe(true)
        expect(Compile(projector.schema).Check(opponentProjection)).toBe(true)
        expect(Compile(projector.schema).Check(spectatorProjection)).toBe(true)
    })

    it('fails closed when the Actor policy has no root player attribution', () => {
        const InvalidRoot = Type.Object({
            privateValue: Visibility.protect(Type.Number(), {
                policy: Visibility.Policy.Actor
            })
        })
        const projector = Visibility.createProjector(InvalidRoot)

        expect(() => projector.project({ privateValue: 42 }, playerPerspective)).toThrow(
            'The "tabletop.actor" visibility policy requires the projected root value to have a playerId'
        )
    })

    it('evaluates named policies with traversal context and projects authorized values recursively', () => {
        const OwnerPolicy = 'example.owner'
        const Canonical = Type.Object({
            label: Type.String(),
            entries: Type.Array(
                Type.Object({
                    ownerId: Type.String(),
                    payload: Visibility.protect(
                        Type.Object({
                            visibleToOwner: Type.String(),
                            hostOnly: Visibility.protect(Type.String(), {
                                policy: Visibility.Policy.HostOnly
                            })
                        }),
                        { policy: OwnerPolicy }
                    )
                })
            )
        })
        const canonical = {
            label: 'collection',
            entries: [
                {
                    ownerId: 'player-1',
                    payload: { visibleToOwner: 'first', hostOnly: 'first-host-value' }
                },
                {
                    ownerId: 'player-2',
                    payload: { visibleToOwner: 'second', hostOnly: 'second-host-value' }
                }
            ]
        }
        const contexts: Visibility.PolicyContext<typeof canonical>[] = []
        const policies: Visibility.PolicyRegistry<typeof canonical> = {
            [OwnerPolicy]: (context) => {
                contexts.push(context)
                const parent = context.parent
                return (
                    context.perspective.kind === 'player' &&
                    typeof parent === 'object' &&
                    parent !== null &&
                    'ownerId' in parent &&
                    parent.ownerId === context.perspective.playerId
                )
            }
        }
        const projector = Visibility.createProjector(Canonical, { policies })

        const playerProjection = projector.project(canonical, playerPerspective)

        expect(playerProjection).toEqual({
            label: 'collection',
            entries: [
                { ownerId: 'player-1', payload: { visibleToOwner: 'first' } },
                { ownerId: 'player-2' }
            ]
        })
        expect(contexts.map(({ path }) => path)).toEqual([
            ['entries', 0, 'payload'],
            ['entries', 1, 'payload']
        ])
        expect(contexts[0].root).toBe(canonical)
        expect(contexts[0].parent).toBe(canonical.entries[0])
        expect(contexts[0].value).toBe(canonical.entries[0].payload)

        contexts.length = 0
        const spectatorProjection = projector.project(canonical, spectatorPerspective)

        expect(spectatorProjection).toEqual({
            label: 'collection',
            entries: [{ ownerId: 'player-1' }, { ownerId: 'player-2' }]
        })
        expect(contexts).toHaveLength(2)
        expect(canonical.entries[0].payload.hostOnly).toBe('first-host-value')
        expect(Compile(projector.schema).Check(playerProjection)).toBe(true)
        expect(Compile(projector.schema).Check(spectatorProjection)).toBe(true)
    })

    it('resolves the nearest schema-declared scope for a named policy', () => {
        const ScopedSecretPolicy = 'example.scoped-secret'
        const Container = Visibility.scope(
            Type.Object({
                ownerId: Type.String(),
                entries: Type.Array(
                    Type.Object({
                        secret: Visibility.protect(Type.Number(), {
                            policy: ScopedSecretPolicy
                        })
                    })
                )
            }),
            'example.container'
        )
        const Canonical = Type.Object({
            containers: Type.Array(Container)
        })
        const canonical = {
            containers: [
                { ownerId: 'player-1', entries: [{ secret: 11 }] },
                { ownerId: 'player-2', entries: [{ secret: 22 }] }
            ]
        }
        const resolvedOwnerIds: string[] = []
        const policies: Visibility.PolicyRegistry<typeof canonical> = {
            [ScopedSecretPolicy]: (context) => {
                const container = context.requireScope(Container)
                resolvedOwnerIds.push(container.ownerId)
                return (
                    context.perspective.kind === 'player' &&
                    context.perspective.playerId === container.ownerId
                )
            }
        }
        const projector = Visibility.createProjector(Canonical, { policies })

        expect(projector.project(canonical, playerPerspective)).toEqual({
            containers: [
                { ownerId: 'player-1', entries: [{ secret: 11 }] },
                { ownerId: 'player-2', entries: [{}] }
            ]
        })
        expect(resolvedOwnerIds).toEqual(['player-1', 'player-2'])
    })

    it('fails closed when a policy requires a scope that does not enclose its value', () => {
        const ScopedSecretPolicy = 'example.missing-scope'
        const ExpectedScope = Visibility.scope(
            Type.Object({ id: Type.String() }),
            'example.expected-scope'
        )
        const Canonical = Type.Object({
            secret: Visibility.protect(Type.Number(), { policy: ScopedSecretPolicy })
        })
        const projector = Visibility.createProjector(Canonical, {
            policies: {
                [ScopedSecretPolicy]: (context) => {
                    context.requireScope(ExpectedScope)
                    return true
                }
            }
        })

        expect(() => projector.project({ secret: 42 }, playerPerspective)).toThrow(
            'No enclosing visibility scope found for "example.expected-scope"'
        )
    })

    it('projects through intersections and the matching branch of a union', () => {
        const Entry = Type.Union([
            Type.Object({ kind: Type.Literal('public'), label: Type.String() }),
            Type.Object({
                kind: Type.Literal('secret'),
                label: Type.String(),
                code: Visibility.protect(Type.String(), {
                    policy: Visibility.Policy.HostOnly
                })
            })
        ])
        const Canonical = Type.Intersect([
            Type.Object({ id: Type.String() }),
            Type.Object({ entries: Type.Array(Entry) })
        ])

        const projector = Visibility.createProjector(Canonical)
        const projected = projector.project(
            {
                id: 'collection-1',
                entries: [
                    { kind: 'public', label: 'Public entry' },
                    { kind: 'secret', label: 'Protected entry', code: 'hidden' }
                ]
            },
            spectatorPerspective
        )

        expect(projected).toEqual({
            id: 'collection-1',
            entries: [
                { kind: 'public', label: 'Public entry' },
                { kind: 'secret', label: 'Protected entry' }
            ]
        })
        expect(Compile(projector.schema).Check(projected)).toBe(true)
    })

    it('resolves shared union references against each projector definition set', () => {
        const Entry = Type.Union([Type.Ref('Value'), Type.Null()])
        const numbers = Visibility.createProjector(
            Type.Cyclic({ Entries: Type.Array(Entry), Value: Type.Number() }, 'Entries')
        )
        const secrets = Visibility.createProjector(
            Type.Cyclic(
                {
                    Entries: Type.Array(Entry),
                    Value: Visibility.protect(Type.String(), {
                        policy: Visibility.Policy.HostOnly
                    })
                },
                'Entries'
            )
        )

        expect(numbers.project([42, null], spectatorPerspective)).toEqual([42, null])
        expect(secrets.project(['hidden', null], spectatorPerspective)).toEqual([null])
        expect(numbers.project([7], playerPerspective)).toEqual([7])
        expect(secrets.project(['another secret'], playerPerspective)).toEqual([])
    })

    it('rechecks values and privacy policies when projecting a reused union schema', () => {
        const Entry = Type.Union([
            Type.Object({
                playerId: Type.String(),
                secret: Visibility.protect(Type.String(), { policy: Visibility.Policy.Owner })
            }),
            Type.Null()
        ])
        const projector = Visibility.createProjector(Entry)
        const value = { playerId: 'player-1', secret: 'first' }

        expect(projector.project(value, playerPerspective)).toEqual(value)
        expect(projector.project(value, spectatorPerspective)).toEqual({ playerId: 'player-1' })
        value.secret = 'second'
        expect(projector.project(value, playerPerspective)).toEqual(value)
        expect(projector.project(null, spectatorPerspective)).toBeNull()
        Reflect.set(value, 'secret', 42)
        expect(() => projector.project(value, playerPerspective)).toThrow()
    })

    it('rejects matching union branches that expose different fields on repeated projections', () => {
        const projector = Visibility.createProjector(
            Type.Union([
                Type.Object({ secret: Type.String() }),
                Type.Object({
                    secret: Visibility.protect(Type.String(), {
                        policy: Visibility.Policy.HostOnly
                    })
                })
            ])
        )
        for (const perspective of [playerPerspective, spectatorPerspective]) {
            expect(() => projector.project({ secret: 'hidden' }, perspective)).toThrow(
                'Visibility projection is ambiguous across matching union branches'
            )
        }
    })

    it('fails closed when a named policy or redaction Adapter has no implementation', () => {
        const UnknownPolicy = Type.Object({
            secret: Visibility.protect(Type.String(), { policy: 'example.unknown' })
        })
        const UnknownAdapter = Type.Object({
            secret: Visibility.protect(Type.String(), {
                policy: Visibility.Policy.HostOnly,
                redaction: Visibility.redaction.replaceWith('example.unknown', Type.Boolean())
            })
        })

        expect(() => Visibility.createProjector(UnknownPolicy)).toThrow(
            'No visibility policy registered for "example.unknown"'
        )
        expect(() => Visibility.createProjector(UnknownAdapter)).toThrow(
            'No visibility redaction Adapter registered for "example.unknown"'
        )
    })

    it('matches uncached canonical validation when reusing a projection cache', () => {
        const Strict = Type.Object(
            {
                count: Type.Integer(),
                ratio: Type.Number(),
                tag: Type.Refine(Type.String(), (value) => value.startsWith('ok:')),
                items: Type.Array(Type.String(), { minItems: 1, maxItems: 2 }),
                optional: Type.Optional(Type.Boolean()),
                secret: Visibility.protect(Type.String(), { policy: Visibility.Policy.HostOnly })
            },
            { additionalProperties: false }
        )
        const projector = Visibility.createProjector(Strict)
        const cache = Visibility.createProjectionCache()
        const valid = {
            count: 2,
            ratio: 0.5,
            tag: 'ok:good',
            items: ['a'],
            optional: undefined,
            secret: 'hidden'
        }

        expect(projector.project(valid, spectatorPerspective, undefined, { cache })).toEqual(
            projector.project(valid, spectatorPerspective)
        )
        expect(projector.project(valid, spectatorPerspective, undefined, { cache })).toEqual({
            count: 2,
            ratio: 0.5,
            tag: 'ok:good',
            items: ['a']
        })

        const invalidCases: Record<string, unknown>[] = [
            { ...valid, count: 1.5 },
            { ...valid, ratio: Number.NaN },
            { ...valid, tag: 'bad' },
            { ...valid, items: [] },
            { ...valid, items: ['a', 'b', 'c'] },
            { ...valid, extra: true },
            { ratio: 0.5, tag: 'ok:good', items: ['a'], secret: 'hidden' }
        ]
        const wrappedProjector = Visibility.createProjector(Type.Object({ inner: Strict }))
        expect(
            wrappedProjector.project({ inner: valid }, spectatorPerspective, undefined, { cache })
        ).toEqual({ inner: { count: 2, ratio: 0.5, tag: 'ok:good', items: ['a'] } })
        for (const invalid of invalidCases) {
            const candidate = { inner: valid }
            Reflect.set(candidate, 'inner', invalid)
            expect(() => wrappedProjector.project(candidate, spectatorPerspective)).toThrow()
            expect(() =>
                wrappedProjector.project(candidate, spectatorPerspective, undefined, { cache })
            ).toThrow()
        }
    })
    it('does not cache an inner scope whose descendant depends on an outer scope', () => {
        const InnerScoped = Visibility.scope(
            Type.Object({ participant: SimultaneousAuctionParticipant }),
            'example.inner'
        )
        const NestedAuction = Visibility.scope(
            Type.Evaluate(
                Type.Intersect([SimultaneousAuction, Type.Object({ wrapped: InnerScoped })])
            ),
            SimultaneousAuctionVisibility.Scope
        )
        const projector = Visibility.createProjector(NestedAuction)
        const cache = Visibility.createProjectionCache()
        const sharedWrapped = {
            participant: { playerId: 'player-2', bid: 9, passed: false }
        }
        const resolved = {
            id: 'a1',
            type: AuctionType.Simultaneous as const,
            participants: [sharedWrapped.participant],
            tie: false,
            tieResolution: TieResolutionStrategy.FirstInOrder,
            winnerId: 'player-2',
            wrapped: sharedWrapped
        }
        const unresolved = {
            id: 'a1',
            type: AuctionType.Simultaneous as const,
            participants: [sharedWrapped.participant],
            tie: false,
            tieResolution: TieResolutionStrategy.FirstInOrder,
            wrapped: sharedWrapped
        }

        const projectedResolved = projector.project(resolved, playerPerspective, undefined, {
            cache
        })
        expect(projectedResolved.wrapped.participant.bid).toBe(9)

        const projectedUnresolved = projector.project(unresolved, playerPerspective, undefined, {
            cache
        })
        expect(projectedUnresolved.wrapped.participant.bid).toBeUndefined()
    })

    it('does not cache cyclic subtrees whose descendants depend on root state', () => {
        const Tree = Type.Cyclic(
            {
                Node: Type.Object({
                    secret: Visibility.protect(Type.String(), {
                        policy: { kind: 'stateEquals', field: 'phase', value: 'done' }
                    }),
                    children: Type.Array(Type.Ref('Node'))
                })
            },
            'Node'
        )
        const Root = Type.Object({
            phase: Type.String(),
            tree: Tree
        })
        const projector = Visibility.createProjector(Root)
        const cache = Visibility.createProjectionCache()
        const sharedTree = {
            secret: 'top',
            children: [{ secret: 'leaf', children: [] }]
        }

        const done = projector.project(
            { phase: 'done', tree: sharedTree },
            spectatorPerspective,
            undefined,
            {
                cache
            }
        )
        expect(done.tree.secret).toBe('top')
        expect(done.tree.children[0].secret).toBe('leaf')

        const active = projector.project(
            { phase: 'active', tree: sharedTree },
            spectatorPerspective,
            undefined,
            { cache }
        )
        expect(active.tree.secret).toBeUndefined()
        expect(active.tree.children[0].secret).toBeUndefined()
    })

    it('refuses reusing a ProjectionCache across perspectives or game configurations', () => {
        const Schema = Type.Object({
            secret: Visibility.protect(Type.String(), { policy: Visibility.Policy.HostOnly })
        })
        const projector = Visibility.createProjector(Schema)
        const cache = Visibility.createProjectionCache()

        projector.project({ secret: 'x' }, playerPerspective, { config: { mode: 1 } }, { cache })
        expect(() =>
            projector.project(
                { secret: 'x' },
                spectatorPerspective,
                { config: { mode: 1 } },
                {
                    cache
                }
            )
        ).toThrow('ProjectionCache cannot be reused across different perspectives')
        expect(() =>
            projector.project(
                { secret: 'x' },
                playerPerspective,
                { config: { mode: 2 } },
                { cache }
            )
        ).toThrow('ProjectionCache cannot be reused across different game configurations')
    })

    it('matches TypeBox for non-enumerable declared keys and newline record keys', () => {
        const Strict = Type.Object({ keep: Type.String() }, { additionalProperties: false })
        const strictProjector = Visibility.createProjector(Strict)
        const cache = Visibility.createProjectionCache()
        const withHiddenDeclared = { extra: 1 }
        Object.defineProperty(withHiddenDeclared, 'keep', { value: 'ok', enumerable: false })
        const wrapper = Visibility.createProjector(Type.Object({ inner: Strict }))
        const candidate = { inner: { keep: 'ok' } }
        Reflect.set(candidate, 'inner', withHiddenDeclared)
        expect(() =>
            strictProjector.project({ keep: 'ok' }, spectatorPerspective, undefined, { cache })
        ).not.toThrow()
        expect(() => wrapper.project(candidate, spectatorPerspective)).toThrow()
        expect(() =>
            wrapper.project(candidate, spectatorPerspective, undefined, { cache })
        ).toThrow()

        const Rec = Type.Record(Type.String(), Type.Number())
        const recProjector = Visibility.createProjector(Rec)
        const withNewline = { ok: 1 }
        Reflect.set(withNewline, 'a\nb', 'not-a-number')
        expect(
            recProjector.project(withNewline, spectatorPerspective, undefined, { cache })
        ).toEqual(recProjector.project(withNewline, spectatorPerspective))
    })
    it('preserves an own __proto__ key in a projected record without changing its prototype', () => {
        const Rec = Type.Record(Type.String(), Type.Number())
        const projector = Visibility.createProjector(Rec)
        const parsed: Record<string, number> = JSON.parse('{"__proto__":7,"ok":1}')
        const projected = projector.project(parsed, spectatorPerspective)
        expect(Object.getPrototypeOf(projected)).toBe(Object.prototype)
        expect(Object.hasOwn(projected, '__proto__')).toBe(true)
        expect(Object.getOwnPropertyDescriptor(projected, '__proto__')?.value).toBe(7)
        expect(projected.ok).toBe(1)
    })

    it('rejects undeclared non-enumerable keys under additionalProperties: false', () => {
        const Strict = Type.Object({ keep: Type.String() }, { additionalProperties: false })
        const wrapper = Visibility.createProjector(Type.Object({ inner: Strict }))
        const cache = Visibility.createProjectionCache()
        const withHiddenExtra = { keep: 'ok' }
        Object.defineProperty(withHiddenExtra, 'hiddenExtra', { value: 1, enumerable: false })
        expect(() => wrapper.project({ inner: withHiddenExtra }, spectatorPerspective)).toThrow()
        expect(() =>
            wrapper.project({ inner: withHiddenExtra }, spectatorPerspective, undefined, { cache })
        ).toThrow()
    })
})
