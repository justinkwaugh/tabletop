import { Brand, Dimension, StationType } from '@tabletop/horseless-carriage'
import { blueprints, stations, tracks } from './files.js'

type Picture = keyof typeof stations

const DEALERS: Record<Brand, readonly [Picture, Picture, Picture]> = {
    [Brand.Ford]: ['fordDetroit', 'fordDearborn', 'fordKansasCity'],
    [Brand.Fiat]: ['fiatTorino', 'fiatGrugliasco', 'fiatPomigliano'],
    [Brand.Benz]: ['benzMannheim', 'benzLadenburg', 'benzStuttgart'],
    [Brand.Vauxhall]: ['vauxhallLuton', 'vauxhallDunstable', 'vauxhallEllesmerePort'],
    [Brand.Peugeot]: ['peugeotSochaux', 'peugeotFivesLille', 'peugeotAudincourt']
}

const MARKETING: Record<Brand, Picture> = {
    [Brand.Ford]: 'marketingFord',
    [Brand.Fiat]: 'marketingFiat',
    [Brand.Benz]: 'marketingBenz',
    [Brand.Vauxhall]: 'marketingVauxhall',
    [Brand.Peugeot]: 'marketingPeugeot'
}

const SHARED: Partial<Record<StationType, Picture>> = {
    [StationType.Chassis]: 'chassis',
    [StationType.Body]: 'body',
    [StationType.Radiator]: 'radiator',
    [StationType.Door]: 'door',
    [StationType.Bumper]: 'bumper',
    [StationType.Engine]: 'engine',
    [StationType.Gears]: 'gears',
    [StationType.FuelTank]: 'fuelTank',
    [StationType.SteeringWheel]: 'steeringWheel',
    [StationType.Brakes]: 'brakes',
    [StationType.Dashboard]: 'dashboard',
    [StationType.Paint]: 'paint',
    [StationType.Battery]: 'battery',
    [StationType.Tires]: 'tires',
    [StationType.Headlights]: 'headlights',
    [StationType.Windshield]: 'windshield',
    [StationType.Claxon]: 'claxon',
    [StationType.Research]: 'research',
    [StationType.Planning]: 'planning',
    [StationType.FamilyLine]: 'familyCarFront',
    [StationType.SportsLine]: 'sportsCarFront',
    [StationType.TruckLine]: 'truckFront'
}

const BACKS: Partial<Record<StationType, Picture>> = {
    [StationType.FamilyLine]: 'familyCarBack',
    [StationType.SportsLine]: 'sportsCarBack',
    [StationType.TruckLine]: 'truckBack'
}

/** The piece itself, and the drawing of it on a blueprint. */
export type StationArt = { href: string; blueprint: string; quarters: number }

function artOf(picture: Picture, quarters: number): StationArt {
    return { href: stations[picture], blueprint: blueprints[picture], quarters }
}

/** The picture of a station, and how many quarters it is turned beyond the station itself. */
export function stationArt(type: StationType, brand: Brand, mirrored = false): StationArt {
    // The back of a mainline is its front with top and bottom changed, half a turn from mirrored.
    const back = mirrored ? BACKS[type] : undefined
    if (back) return artOf(back, 2)
    const [small, medium, large] = DEALERS[brand]
    const own: Partial<Record<StationType, Picture>> = {
        [StationType.SmallDealer]: small,
        [StationType.MediumDealer]: medium,
        [StationType.LargeDealer]: large,
        [StationType.Marketing]: MARKETING[brand]
    }
    const picture = SHARED[type] ?? own[type]
    if (!picture) throw Error(`There is no picture of ${type}`)
    return artOf(picture, 0)
}

export const TRACK_ART: Record<Dimension, string> = {
    [Dimension.Reliability]: tracks.reliability,
    [Dimension.Speed]: tracks.speed,
    [Dimension.Design]: tracks.design,
    [Dimension.Range]: tracks.range,
    [Dimension.Safety]: tracks.safety
}
