import type { BoundingBox } from '@tabletop/common'
import type { Good, MonsterId, VesselType } from '@tabletop/feudum'

/** Each shape is drawn in its piece's own view box. */

export function circleD(x: number, y: number, radius: number): string {
    return `M${x - radius} ${y} a${radius} ${radius} 0 1 1 ${2 * radius} 0 a${radius} ${radius} 0 1 1 ${-2 * radius} 0 Z`
}

export function rectD({ x, y, width, height }: BoundingBox, corner = 0): string {
    const [across, down] = [width - 2 * corner, height - 2 * corner]
    const turn = (dx: number, dy: number) =>
        corner > 0 ? `a${corner} ${corner} 0 0 1 ${dx} ${dy}` : ''
    return [
        `M${x + corner} ${y} h${across}`,
        `${turn(corner, corner)} v${down}`,
        `${turn(-corner, corner)} h${-across}`,
        `${turn(-corner, -corner)} v${-down}`,
        `${turn(corner, -corner)} Z`
    ].join(' ')
}

/** R-1.4 On a 24 unit square. */
export const MarkerPoints = '12,1 21.6,6.5 21.6,17.5 12,23 2.4,17.5 2.4,6.5'
export const MarkerShape = `M${MarkerPoints.replaceAll(' ', ' L')} Z`
export const SeatDiscRadius = 10.5
export const SeatPieceLine = 4

/** R-1.1 A cube seen from a corner: its outline, traced from the picture. */
export const PrintedGoods: Readonly<Record<Good, string>> = {
    saltpeter: 'M4.6 0.1 L23.3 0.1 L23.3 19.5 L19.4 23.6 L0.4 23.6 L0.4 4.7 Z',
    sulfur: 'M4 0.8 L23.4 0.8 L23.4 20.2 L19.6 23.7 L0.3 23.7 L0.3 4.5 Z',
    iron: 'M4.3 0.8 L23.4 0.8 L23.4 20.2 L19.5 22.8 L0.1 22.8 L0.1 4 Z',
    wood: 'M3.8 1.4 L23.7 1.4 L23.7 20.5 L19.9 22.5 L0.1 22.5 L0.1 3.2 Z',
    food: 'M4.3 1.9 L23.4 1.9 L23.4 21.3 L19.5 22.1 L0.3 22.1 L0.3 3.2 Z'
}

/** R-4.2.2 A printed vessel fills its card. */
const PrintedVessel = rectD({ x: 0.9, y: 0, width: 46.2, height: 32 }, 2.5)
export const PrintedVessels: Readonly<Record<VesselType, string>> = {
    ship: PrintedVessel,
    submersible: PrintedVessel,
    'flying-machine': PrintedVessel
}

/** R-4.2.4 Traced from its picture. */
export const PrintedMonsters: Readonly<Record<MonsterId, string>> = {
    behemoth:
        'M25.8 0 L26.1 3.3 L30 6.1 L34.3 13.2 L35.8 19.3 L35.8 27.8 L34.8 33 L32.6 36.1 L31.9 40.5 L31.9 44.5 L33.6 47.8 L26 47.2 L26 39.9 L24.5 35.9 L22.7 38.3 L22 47.4 L20.3 48 L16.3 47.4 L16.7 40.5 L15.4 34.8 L13.7 33.9 L12.8 31.5 L11.8 22.2 L14.5 12.2 L20.9 4.1 L24.7 2.9 Z',
    'sea-serpent':
        'M7.5 14.9 L9.1 18.8 L13.7 21 L15.1 22.4 L13.9 23.5 L16.5 25.8 L22.8 22.9 L23 19.2 L26 21.8 L28.6 17 L31.6 22.1 L34.9 19.4 L34.6 23.3 L40.2 26.8 L42.3 26.8 L44.1 25.5 L46.2 20.4 L47.7 23.3 L47.7 26.3 L46.4 30.2 L42.1 32.8 L37.5 32.5 L30.6 28.7 L21 32.8 L16.1 32.8 L12.5 31.2 L8.7 26 L2.3 26.8 L0.6 25.7 L0.2 21.9 L3 21.9 L6.8 19.1 Z'
}
