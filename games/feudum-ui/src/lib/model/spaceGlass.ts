import type { BoundingBox, Point } from '@tabletop/common'
import {
    Spaces,
    type Good,
    type HydratedFeudumGameState,
    type Space,
    type SpaceId,
    type VesselType
} from '@tabletop/feudum'
import {
    CountChipHeight,
    GoodCountOffset,
    GoodCountRadius,
    LandscapeCountOffset,
    LandscapeSize,
    MapArea,
    MarkerSize,
    MonsterSize,
    PawnSize,
    VesselCountOffset,
    VesselSize,
    plateBox,
    plateSlot,
    spaceGeometry
} from '$lib/utils/boardGeometry.js'
import type { BoardOffer } from './boardOffer.js'
import { abandonedVessels, goodKinds, pieceKey, type MapPiece } from './mapView.js'
import { shownOn } from './shownPieces.js'

/** In board units. */
export const GlassAcross = 224
const GlassRim = 1
const FarthestGood = 210
const LandscapeCorner = 4
const VesselCorner = 3
const PlateCorner = 8

export type TrayPiece =
    | MapPiece
    | { readonly kind: 'vessel'; readonly vessel: VesselType; readonly count: number }
    | { readonly kind: 'good'; readonly good: Good; readonly count: number }

export interface SpaceGlass {
    /** In board units. */
    readonly view: BoundingBox
    readonly spaces: readonly Space[]
    readonly tray: readonly TrayPiece[]
}

interface Part extends BoundingBox {
    readonly corner: number
}

interface Standing {
    readonly key: string
    readonly parts: readonly Part[]
    readonly lent?: TrayPiece
}

export function trayKey(piece: TrayPiece, spaceId: SpaceId): string {
    switch (piece.kind) {
        case 'vessel':
            return `vessel:${spaceId}:${piece.vessel}`
        case 'good':
            return `good:${spaceId}:${piece.good}`
        default:
            return pieceKey(piece)
    }
}

function part(at: Point, width: number, height: number, corner: number): Part {
    return { x: at.x - width / 2, y: at.y - height / 2, width, height, corner }
}

const counted = (at: Point, by: Point, radius: number, isTold: boolean): readonly Part[] =>
    isTold ? [part({ x: at.x + by.x, y: at.y + by.y }, 2 * radius, 2 * radius, radius)] : []

/** R-4.1 */
export function standingOn(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): readonly Standing[] {
    const { ruler, serf, landscape, vessels, goods } = state.spaces[spaceId]
    const places = spaceGeometry(spaceId)
    const marker = (role: 'ruler' | 'subject' | 'serf'): Standing => ({
        key: `marker:${spaceId}:${role}`,
        parts: [part(places[role], MarkerSize, MarkerSize, MarkerSize / 2)]
    })
    const lent = (piece: TrayPiece, parts: readonly Part[]): Standing => ({
        key: trayKey(piece, spaceId),
        parts,
        lent: piece
    })
    return [
        ...shownOn(state, offer, spaceId).shown.map((piece, slot) => {
            const at = places.pieceSlots[slot]
            return lent(piece, [
                piece.kind === 'pawn'
                    ? part(at, PawnSize, PawnSize, PawnSize / 4)
                    : part(at, MonsterSize, MonsterSize, MonsterSize / 2)
            ])
        }),
        ...(ruler ? [marker('ruler')] : []),
        ...(ruler?.subject ? [marker('subject')] : []),
        ...(serf ? [marker('serf')] : []),
        ...(landscape
            ? [
                  {
                      key: `landscape:${spaceId}`,
                      parts: [
                          part(places.landscape, LandscapeSize, LandscapeSize, LandscapeCorner),
                          ...counted(
                              places.landscape,
                              LandscapeCountOffset,
                              CountChipHeight / 2,
                              landscape.amount > 0
                          )
                      ]
                  }
              ]
            : []),
        ...abandonedVessels(vessels).map((held) => {
            const at = places.vessels[held.vessel]
            return lent({ kind: 'vessel', ...held }, [
                part(at, VesselSize, (VesselSize * 2) / 3, VesselCorner),
                ...counted(at, VesselCountOffset, CountChipHeight / 2, held.count > 1)
            ])
        }),
        // A good lies on its plate, which is as long as the kinds up to it are many.
        ...goodKinds(goods).map((held, slot) =>
            lent({ kind: 'good', ...held }, [
                { ...plateBox(places.plate, slot + 1), corner: PlateCorner },
                ...counted(
                    plateSlot(places.plate, slot),
                    GoodCountOffset,
                    GoodCountRadius,
                    held.count > 1
                )
            ])
        )
    ]
}

const viewFrom = ({ x, y }: Point): BoundingBox => ({
    x: x - GlassAcross / 2,
    y: y - GlassAcross / 2,
    width: GlassAcross,
    height: GlassAcross
})

const standsIn = (middle: Point, { parts }: Standing) =>
    parts.every(({ x, y, width, height, corner }) => {
        const across = Math.max(middle.x - x, x + width - middle.x) - corner
        const down = Math.max(middle.y - y, y + height - middle.y) - corner
        const farthest = Math.hypot(Math.max(0, across), Math.max(0, down)) + corner
        return farthest <= GlassAcross / 2 - GlassRim
    })

const clamped = (value: number, from: number, across: number) =>
    Math.min(from + across - GlassAcross / 2, Math.max(from + GlassAcross / 2, value))

function middleFor(spaceId: SpaceId, standing: readonly Standing[]): Point {
    const { centre } = spaceGeometry(spaceId)
    const inside = {
        x: clamped(centre.x, MapArea.x, MapArea.width),
        y: clamped(centre.y, MapArea.y, MapArea.height)
    }
    const steps = Math.ceil(Math.hypot(inside.x - centre.x, inside.y - centre.y))
    const fixed = standing.filter(({ lent }) => !lent)
    const held = (middle: Point, among: readonly Standing[]) =>
        among.filter((one) => standsIn(middle, one)).length
    const holdsAsMuch = (next: Point, best: Point) => {
        const more = held(next, fixed) - held(best, fixed)
        return more > 0 || (more === 0 && held(next, standing) >= held(best, standing))
    }
    return Array.from({ length: steps }, (_, step) => (step + 1) / steps)
        .map((way) => ({
            x: centre.x + (inside.x - centre.x) * way,
            y: centre.y + (inside.y - centre.y) * way
        }))
        .reduce((best, next) => (holdsAsMuch(next, best) ? next : best), centre)
}

export function spaceGlassOf(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): SpaceGlass {
    const standing = standingOn(state, offer, spaceId)
    const middle = middleFor(spaceId, standing)
    const reach = GlassAcross / 2 + FarthestGood
    return {
        view: viewFrom(middle),
        spaces: Spaces.filter(({ id }) => {
            const { centre } = spaceGeometry(id)
            return Math.abs(centre.x - middle.x) < reach && Math.abs(centre.y - middle.y) < reach
        }),
        tray: [
            ...shownOn(state, offer, spaceId).folded,
            ...standing.flatMap((one) => (one.lent && !standsIn(middle, one) ? [one.lent] : []))
        ]
    }
}
