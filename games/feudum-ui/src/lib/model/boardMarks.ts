import type { BoundingBox, Point } from '@tabletop/common'
import {
    goodsTotal,
    GuildIds,
    GuildTrackSpaces,
    rosaryBeadSum,
    Spaces,
    VesselTypes,
    type GuildId,
    type HydratedFeudumGameState
} from '@tabletop/feudum'
import {
    BarnCountOffset,
    barnTokenAt,
    CountChipHeight,
    CountChipRim,
    countChipWidth,
    DiscFrame,
    fanOffset,
    GoodCountOffset,
    GoodCountRadius,
    guildPoint,
    guildPrinted,
    GuildScale,
    guildSlot,
    LandscapeCountOffset,
    LandscapeSize,
    DrawnBarnCount,
    PawnSize,
    plateBox,
    plateSlot,
    RosaryTotalAt,
    ServiceFanStep,
    ServiceSpaces,
    spaceGeometry,
    stackBox,
    StackCentres,
    TrackDiscSize,
    trackPlace,
    vesselForSale,
    vesselForSaleCountOffset,
    VesselCountOffset,
    VesselSize,
    VoyageFanStep,
    VoyageSpaces
} from '$lib/utils/boardGeometry.js'
import { tagLayout, TagPicture, type TagShape } from '$lib/utils/parchmentTag.js'
import { PrintedCounts } from '$lib/utils/printedGuilds.js'
import { rankMarkerBox, rankReeveBox } from '$lib/utils/rankMarkers.js'
import { waitingMarkerBox } from '$lib/utils/waitingMarkers.js'
import { serviceDiscs, voyageDiscs } from './boardView.js'
import { boxAround, squareAround } from './boxes.js'
import { placelessIn } from './guildStandings.js'
import { abandonedVessels, goodKinds, goodStacks, piecesOn, slottedPieces } from './mapView.js'
import { MarkerFrame } from './ownChips.js'

/** In board units. */
export interface BoardMarks {
    readonly kept: readonly BoundingBox[]
    readonly spared: readonly BoundingBox[]
}

function countAt({ x, y }: Point, count: number, past: Point = { x: 0, y: 0 }): BoundingBox {
    return boxAround(
        { x: x + past.x, y: y + past.y },
        { width: countChipWidth(count) + CountChipRim, height: CountChipHeight + CountChipRim }
    )
}

function onTheTable(guild: GuildId, { x, y, width, height }: BoundingBox): BoundingBox {
    return {
        ...guildPoint(guild, { x, y }),
        width: width * GuildScale,
        height: height * GuildScale
    }
}

function tagAt({ x, y }: Point, shape: TagShape): BoundingBox {
    const { box } = tagLayout(shape)
    return { ...box, x: x + box.x, y: y + box.y }
}

const numberOn = (shillings: number) => (shillings > 1 ? { count: shillings } : {})

/** R-1.3 Each in its own board's units. */
function guildNumbers(
    state: HydratedFeudumGameState
): readonly { readonly guild: GuildId; readonly box: BoundingBox }[] {
    const { farmer, monk, alchemist } = state.guilds
    const barn = guildPrinted('farmer') ? PrintedCounts.barn : DrawnBarnCount
    const rosary = guildPrinted('monk') ? PrintedCounts.rosary : RosaryTotalAt
    const on = (guild: GuildId, boxes: readonly BoundingBox[]) =>
        boxes.map((box) => ({ guild, box }))
    return [
        ...on('farmer', [
            tagAt(barn, { count: goodsTotal(farmer.barn) }),
            tagAt(guildSlot('guild.farmer.purse'), {
                ...numberOn(farmer.purse),
                picture: TagPicture.coin,
                from: guildPrinted('farmer') ? 'right' : 'left'
            }),
            ...goodStacks(farmer.barn).flatMap(({ good, count }) => {
                return count ? [countAt(barnTokenAt(good, 0), count, BarnCountOffset)] : []
            })
        ]),
        ...on('monk', [
            tagAt(rosary, { count: rosaryBeadSum(state), picture: TagPicture.bead }),
            tagAt(guildSlot('guild.monk.coffer'), {
                ...numberOn(monk.coffer),
                picture: TagPicture.coin,
                from: 'left'
            })
        ]),
        ...on(
            'alchemist',
            VesselTypes.flatMap((vessel) => {
                const held = alchemist.vesselsForSale.filter((sale) => sale === vessel).length
                return held > 1
                    ? [countAt(vesselForSale(vessel), held, vesselForSaleCountOffset())]
                    : []
            })
        )
    ]
}

