import type { GameAction } from '@tabletop/common'
import { Facing, type Space, targetSpaceOf } from '@tabletop/card-territory'
import {
    asPyramidColor,
    clockwise,
    FLY_TIME as FLY,
    MAJOR_TINTS,
    MOVE_TIME as MOVE,
    PYRAMID_BASE,
    STRIKE,
    POWER_TINTS,
    type PowerScene,
    type PowerShow,
    TURN_TIME as TURN,
    victory
} from '@tabletop/card-territory-ui'
import {
    portal,
    hangedMan,
    highPriestess,
    justice,
    levy,
    lovers,
    moon,
    scythe,
    star,
    STRUCK,
    sun,
    temperance,
    tower,
    wheel
} from './flavours.js'
import { winnersOf } from './winners.js'
import {
    type HydratedZarcanaGameState,
    isScoreGame,
    isUsePower,
    Power,
    STOCK,
    UseKind
} from '@tabletop/zarcana'

type Scene = PowerScene<HydratedZarcanaGameState>

// The colour a minion's ring flashes as it uses a power: its suit's, or a major's own where the
// shared flavours have one.
function tintOf(power: Power): string {
    switch (power) {
        case Power.Cup:
        case Power.Empress:
        case Power.Strength:
            return POWER_TINTS.cup
        case Power.Rod:
        case Power.Chariot:
            return POWER_TINTS.rod
        case Power.Disc:
        case Power.WheelOfFortune:
        case Power.Sun:
        case Power.Star:
            return POWER_TINTS.disc
        case Power.Sword:
        case Power.Death:
        case Power.Emperor:
        case Power.Tower:
            return POWER_TINTS.sword
        case Power.Devil:
            return MAJOR_TINTS.devil
        case Power.Hierophant:
            return MAJOR_TINTS.hierophant
        case Power.Hermit:
            return MAJOR_TINTS.hermit
        case Power.Lovers:
            return '#f0476f'
        case Power.Portal:
            return '#1f9e96'
        case Power.Temperance:
        case Power.HighPriestess:
            return '#4c9fe6'
        case Power.Moon:
            return '#7f9fe0'
        case Power.HangedMan:
            return '#7a5fd0'
        case Power.Justice:
            return MAJOR_TINTS.trade
        case Power.Judgement:
            return MAJOR_TINTS.judgement
        case Power.World:
        case Power.Doppelganger:
            return MAJOR_TINTS.world
        default:
            return '#fff'
    }
}

// The Devil's minion turning these pyramids, a cord to each and a comet round its foot.
export function devilShow(
    { before, after, round, body, chargesOf }: Scene,
    minionId: number,
    pieceIds: readonly number[]
): PowerShow {
    const charges = chargesOf([minionId], MAJOR_TINTS.devil)
    const minion = before.get(minionId)
    const [first, ...others] = pieceIds.flatMap((pieceId) => {
        const was = before.get(pieceId)
        const now = after.get(pieceId)
        if (!was || !now) return []
        const corded = minion && pieceId !== minionId
        return {
            at: was.at,
            outline: round(was),
            cord: corded ? { from: body(minion), to: body(was) } : undefined,
            clockwise: clockwise(was.pyramid.facing ?? Facing.Up, now.pyramid.facing ?? Facing.Up)
        }
    })
    if (!first) return { charges }
    return { effect: { kind: 'compel', ...first, time: TURN, others }, charges }
}

