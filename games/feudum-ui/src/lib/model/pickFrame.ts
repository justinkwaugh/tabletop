import {
    GuildAreaHeight,
    GuildAreas,
    GuildAreaWidth,
    MapArea,
    ServiceSpaces,
    SpaceCentres,
    spaceGeometry,
    StackCentres,
    VoyageSpaces
} from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import {
    EpicVoyageTrack,
    GuildIds,
    MilitaryServiceTrack,
    Spaces,
    type GuildId,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import { isPiece, type BoardOffer, type BoardTarget } from './boardOffer.js'
import type { StandsIn, ToBeat } from './clearView.js'
import { litBoxes, litTargets } from './litBoxes.js'
import {
    crossEdges,
    ownChipBoxes,
    ownCrossEdges,
    previewCrossBoxes,
    spaceChipBoxes
} from './ownChips.js'
import { ChipMargin, TargetRoom, unionOfBoxes, type ViewRoom } from './packedChips.js'
import { PickedRise } from './pickLook.js'
import type { PickPlace } from './pickPlace.js'
import { reeveGuildOf } from './reeveSpot.js'
import { PieceFrame, shownOn, standingRings } from './spaceChips.js'

export interface PickFrame {
    readonly key: string
    readonly rect: BoundingBox
    /**
     * In px per board unit: the chips are the same size on screen at any zoom, so they take more of
     * the board the smaller it is.
     */
    readonly at?: (scale: number, room?: ViewRoom) => BoundingBox
    readonly clear?: (scale: number, room?: ViewRoom) => boolean
    readonly place?: (scale: number, room?: ViewRoom) => PickPlace
    readonly popupAnchor?: BoardTarget
    /** R-4.3-H3 */
    readonly owes?: true
    readonly standsIn?: (view: TableView, covered?: BoundingBox, toBeat?: ToBeat) => StandsIn
    readonly part?: BoundingBox
    readonly keepsView?: true
    /** R-3.14.2 */
    readonly leaves?: BoundingBox
}

export interface MeetingFrame extends Required<Pick<PickFrame, 'key' | 'rect' | 'at' | 'clear'>> {
    readonly boxes: (scale: number, room?: ViewRoom) => readonly BoundingBox[]
}

/** In px. */
export const SidesApart = 8

const SpacePoints = new Map<string, Point>(Object.entries(SpaceCentres))

const StackPoints = new Map<string, Point>(Object.entries(StackCentres))

function ownChipCorners(
    offer: BoardOffer,
    targets: readonly BoardTarget[],
    placed: readonly Placed[],
    area: Placed['area']
): Point[] {
    return targets.flatMap((target, index) =>
        placed[index]?.area === area
            ? [...boxCorners(ownChipBoxes(offer, target)), ...ownCrossEdges(offer, target)]
            : []
    )
}

function chipCorners(state: HydratedFeudumGameState, offer: BoardOffer): Point[] {
    return [
        ...boxCorners([...spaceChipBoxes(state, offer), ...previewCrossBoxes(offer)]),
        ...crossEdges(state, offer)
    ]
}

function enclosing(first: BoundingBox, second: BoundingBox): BoundingBox {
    if (!(second.width > 0)) {
        return first
    }
    const left = Math.min(first.x, second.x)
    const top = Math.min(first.y, second.y)
    const right = Math.max(first.x + first.width, second.x + second.width)
    const bottom = Math.max(first.y + first.height, second.y + second.height)
    return { x: left, y: top, width: right - left, height: bottom - top }
}

export function unionOf(points: readonly Point[], room: number): BoundingBox {
    const left = Math.min(...points.map(({ x }) => x)) - room
    const top = Math.min(...points.map(({ y }) => y)) - room
    const right = Math.max(...points.map(({ x }) => x)) + room
    const bottom = Math.max(...points.map(({ y }) => y)) + room
    return { x: left, y: top, width: right - left, height: bottom - top }
}

function boardsOf(guilds: readonly GuildId[]): BoundingBox {
    const corners = guilds.flatMap((guild) => {
        const { x, y } = GuildAreas[guild]
        return [
            { x, y },
            { x: x + GuildAreaWidth, y: y + GuildAreaHeight }
        ]
    })
    return unionOf(corners, 0)
}

function oneSideOf(guilds: readonly GuildId[]): BoundingBox | undefined {
    const middle = MapArea.x + MapArea.width / 2
    const left = guilds.filter((guild) => GuildAreas[guild].x < middle)
    const right = guilds.filter((guild) => GuildAreas[guild].x >= middle)
    return left.length > 0 && right.length > 0
        ? boardsOf(left.length > right.length ? left : right)
        : undefined
}

export function grownFrame(frame: PickFrame | undefined, guild: GuildId): PickFrame | undefined {
    if (!frame?.part) {
        return frame
    }
    const part = boardsOf([guild])
    return { ...frame, part, place: () => ({ anchors: [part], lit: [] }) }
}

function pieceSpace(state: HydratedFeudumGameState, target: string): string | undefined {
    const [kind, id, n] = target.split(':')
    if (kind === 'monster') {
        return Object.entries(state.monsters).find(([monster]) => monster === id)?.[1].spaceId
    }
    return state.players
        .find(({ playerId }) => playerId === id)
        ?.pawns.find((pawn) => String(pawn.n) === n)?.spaceId
}

type Placed =
    | { readonly area: 'map'; readonly at?: Point }
    | { readonly area: 'guild'; readonly guild: GuildId }
    | { readonly area: 'tracks'; readonly at?: Point }

/** R-1.2 */
function placeOf(state: HydratedFeudumGameState, target: BoardTarget): Placed {
    const [kind = '', id = ''] = target.split(':')
    switch (kind) {
        case 'guild': {
            const guild = GuildIds.find((each) => each === id)
            assertExists(guild, `${target} is a guild`)
            return { area: 'guild', guild }
        }
        case 'reeve': {
            // R-4.7
            const guild = reeveGuildOf(target.slice('reeve:'.length))
            assertExists(guild, `${target} is a guild track space`)
            return { area: 'guild', guild }
        }
        case 'voyage': {
            const space = EpicVoyageTrack.find((row) => String(row.space) === id)
            return { area: 'tracks', at: space && VoyageSpaces.get(space.id) }
        }
        case 'military': {
            const space = MilitaryServiceTrack.find((row) => String(row.space) === id)
            return { area: 'tracks', at: space && ServiceSpaces.get(space.id) }
        }
        case 'stack': {
            return { area: 'map', at: StackPoints.get(id) }
        }
        case 'pawn':
        case 'monster': {
            const spaceId = pieceSpace(state, target)
            assertExists(spaceId, `${target} stands on the map`)
            return { area: 'map', at: SpacePoints.get(spaceId) }
        }
        default: {
            return { area: 'map', at: SpacePoints.get(id) }
        }
    }
}

function aroundOf({ x, y }: Point, room: number): Point[] {
    return [
        { x: x - room, y: y - room },
        { x: x + room, y: y + room }
    ]
}

export function spaceAt(target: BoardTarget | undefined): Point | undefined {
    return target?.startsWith('space:') ? SpacePoints.get(target.slice('space:'.length)) : undefined
}

function spaceNamed(id: string | undefined): SpaceId | undefined {
    return Spaces.find((space) => space.id === id)?.id
}

function pickedSpace(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    target: BoardTarget
): SpaceId | undefined {
    const [kind = '', id = ''] = target.split(':')
    if (kind === 'pawn' || kind === 'monster') {
        return (
            offer.staged?.find((staged) => staged.target === target)?.to ??
            spaceNamed(pieceSpace(state, target))
        )
    }
    return spaceNamed(id)
}

function stagedCorners(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    opened: boolean
): Point[] {
    // A Move's lone piece picked for the seat, with no step staged, frames only what it lights.
    const picked = opened
        ? [...offer.targets].flatMap(([target, { role }]) =>
              role === 'picked' ? [pickedSpace(state, offer, target)] : []
          )
        : []
    const moved = (offer.staged ?? []).map(({ to }) => to)
    const ghosts = new Set((offer.staged ?? []).map(({ from }) => from))
    const stepped = (offer.trail ?? []).flatMap(({ from, to }) => [from, to])
    const spaces = new Set(
        [...picked, ...moved, ...ghosts, ...stepped].filter((id) => id !== undefined)
    )
    return [...spaces].flatMap((spaceId) => {
        const { centre, pieceSlots } = spaceGeometry(spaceId)
        const shown = shownOn(state, offer, spaceId).shown.length
        const slots = pieceSlots.slice(0, shown + (ghosts.has(spaceId) ? 1 : 0))
        return [
            ...aroundOf(centre, TargetRoom),
            ...slots.flatMap((at) => aroundOf(at, PieceFrame / 2)),
            ...(picked.includes(spaceId)
                ? slots.map(({ x, y }) => ({ x, y: y - PieceFrame / 2 - PickedRise }))
                : [])
        ]
    })
}

/** R-4.8.2 */
export interface FrameExtra extends Pick<PickFrame, 'leaves'> {
    readonly key: string
    readonly boxes: readonly BoundingBox[]
}

function boxCorners(boxes: readonly BoundingBox[]): Point[] {
    return boxes.flatMap(({ x, y, width, height }) => [
        { x, y },
        { x: x + width, y: y + height }
    ])
}

/** A fight drawn anew is framed anew, and the same drawing keeps its frame. */
function extraKey({ key, boxes }: FrameExtra): string {
    const drawn = boxes.map(({ x, y, width, height }) =>
        [x, y, width, height].map(Math.round).join(',')
    )
    return [key, ...drawn].join(' ')
}

export function pickFrameOf(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    popupAnchor?: BoardTarget,
    extra?: FrameExtra
): PickFrame | undefined {
    const lit = litTargets(offer)
    const targets =
        popupAnchor && !lit.includes(popupAnchor) ? [...lit, popupAnchor].toSorted() : lit
    const extraCorners = extra ? boxCorners(extra.boxes) : []
    const staged = stagedCorners(state, offer, extra !== undefined)
    const picked = [...offer.targets]
        .filter(([, { role }]) => role === 'picked')
        .map(([target]) => target)
        .toSorted()
    const key = [...targets, ...picked, ...(extra ? [extraKey(extra)] : [])].join(' ')
    if (targets.length === 0) {
        const around = [...extraCorners, ...staged]
        return extra && around.length > 0 ? { key, rect: unionOf(around, ChipMargin) } : undefined
    }
    const anchored = popupAnchor && placeOf(state, popupAnchor)
    if (anchored?.area === 'guild') {
        return { key, rect: boardsOf([anchored.guild]) }
    }
    const placed = targets.map((target) => placeOf(state, target))
    const points = (area: 'map' | 'tracks') =>
        placed.flatMap((place) =>
            place.area === area && 'at' in place && place.at ? [place.at] : []
        )
    const guilds = placed.flatMap((place) => (place.area === 'guild' ? [place.guild] : []))
    if (guilds.length > 0) {
        const part = oneSideOf(guilds)
        // R-4.7
        const reeves = ownChipCorners(offer, targets, placed, 'guild')
        const boards = boardsOf(guilds)
        const rect = reeves.length > 0 ? enclosing(boards, unionOf(reeves, 0)) : boards
        return { key, rect, ...(part ? { part } : {}) }
    }
    const onMap = points('map')
    if (onMap.length > 0) {
        const chips = unionOf(
            [
                ...chipCorners(state, offer),
                ...ownChipCorners(offer, targets, placed, 'map'),
                ...extraCorners,
                ...staged
            ],
            ChipMargin
        )
        const rect = enclosing(unionOf(onMap, TargetRoom), chips)
        return {
            key,
            rect: offer.packed?.window ? unionOfBoxes([rect, offer.packed.window]) : rect
        }
    }
    const onTracks = points('tracks')
    if (onTracks.length === 0) {
        return undefined
    }
    const chips = unionOf(ownChipCorners(offer, targets, placed, 'tracks'), ChipMargin)
    return { key, rect: enclosing(unionOf(onTracks, TargetRoom), chips) }
}

export function pickPlaceOf(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    popupAnchor?: BoardTarget,
    extra?: FrameExtra,
    marked = false
): PickPlace {
    const picked = [...offer.targets].flatMap(([target, { role }]) =>
        role === 'picked' ? [target] : []
    )
    const anchorPlace = popupAnchor && placeOf(state, popupAnchor)
    const anchorBox =
        anchorPlace?.area === 'guild'
            ? boardsOf([anchorPlace.guild])
            : anchorPlace?.at && unionOf([anchorPlace.at], TargetRoom)
    const pickedBoxes = picked.flatMap((target) => {
        const spaceId = pickedSpace(state, offer, target)
        const rings = spaceId && standingRings(state, offer, spaceId)
        const boxes = rings && [rings.get(`space:${spaceId}`), rings.get(target)]
        return boxes ? [unionOfBoxes(boxes.filter((box) => box !== undefined))] : []
    })
    const pickedPieces = picked.filter(isPiece).flatMap((target) => {
        const spaceId = pickedSpace(state, offer, target)
        return (spaceId && standingRings(state, offer, spaceId).get(target)) ?? []
    })
    const lit = litBoxes(state, offer)
    const boards = lit.filter(({ target }) => placeOf(state, target).area === 'guild')
    const mover = picked.some(isPiece)
    return {
        anchors: [
            ...(extra && extra.boxes.length > 0 ? [unionOfBoxes(extra.boxes)] : []),
            ...(anchorBox ? [anchorBox] : []),
            ...pickedBoxes
        ],
        picked: pickedPieces,
        lit: (boards.length > 0 ? boards : lit).map(({ target, box, drawn }) => ({
            box: marked ? unionOfBoxes([box, drawn]) : box,
            own: !(mover && isPiece(target))
        }))
    }
}
