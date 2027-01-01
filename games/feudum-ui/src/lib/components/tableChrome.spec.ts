// @vitest-environment node
import { addPawn } from '@tabletop/feudum/testing'
import { render } from 'svelte/server'
import type { SeatPaint } from '$lib/model/seatPaint.js'
import { describe, expect, it, vi } from 'vitest'
import { HydratedFeudumGameState, RegionIds, StartingSpaceIds } from '@tabletop/feudum'
import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
import {
    guildTarget,
    markerTarget,
    pawnTarget,
    spaceTarget,
    stackTarget
} from '$lib/model/boardOffer.js'
import type { BoardOffer, BoardTarget, MarkerPreview } from '$lib/model/boardOffer.js'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import MapLayers from './map/MapLayers.svelte'
import PickChip from './map/PickChip.svelte'
import PickChrome from './map/PickChrome.svelte'
import TwoWayChips from './map/TwoWayChips.svelte'
import RegionStacks from './tracks/RegionStacks.svelte'

const A = StartingSpaceIds[0]
const Shaking = /<g data-pick-shake="true" class="[^"]*\bshake\b/
/**
 * docs/phone-rendering.md: opacity below 1 on a group or an svg is an effect; fill and stroke
 * opacity are not.
 */
const GroupOpacity = /\sopacity="/

