import type { GameAction } from '@tabletop/common'
import type { Space } from '@tabletop/card-territory'
import {
    drawPyramid,
    fx,
    PYRAMID_BASE,
    PYRAMID_HEIGHT,
    type PlacedPiece,
    type PowerScene,
    type PowerShow,
    type RocketFlight,
    type TablePyramid
} from '@tabletop/card-territory-ui'
import { SUIT_INKS } from '$lib/model/suits.js'
import type { Body } from './flavours/body.js'
import { folded } from './flavours/blueprint.js'
import { built } from './flavours/building.js'
import { wrecked } from './flavours/crane.js'
import { flagged } from './flavours/flag.js'
import { lifted } from './flavours/lift.js'
import { marquee } from './flavours/marquee.js'
import { wonIn } from './flavours/won.js'
import { exhaust, hatching, hatchling, wings } from './flavours.js'
import {
    type HydratedZarkCityGameState,
    isAttack,
    isBuild,
    isFly,
    isGrow,
    isHatch,
    isMove,
    isPlaceStarter,
    isSpawn,
    suitOf,
    STOCK
} from '@tabletop/zark-city'

type Scene = PowerScene<HydratedZarkCityGameState>
type Placed = PlacedPiece<TablePyramid>

// The flavour each turn option plays on the board: a pyramid moves as a rocket, a grow lifts it on a
// new storey, a spawn folds up off a blueprint, a card laid has the city go up behind it, a crane's
// ball demolishes, a flag is planted on one converted, a card hatched on bears an egg, and one flown is carried on wings. The
// move that wins raises the marquee as well.
export function powerShowOf(action: GameAction, scene: Scene): PowerShow | undefined {
    const show = optionShowOf(action, scene)
    const won = scene.from.win ? undefined : wonIn(scene.to, scene.layout, scene.view)
    return won ? { charges: [], ...show, after: marquee(won) } : show
}

function optionShowOf(action: GameAction, scene: Scene): PowerShow | undefined {
    const { before, after, layout, view, round, card, height, centreOf } = scene
    const cardAt = (state: HydratedZarkCityGameState, space: Space) =>
        scene.territoryAt(state, space)
    // A card laid, the city going up behind it once its flight is over.
    const laid = (space: Space): PowerShow => {
        const territory = cardAt(scene.to, space)
        if (!territory) return { charges: [] }
        const { cardId } = territory
        const effect = built({ at: centreOf(territory), side: layout.shape.short, cardId })
        return { effect, charges: [], landing: cardId }
    }
    const bodyOf = (placed: Placed): Body => ({
        pieceId: placed.pyramid.id,
        at: placed.at,
        size: STOCK.sizeOf(placed.pyramid.id),
        color: placed.color,
        yaw: placed.pose.kind === 'star' ? placed.pose.yaw : 0,
        scale: layout.pieceScale,
        reach: fx.outlineReach(round(placed)),
        card: centreOf(placed.pyramid),
        side: layout.shape.short
    })
    if (isMove(action)) {
        const start = before.get(action.pieceId)
        const end = after.get(action.pieceId)
        if (!start || !end) return undefined
        if (start.pose.kind === 'turning' || end.pose.kind === 'turning') return undefined
        const rocket: RocketFlight = {
            pieceId: action.pieceId,
            size: STOCK.sizeOf(action.pieceId),
            from: start.at,
            to: end.at,
            start: start.pose,
            end: end.pose,
            scale: layout.pieceScale
        }
        return { effect: exhaust(rocket, round(start)), charges: [], rocket }
    }
    if (isGrow(action)) {
        const old = before.get(action.pieceId)
        const grown = action.metadata?.to
        const now = grown === undefined ? undefined : after.get(grown)
        if (!old || !now || now.pose.kind !== 'star') return undefined
        const sizeOf = (placed: typeof now) => {
            const size = STOCK.sizeOf(placed.pyramid.id)
            return {
                side: PYRAMID_BASE[size] * layout.pieceScale,
                height: PYRAMID_HEIGHT[size] * layout.pieceScale,
                pips: drawPyramid(view, now.color, size, now.pose).pips
            }
        }
        return {
            ...lifted({
                pieceId: now.pyramid.id,
                from: old.at,
                to: now.at,
                was: sizeOf(old),
                now: sizeOf(now),
                scale: layout.pieceScale,
                reach: fx.outlineReach(round(now)),
                yaw: now.pose.yaw,
                rise: view.rise
            }),
            charges: []
        }
    }
    if (isSpawn(action)) {
        const added = action.metadata?.pieceId
        const placed = added === undefined ? undefined : after.get(added)
        if (!placed) return undefined
        return { ...folded(bodyOf(placed), view), charges: [] }
    }
    if (isHatch(action)) {
        const pieceId = action.metadata?.pieceId
        const placed = pieceId === undefined ? undefined : after.get(pieceId)
        const territory = cardAt(scene.to, action)
        if (pieceId === undefined || !placed || !territory) return undefined
        return {
            effect: hatching(placed.at, height(placed), round(placed)),
            charges: [],
            landing: territory.cardId,
            appears: hatchling(pieceId, height(placed), round(placed))
        }
    }
    if (isBuild(action) || isPlaceStarter(action)) return laid(action)
    if (isAttack(action)) {
        const target = before.get(action.pieceId)
        if (!target) return undefined
        if (action.convertTo !== undefined) {
            const added = action.metadata?.added
            const now = added === undefined ? undefined : after.get(added)
            return now && { ...flagged(bodyOf(target), bodyOf(now), view), charges: [] }
        }
        const far = ({ at }: typeof target) => Math.hypot(at.x - target.at.x, at.y - target.at.y)
        const attackerId = scene.from.factionOf(action.playerId).id
        const [attacker] = [...before.values()]
            .filter(({ pyramid }) => STOCK.factionOf(pyramid.id) === attackerId)
            .toSorted((a, b) => far(a) - far(b))
        return { ...wrecked(bodyOf(target), attacker?.at, view), charges: [] }
    }
    if (isFly(action)) {
        const was = cardAt(scene.from, action.from)
        const now = cardAt(scene.to, action.to)
        if (!was || !now) return undefined
        return {
            effect: wings(
                centreOf(was),
                centreOf(now),
                card(now),
                SUIT_INKS.light[suitOf(action.aceId)].main
            ),
            charges: []
        }
    }
    return undefined
}