// The flavour a power's use plays on the board: where it strikes, trails, splashes or glints,
// and the ring the minion using it flashes. A card it lands is named, so the flavour waits for
// its flight.
export function powerShowOf(action: GameAction, scene: Scene): PowerShow | undefined {
    if (isScoreGame(action)) {
        const { territories } = scene.to.board
        return { charges: [], after: victory(scene, territories, winnersOf(scene.to), STRUCK) }
    }
    if (!isUsePower(action)) return undefined
    const { before, after, layout, round, card, body, height, tip, centreOf } = scene
    const use = action.use
    const result = action.metadata
    const charges =
        use.kind === UseKind.Copy
            ? []
            : scene.chargesOf([use.minionId], tintOf(result?.power ?? Power.Wild))
    // Where the minion using the power points, as it stood.
    const aimed = (): Space | undefined => {
        if (use.kind === UseKind.Copy) return use
        const minion = scene.from.board.pyramid(use.minionId)
        return minion ? targetSpaceOf(minion) : undefined
    }
    const cardAt = (state: HydratedZarcanaGameState, space: Space | undefined) =>
        space ? scene.territoryAt(state, space) : undefined
    // A card struck from the board, as it lay.
    const struck = () => {
        const territory = cardAt(scene.from, aimed())
        if (!territory) return { charges }
        const centre = centreOf(territory)
        const minion = use.kind === UseKind.Copy ? undefined : before.get(use.minionId)
        return {
            effect: {
                kind: 'strike' as const,
                from: minion ? [body(minion)] : [],
                to: centre,
                base: centre,
                outline: card(territory)
            },
            charges
        }
    }
    switch (use.kind) {
        case UseKind.Grow: {
            const grown = result?.swapped?.to
            const placed = grown === undefined ? undefined : after.get(grown)
            if (!placed) return { charges }
            return {
                effect: {
                    kind: 'seal',
                    at: placed.at,
                    outline: round(placed),
                    height: height(placed),
                    when: 0
                },
                charges
            }
        }
        case UseKind.PlaceInWasteland:
        case UseKind.Clone: {
            const placed = result?.added === undefined ? undefined : after.get(result.added)
            if (!placed) return { charges }
            if (use.kind === UseKind.PlaceInWasteland) {
                return { effect: lovers(placed.at, round(placed), height(placed)), charges }
            }
            return {
                effect: {
                    kind: 'splash',
                    at: placed.at,
                    outline: round(placed),
                    height: height(placed),
                    when: 0
                },
                charges
            }
        }
        case UseKind.Move: {
            const start = before.get(use.minionId)
            const end = after.get(use.minionId)
            if (!start || !end) return { charges }
            if (result?.power === Power.Portal) {
                return {
                    effect: portal(start.at, end.at, round(start), round(end)),
                    charges,
                    gated: use.minionId
                }
            }
            if (result?.power === Power.Hermit) {
                return {
                    effect: {
                        kind: 'lantern',
                        from: start.at,
                        to: end.at,
                        fromOutline: round(start),
                        toOutline: round(end),
                        time: MOVE
                    },
                    charges
                }
            }
            return {
                effect: {
                    kind: 'trail',
                    from: start.at,
                    to: end.at,
                    width: PYRAMID_BASE[STOCK.sizeOf(use.minionId)] * layout.pieceScale,
                    time: MOVE,
                    lift: height(end) * 0.55
                },
                charges
            }
        }
        case UseKind.Build: {
            const territory = cardAt(scene.to, aimed())
            if (!territory) return { charges }
            const landing = territory.cardId
            const centre = centreOf(territory)
            const minion = before.get(use.minionId)
            switch (result?.power) {
                case Power.WheelOfFortune:
                    return { effect: wheel(centre, card(territory)), charges, landing }
                case Power.Sun:
                    return { effect: sun(centre, card(territory)), charges, landing }
                case Power.Temperance:
                    if (!minion) return { charges }
                    return {
                        effect: temperance(tip(minion), centre, card(territory)),
                        charges,
                        landing
                    }
            }
            if (!minion) return { charges }
            return {
                effect: {
                    kind: 'pentacle',
                    at: centre,
                    outline: card(territory),
                    height: 40,
                    from: tip(minion),
                    stood: scene.from.board.countAt(territory) > 0,
                    when: FLY
                },
                charges,
                landing
            }
        }
        case UseKind.Attack: {
            const target = before.get(use.pieceId)
            const minion = before.get(use.minionId)
            if (!target) return { charges }
            const shatter =
                result?.swapped === undefined &&
                (result?.removed ?? []).some((pyramid) => pyramid.id === use.pieceId)
            const extra =
                use.demand !== undefined && minion
                    ? levy(body(target), tip(minion), use.demand, STRIKE)
                    : result?.power === Power.Death
                      ? scythe(body(target), STRIKE)
                      : undefined
            return {
                effect: {
                    kind: 'strike',
                    from: minion && use.minionId !== use.pieceId ? [body(minion)] : [],
                    to: body(target),
                    base: target.at,
                    outline: round(target),
                    piece: {
                        at: target.at,
                        color: target.color,
                        size: STOCK.sizeOf(target.pyramid.id),
                        pose: target.pose,
                        scale: layout.pieceScale,
                        shatter
                    }
                },
                charges,
                extra,
                ...(shatter ? { shattered: use.pieceId } : {})
            }
        }
        case UseKind.AttackCard: {
            const territory = cardAt(scene.from, aimed())
            if (result?.power !== Power.Tower || !territory) return struck()
            return { effect: tower(centreOf(territory), card(territory)), charges }
        }
        case UseKind.DestroySpace: {
            const minion = before.get(use.minionId)
            const space = scene.from.board.pyramid(use.minionId)
            if (!minion || !space) return { charges }
            const territory = cardAt(scene.from, space)
            return {
                effect: hangedMan(centreOf(space), territory ? card(territory) : round(minion)),
                charges
            }
        }
        case UseKind.Convert: {
            const target = before.get(use.pieceId)
            if (!target) return { charges }
            return {
                effect: {
                    kind: 'beam',
                    at: target.at,
                    outline: round(target),
                    height: height(target)
                },
                charges
            }
        }
        case UseKind.ReorientAround:
            return devilShow(
                scene,
                use.minionId,
                use.facings.map((change) => change.pieceId)
            )
        case UseKind.Transport: {
            const was = before.get(use.minionId)
            const now = after.get(use.minionId)
            const left = scene.from.board.pyramid(use.minionId)
            const territory = cardAt(scene.to, use)
            if (!was || !now || !left || !territory) return { charges }
            const lifted = cardAt(scene.from, left)
            return {
                effect: moon(
                    centreOf(left),
                    centreOf(use),
                    lifted ? card(lifted) : round(was),
                    card(territory)
                ),
                charges
            }
        }
        case UseKind.Recall: {
            const minion = before.get(use.minionId)
            if (!minion) return { charges }
            return {
                effect: { kind: 'call', at: tip(minion), outline: round(minion), base: minion.at },
                charges
            }
        }
        case UseKind.Copy: {
            const territory = cardAt(scene.from, use)
            if (!territory) return undefined
            return {
                effect: { kind: 'echo', at: centreOf(territory), outline: card(territory) },
                charges: []
            }
        }
        case UseKind.Trade: {
            const minion = before.get(use.minionId)
            if (!minion) return { charges }
            const colorOf = (factionId: number) =>
                asPyramidColor(scene.from.faction(factionId).color)
            return {
                effect: justice(tip(minion), minion.at, round(minion), [
                    colorOf(STOCK.factionOf(use.minionId)),
                    colorOf(use.factionId)
                ]),
                charges
            }
        }
        case UseKind.Draw: {
            const minion = before.get(use.minionId)
            const count = result?.drawnCount ?? 0
            // The Magician's card has no flavour of its own, his wild power after it the suit's.
            if (!minion || count === 0 || result?.power === Power.Magician) return { charges }
            return {
                effect:
                    result?.power === Power.Star
                        ? star(tip(minion), minion.at, round(minion), count)
                        : highPriestess(minion.at, tip(minion), round(minion)),
                charges
            }
        }
    }
}