function rankMarks(state: HydratedFeudumGameState): readonly BoundingBox[] {
    return GuildTrackSpaces.flatMap(({ id, guild, rank }) => {
        const holder = state.guilds.tracks[guild][rank]
        if (!holder) {
            return []
        }
        const boxes = [rankMarkerBox(id), ...(holder.reeve ? [rankReeveBox(id)] : [])]
        return boxes.map((box) => onTheTable(guild, box))
    })
}

/** R-4.5.3 A seat with stars and no place scores nothing, so a tab stands clear of its marker too. */
function waitingMarks(state: HydratedFeudumGameState): readonly BoundingBox[] {
    return GuildIds.flatMap((guild) =>
        placelessIn(state, guild, (playerId) => playerId).map((_, index) =>
            onTheTable(guild, waitingMarkerBox(guild, index))
        )
    )
}

function trackMarks(state: HydratedFeudumGameState): readonly BoundingBox[] {
    return [
        { discs: voyageDiscs(state), table: VoyageSpaces, step: VoyageFanStep },
        { discs: serviceDiscs(state), table: ServiceSpaces, step: ServiceFanStep }
    ].flatMap(({ discs, table, step }) =>
        discs.map(({ spaceId, index, count }) => {
            const { x, y } = trackPlace(table, spaceId)
            return squareAround({ x: x + fanOffset(index, count, step), y }, TrackDiscSize)
        })
    )
}

function mapMarks(state: HydratedFeudumGameState): BoardMarks {
    const kept: BoundingBox[] = []
    const spared: BoundingBox[] = []
    for (const { id } of Spaces) {
        const space = state.spaces[id]
        const geometry = spaceGeometry(id)
        spared.push(squareAround(geometry.centre, DiscFrame))
        const { ruler, serf } = space
        const held = [
            ...(ruler ? [geometry.ruler] : []),
            ...(ruler?.subject ? [geometry.subject] : []),
            ...(serf ? [geometry.serf] : [])
        ]
        kept.push(...held.map((at) => squareAround(at, MarkerFrame)))
        const { shown, more } = slottedPieces(piecesOn(state, id))
        spared.push(...shown.map((_, slot) => squareAround(geometry.pieceSlots[slot], PawnSize)))
        if (more > 0) {
            kept.push(countAt(geometry.countChip, more))
        }
        if (space.landscape) {
            spared.push(squareAround(geometry.landscape, LandscapeSize))
            if (space.landscape.amount > 0) {
                kept.push(countAt(geometry.landscape, space.landscape.amount, LandscapeCountOffset))
            }
        }
        const kinds = goodKinds(space.goods)
        if (kinds.length > 0) {
            spared.push(plateBox(geometry.plate, kinds.length))
        }
        for (const [slot, { count }] of kinds.entries()) {
            const { x, y } = plateSlot(geometry.plate, slot)
            if (count > 1) {
                const at = { x: x + GoodCountOffset.x, y: y + GoodCountOffset.y }
                kept.push(squareAround(at, 2 * GoodCountRadius + CountChipRim))
            }
        }
        for (const { vessel, count } of abandonedVessels(space.vessels)) {
            const at = geometry.vessels[vessel]
            spared.push(squareAround(at, VesselSize))
            if (count > 1) {
                kept.push(countAt(at, count, VesselCountOffset))
            }
        }
    }
    return { kept, spared }
}

export function boardMarks(state: HydratedFeudumGameState): BoardMarks {
    const map = mapMarks(state)
    return {
        kept: [
            ...rankMarks(state),
            ...waitingMarks(state),
            ...guildNumbers(state).map(({ guild, box }) => onTheTable(guild, box)),
            ...trackMarks(state),
            ...Object.values(StackCentres).map(stackBox),
            ...map.kept
        ],
        spared: map.spared
    }
}