describe('Board chrome (contract: Pick conventions, Board surface)', () => {
    const paintOf = () => ({
        fill: 'var(--feudum-map-ink)',
        ink: 'var(--feudum-map-ink)',
        edge: 'var(--feudum-map-ink)',
        owner: "Ana's"
    })

    function chromeWith(targets: BoardOffer['targets'], dimsRest = true): BoardChrome {
        return {
            ...PlainChrome,
            offer: { targets, dimsRest },
            press: vi.fn(),
            openStack: vi.fn()
        }
    }

    it('R-3.9 Lit, picked and being-decided each draw their ring; only a pick takes a press', () => {
        const at = { x: 10, y: 10 }
        const of = (role: 'lit' | 'picked' | 'being-decided' | 'dimmed') =>
            render(PickChrome, {
                props: {
                    target: spaceTarget(A),
                    chrome: chromeWith(new Map([[spaceTarget(A), { role }]])),
                    at,
                    width: 40,
                    label: 'A'
                }
            }).body

        expect(of('lit')).toContain('role="button"')
        expect(of('lit')).toContain('var(--feudum-accent)')
        expect(of('picked')).toContain('aria-pressed="true"')
        expect(of('being-decided')).not.toContain('role="button"')
        expect(of('dimmed')).not.toContain('role="button"')
        expect(of('dimmed')).not.toContain('var(--feudum-accent)')
    })

    it("R-X.1 a watcher's ring for a pick another seat decides is in that seat's colour, never gold", () => {
        const chrome: BoardChrome = {
            ...PlainChrome,
            offer: {
                targets: new Map([[spaceTarget(A), { role: 'being-decided' }]]),
                dimsRest: false,
                deciderId: 'p2'
            },
            paintOf: (playerId) => ({
                fill: playerId === 'p2' ? '#7a3fd1' : '#000000',
                ink: '#ffffff',
                edge: '#000000',
                owner: "Bram's"
            })
        }
        const body = render(PickChrome, {
            props: { target: spaceTarget(A), chrome, at: { x: 10, y: 10 }, width: 40, label: 'A' }
        }).body
        expect(body).toContain('stroke="#7a3fd1"')
        expect(body).not.toContain('var(--feudum-accent)')
        expect(body).not.toContain('var(--feudum-decided)')
        expect(body).not.toContain('stroke-dasharray="14 10"')
        expect(body).not.toContain('role="button"')
    })

    describe('lit and dim', () => {
        const at = { x: 10, y: 10 }
        const drawn = (
            targets: BoardOffer['targets'],
            extra: Partial<Pick<BoardChrome, 'ink' | 'refuse' | 'refused' | 'decline'>> = {}
        ) =>
            render(PickChrome, {
                props: {
                    target: spaceTarget(A),
                    chrome: { ...chromeWith(targets), ...extra },
                    at,
                    width: 40,
                    label: 'A'
                }
            }).body
        const named = (role: 'lit' | 'picked' | 'dimmed') =>
            new Map([[spaceTarget(A), { role }]]) as BoardOffer['targets']

        it("a lit ring takes the chrome's ink, and gold without one", () => {
            expect(drawn(named('lit'), { ink: 'var(--feudum-seat-blue)' })).toContain(
                'stroke="var(--feudum-seat-blue)"'
            )
            expect(drawn(named('lit'))).toContain('stroke="var(--feudum-accent)"')
        })

        it('a picked pick is drawn raised, with a glow in its ink', () => {
            const html = drawn(named('picked'))
            expect(html).toContain('data-pick-glow')
            expect(html).toContain('data-pick-raised')
            expect(html).toContain('data-pick-core')
            expect(drawn(named('lit'))).not.toContain('data-pick-core')
        })

        it('a ring has its glow and no dark line outside it, with no filter and no group opacity', () => {
            const refused = { refuse: vi.fn(), refused: spaceTarget(A) }
            for (const [role, ink, html] of [
                ['lit', 'accent', drawn(named('lit'))],
                ['picked', 'accent', drawn(named('picked'))],
                ['dimmed', 'danger', drawn(named('dimmed'), refused)]
            ] as const) {
                const glow = html.slice(html.indexOf('data-pick-glow')).split('</g>')[0]
                expect(glow.match(/stroke-opacity="/g), role).toHaveLength(4)
                expect(
                    glow.match(new RegExp(`stroke="var\\(--feudum-${ink}\\)"`, 'g')),
                    role
                ).toHaveLength(4)
                expect(html.slice(html.indexOf('data-pick-glow')), role).not.toContain(
                    'var(--feudum-halo)'
                )
                expect(html, role).not.toMatch(GroupOpacity)
                expect(html, role).not.toContain('filter')
            }
            expect(drawn(named('dimmed'))).not.toContain('data-pick-glow')
        })

        it("a picked space's ring, with no piece in it, rises a little, staying on its space", () => {
            expect(drawn(named('picked'))).toMatch(
                /<g data-pick-raised="true" class="[^"]*\braised\b[^"]*\bring-only\b/
            )
            const { piece } = pawnDrawn('picked')
            expect(piece).not.toContain('ring-only')
        })

        it('a target the offer names but dims takes a press that is refused, not a pick', () => {
            const html = drawn(named('dimmed'), { refuse: vi.fn() })
            expect(html).toContain('data-refuse-press')
            // A control to the board's double tap, outside the accessibility tree.
            expect(html).toMatch(
                /<rect[^>]*aria-hidden="true"[^>]*cursor="pointer"[^>]*data-refuse-press/
            )
            expect(html).not.toContain('role="button"')
            expect(drawn(new Map(), { refuse: vi.fn() })).not.toContain('data-refuse-press')
            expect(drawn(named('lit'), { refuse: vi.fn() })).not.toContain('data-refuse-press')
        })

        it('a lit extra the offer lets the seat turn down has its red cross beside its chip', () => {
            const chip = { kind: 'gain', label: 'iron', tone: 'amber' } as const
            const extra = new Map([
                [spaceTarget(A), { role: 'lit', chip, declines: true }]
            ]) as BoardOffer['targets']
            const html = drawn(extra, { decline: vi.fn() })
            expect(html).toContain('data-decline')
            expect(html).toMatch(/role="button"[^>]*aria-label="Turn down iron"/)
            expect(drawn(extra)).not.toContain('data-decline')
            const plain = new Map([
                [spaceTarget(A), { role: 'lit', chip }]
            ]) as BoardOffer['targets']
            expect(drawn(plain, { decline: vi.fn() })).not.toContain('data-decline')
        })

        it('a two-way choice with no default is two picture chips, each its own press', () => {
            const html = render(TwoWayChips, {
                props: {
                    choices: [
                        {
                            chip: {
                                kind: 'gain',
                                label: 'keep it',
                                tone: 'amber',
                                art: [{ kind: 'good', good: 'sulfur', count: 1 }]
                            },
                            press: vi.fn()
                        },
                        {
                            chip: { kind: 'gain', label: 'into the barrel', tone: 'amber' },
                            press: vi.fn()
                        }
                    ]
                }
            }).body
            expect(html).toContain('data-two-way')
            expect([...html.matchAll(/data-chip-press/g)]).toHaveLength(2)
            expect(html).toContain('aria-label="keep it"')
        })

        it('a marker on a chip is drawn, with no seat to paint it in its plain colour', () => {
            const chip = {
                kind: 'gain',
                label: 'Reinforcements · +1 marker',
                tone: 'amber',
                art: [{ kind: 'marker', count: 1 }]
            } as const
            const MarkerShape = /<polygon points="12,1 21.6,6.5 21.6,17.5 12,23 2.4,17.5 2.4,6.5"/
            const plain = render(PickChip, { props: { chip } }).body
            expect(plain).toMatch(MarkerShape)
            expect(plain).toContain('>1</text>')
            expect(plain).toContain('aria-label="Influence marker"')
            const paint = { fill: '#3366cc', ink: '#ffffff', edge: '#000000', owner: "Ana's" }
            expect(render(PickChip, { props: { chip, paint } }).body).toContain(
                'aria-label="Ana\'s influence marker"'
            )
        })

        it('R-3.16.3 a feast’s chip has each guest’s marker in its own colour, then the seat’s barrel with its sulfur', () => {
            const chip = {
                kind: 'cost',
                label: 'Feast with Ana or Bram, 1 barrel sulfur',
                tone: 'rose',
                art: [
                    { kind: 'marker', playerId: 'ana' },
                    { kind: 'marker', playerId: 'bram' },
                    { kind: 'barrel', holds: 'sulfur' }
                ]
            } as const
            const paintFor = (owner: string, fill: string) => ({
                fill,
                ink: '#ffffff',
                edge: '#000000',
                owner
            })
            const guests: Readonly<Record<string, SeatPaint>> = {
                ana: paintFor("Ana's", '#3366cc'),
                bram: paintFor("Bram's", '#cc6633')
            }
            const { body } = render(PickChip, {
                props: {
                    chip,
                    press: vi.fn(),
                    paint: paintFor("Cato's", '#339966'),
                    paintOf: (id: string) => guests[id] ?? paintFor('Nobody’s', '#111111')
                }
            })
            const at = [
                "Ana's influence marker",
                "Bram's influence marker",
                'data-feast-barrel'
            ].map((text) => body.indexOf(text))
            expect(at).not.toContain(-1)
            expect(at).toEqual(at.toSorted((a, b) => a - b))
            expect(body.slice(at[0], at[1])).toContain('#3366cc')
            expect(body.slice(at[1], at[2])).toContain('#cc6633')
            expect(body.slice(at[2])).toContain('#339966')
            expect(body).toContain('aria-label="Feast with Ana or Bram, 1 barrel sulfur"')
            expect(body).not.toContain('>Feast')
        })

        it('a refused target shakes in a red ring', () => {
            const html = drawn(named('dimmed'), { refuse: vi.fn(), refused: spaceTarget(A) })
            expect(html).toContain('data-pick-refused')
            expect(html).toContain('stroke="var(--feudum-danger)"')
            expect(html).toMatch(Shaking)
            const unrefused = drawn(named('dimmed'), { refuse: vi.fn() })
            expect(unrefused).not.toContain('data-pick-refused')
            expect(unrefused).not.toMatch(Shaking)
        })

        /** R-3.7.1, R-4.1.2 */
        function pieceDrawn(
            kind: 'pawn' | 'marker',
            role: 'picked' | 'dimmed',
            extra: Partial<Pick<BoardChrome, 'refuse' | 'refused'>> = {}
        ) {
            const host = new FeudumHost(3)
            const state = new HydratedFeudumGameState(structuredClone(host.state))
            const playerId = state.players[0].playerId
            let target: BoardTarget
            let world: string
            if (kind === 'pawn') {
                addPawn(state, playerId, 'farmer', A)
                const n = state.players[0].pawns.find(({ spaceId }) => spaceId === A)?.n ?? 1
                target = pawnTarget(playerId, n)
                world = `pawn:${playerId}:${n}`
            } else {
                state.spaces[A].ruler = { playerId, subject: false }
                target = markerTarget(A, playerId, 'ruler')
                world = `marker:${A}:ruler`
            }
            const chrome = { ...chromeWith(new Map([[target, { role }]])), ...extra }
            const html = render(MapLayers, { props: { state, paintOf, chrome } }).body
            host.close()
            const start = html.indexOf(`data-world="${world}"`)
            expect(start).toBeGreaterThan(-1)
            const piece = html.slice(start, html.indexOf('data-pick=', start))
            return { target, piece }
        }

        function pawnDrawn(
            role: 'picked' | 'dimmed',
            extra: Partial<Pick<BoardChrome, 'refuse' | 'refused'>> = {}
        ) {
            return pieceDrawn('pawn', role, extra)
        }

        it("a picked piece rises with its ring: the piece's own wrapper carries the lift over its shadow", () => {
            const { piece } = pawnDrawn('picked')
            expect(piece).toMatch(/<g data-pick-raised="true" class="[^"]*\braised\b/)
            expect(piece).toContain('data-pick-shadow')
            expect(piece).not.toMatch(Shaking)
        })

        it('a refused piece shakes with its ring', () => {
            const { target, piece } = pawnDrawn('dimmed', { refuse: vi.fn() })
            expect(piece).not.toMatch(Shaking)
            const refused = pawnDrawn('dimmed', { refuse: vi.fn(), refused: target })
            expect(refused.piece).toMatch(Shaking)
            expect(refused.piece).not.toContain('data-pick-raised')
        })

        it.each(['pawn', 'marker'] as const)(
            'a dimmed %s lies under its own veil, a refused one under none: neither is drawn see-through',
            (kind) => {
                const dim = pieceDrawn(kind, 'dimmed', { refuse: vi.fn() })
                expect(dim.piece).toContain('data-dim-veil="piece"')
                expect(dim.piece).not.toMatch(GroupOpacity)
                const { piece } = pieceDrawn(kind, 'dimmed', {
                    refuse: vi.fn(),
                    refused: dim.target
                })
                expect(piece).toMatch(Shaking)
                expect(piece).not.toMatch(GroupOpacity)
                expect(piece).not.toContain('data-dim-veil')
            }
        )

        it('a target that turns lit while still marked refused draws its lit ring, not the red one', () => {
            const html = drawn(named('lit'), { refuse: vi.fn(), refused: spaceTarget(A) })
            expect(html).not.toContain('data-pick-refused')
            expect(html).not.toContain('stroke="var(--feudum-danger)"')
            expect(html).toContain('stroke="var(--feudum-accent)"')
            expect(html).toContain('role="button"')
        })
    })

    it('R-3.9 A chip is anchored to its target, rose for a cost', () => {
        const html = render(PickChrome, {
            props: {
                target: spaceTarget(A),
                chrome: chromeWith(
                    new Map([
                        [
                            spaceTarget(A),
                            { role: 'lit', chip: { kind: 'cost', label: '2s', tone: 'rose' } }
                        ]
                    ])
                ),
                at: { x: 0, y: 0 },
                width: 40,
                label: 'A'
            }
        }).body
        expect(html).toContain('data-chip="rose"')
        expect(html).toContain('2s')
    })

    it('R-3.6.1 A chip that costs one good draws it alone; the words stay its name', () => {
        const chip = {
            kind: 'cost',
            label: '1 food',
            art: [{ kind: 'good', good: 'food', count: 1 }],
            tone: 'rose'
        } as const
        const html = render(PickChrome, {
            props: {
                target: spaceTarget(A),
                chrome: chromeWith(new Map([[spaceTarget(A), { role: 'lit', chip }]])),
                at: { x: 0, y: 0 },
                width: 40,
                label: 'A'
            }
        }).body
        expect(html).toContain('data-chip="rose"')
        expect(html).toContain('aria-label="1 food"')
        expect(html).toContain('aria-label="food"')
        expect(html).not.toMatch(/<text[^>]*>1<\/text>/)
        expect(html).not.toMatch(/<text[^>]*>1 food<\/text>/)
    })

    it('R-3.9.1 A step chip draws the disc it is, an arrow, the disc it becomes and the cost; no words', () => {
        const chip = {
            kind: 'cost',
            label: 'town to feudum · 1 seal',
            art: [
                { kind: 'disc', location: 'town' },
                { kind: 'step' },
                { kind: 'disc', location: 'feudum' },
                { kind: 'seal', count: 1 }
            ],
            tone: 'rose'
        } as const
        const html = render(PickChrome, {
            props: {
                target: spaceTarget(A),
                chrome: chromeWith(new Map([[spaceTarget(A), { role: 'lit', chip }]])),
                at: { x: 0, y: 0 },
                width: 40,
                label: 'A'
            }
        }).body
        expect(html).toContain('aria-label="town to feudum · 1 seal"')
        expect(html).toContain('aria-label="town"')
        expect(html).toContain('aria-label="feudum"')
        expect(html).toContain('aria-label="king\'s seal"')
        expect(html).toContain('data-chip-step')
        expect(html).not.toMatch(/<text[^>]*>1<\/text>/)
        expect(html).not.toContain('>town to feudum')
    })

    it('R-1.2 Each layer dims its own unlit elements; there is no scrim over the board', async () => {
        const host = new FeudumHost(3)
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const chrome = chromeWith(new Map([[spaceTarget(A), { role: 'lit' }]]))
        const html = render(MapLayers, { props: { state, paintOf, chrome } }).body

        // docs/phone-rendering.md: no group the size of the map fades as one.
        expect(html).not.toMatch(/data-layer="ground"[^>]*opacity=/)
        expect(html).not.toMatch(GroupOpacity)
        const veil = html.indexOf('data-dim-veil="ground"')
        expect(veil).toBeGreaterThan(html.indexOf('data-layer="routes"'))
        expect(veil).toBeLessThan(html.indexOf('data-layer="locations"'))
        expect(html).toContain(`data-pick="${spaceTarget(A)}"`)
        expect(html).toContain('data-pick-role="lit"')
        expect(html).toContain('data-pick-role="dimmed"')
        expect(html).not.toContain('--feudum-dim')
    })

    it("R-1.2 A lit space's chip is drawn over the pieces standing on it", () => {
        const host = new FeudumHost(3)
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const playerId = state.players[0].playerId
        addPawn(state, playerId, 'farmer', A)
        const chip = { kind: 'cost', label: '1 food', tone: 'rose' } as const
        const chrome = chromeWith(new Map([[spaceTarget(A), { role: 'lit', chip }]]))
        const html = render(MapLayers, { props: { state, paintOf, chrome } }).body
        const pawn = html.indexOf(`data-world="pawn:${playerId}:`)
        const chips = [...html.matchAll(/data-chip="rose"/g)].map(({ index }) => index)

        expect(pawn).toBeGreaterThan(-1)
        expect(chips).toHaveLength(1)
        expect(chips[0]).toBeGreaterThan(pawn)
        expect(html.indexOf('data-layer="chips"')).toBeGreaterThan(
            html.indexOf('data-layer="pieces"')
        )
    })

    it("R-3.12-H1 a lit pawn's extra draws its red cross beside its chip, over the pieces", () => {
        const host = new FeudumHost(3)
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const playerId = state.players[0].playerId
        addPawn(state, playerId, 'knight', A)
        const n = state.players[0].pawns.find(({ spaceId }) => spaceId === A)?.n ?? 1
        const chip = { kind: 'gain', label: 'Reinforcements', tone: 'amber' } as const
        const knight = pawnTarget(playerId, n)
        const chrome = {
            ...chromeWith(new Map([[knight, { role: 'lit', chip, declines: true }]])),
            decline: vi.fn()
        }
        const html = render(MapLayers, { props: { state, paintOf, chrome } }).body
        expect([...html.matchAll(/data-decline="Reinforcements"/g)]).toHaveLength(1)
        expect(html).toMatch(/role="button"[^>]*aria-label="Turn down Reinforcements"/)
        expect(html.indexOf('data-decline')).toBeGreaterThan(html.indexOf('data-layer="chips"'))
    })

    it('R-3.8 an Influence preview draws the new marker in its slot, a cross only where it declines', () => {
        const host = new FeudumHost(3)
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const playerId = state.players[0].playerId
        const preview = (declines: boolean): BoardChrome => {
            const previews: readonly MarkerPreview[] = [
                { spaceId: A, role: 'serf', target: spaceTarget(A), playerId, declines }
            ]
            return {
                ...chromeWith(new Map()),
                decline: vi.fn(),
                offer: { targets: new Map(), dimsRest: true, previews }
            }
        }
        const html = render(MapLayers, { props: { state, paintOf, chrome: preview(true) } }).body
        expect(html).toContain(`data-marker-preview="${A}"`)
        expect(html).toContain('data-preview-role="serf"')
        expect(html).toMatch(/aria-label="New serf marker at [^"]+"/)
        expect(html).toMatch(/aria-label="Turn down [^"]+ marker"/)
        expect(html.indexOf('data-layer="previews"')).toBeGreaterThan(
            html.indexOf('data-layer="pieces"')
        )
        const kept = render(MapLayers, { props: { state, paintOf, chrome: preview(false) } }).body
        expect(kept).toContain(`data-marker-preview="${A}"`)
        expect(kept).not.toContain('data-decline')
    })

    it('R-1.2 At rest a layer draws no ring, no dim and no press', async () => {
        const host = new FeudumHost(3)
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const html = render(MapLayers, { props: { state, paintOf } }).body

        expect(html).not.toMatch(GroupOpacity)
        expect(html).not.toContain('data-dim-veil')
        expect(html).not.toContain('role="button"')
        expect(html).toContain('data-pick-role="plain"')
    })

    it('R-4.3.1 A stack opens its view on a press unless a pick lights it', async () => {
        const host = new FeudumHost(3)
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const [region] = RegionIds
        const html = render(RegionStacks, {
            props: {
                state,
                chrome: chromeWith(new Map([[stackTarget(region), { role: 'lit' }]]), false)
            }
        }).body

        expect(html).not.toContain(`data-open-stack="${region}"`)
        expect(html).toContain(`data-open-stack="${RegionIds[1]}"`)
        expect(html).toContain(`data-pick="${stackTarget(region)}"`)
    })

    it("R-1.2 A space and a marker on it are pressed by the space's name, never its id", () => {
        const host = new FeudumHost(3)
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const playerId = state.players[0].playerId
        state.spaces['space.sea.2'].serf = { playerId }
        const chrome = chromeWith(
            new Map([
                [spaceTarget('space.desert.4'), { role: 'lit' }],
                [spaceTarget('space.sea.1'), { role: 'lit' }],
                [markerTarget('space.sea.2', playerId, 'serf'), { role: 'lit' }]
            ])
        )
        const html = render(MapLayers, { props: { state, paintOf, chrome } }).body
        const names = [...html.matchAll(/role="button"[^>]*aria-label="([^"]*)"/g)].map(
            ([, name]) => name
        )

        expect(names).toEqual(
            expect.arrayContaining([
                'the fourth desert from the left',
                'the second sea from the left',
                'serf at the first sea from the left'
            ])
        )
        expect(names.filter((name) => name.includes('space.'))).toEqual([])
    })

    it('R-4.6 A guild is a target as well', () => {
        expect(guildTarget('monk')).toBe('guild:monk')
    })
})
