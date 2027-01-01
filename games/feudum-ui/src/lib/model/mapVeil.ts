import { EpicVoyageTrack, MilitaryServiceTrack, RegionIds } from '@tabletop/feudum'
import {
    ServiceSpaces,
    StackCentres,
    TableArea,
    VoyageSpaces,
    trackPlace
} from '$lib/utils/boardGeometry.js'
import { circleD, rectD } from '$lib/utils/veilShapes.js'
import { dimmed } from './boardChrome.js'
import {
    militaryTarget,
    roleOf,
    stackTarget,
    voyageTarget,
    type BoardOffer,
    type BoardTarget
} from './boardOffer.js'
import { ServiceRing, StackFrame, VoyageRing } from './ownChips.js'

const StackCorner = 14

const PrintedPlaces: readonly { readonly target: BoardTarget; readonly shape: string }[] = [
    ...EpicVoyageTrack.map(({ id, space }) => {
        const { x, y } = trackPlace(VoyageSpaces, id)
        return { target: voyageTarget(space), shape: circleD(x, y, VoyageRing / 2) }
    }),
    ...MilitaryServiceTrack.map(({ id, space }) => {
        const { x, y } = trackPlace(ServiceSpaces, id)
        const { width, height } = ServiceRing
        const box = { x: x - width / 2, y: y - height / 2, width, height }
        return { target: militaryTarget(space), shape: rectD(box, height / 2) }
    }),
    ...RegionIds.map((region) => {
        const { x, y } = StackCentres[region]
        const size = { width: StackFrame, height: StackFrame }
        return {
            target: stackTarget(region),
            shape: rectD({ x: x - StackFrame / 2, y: y - StackFrame / 2, ...size }, StackCorner)
        }
    })
]

/** Its shape is read by the even-odd rule, so each place that stays lit is a hole. */
export function mapVeil(offer: BoardOffer): string {
    const bright = PrintedPlaces.filter(({ target }) => !dimmed(roleOf(offer, target)))
    return [rectD(TableArea), ...bright.map(({ shape }) => shape)].join(' ')
}
