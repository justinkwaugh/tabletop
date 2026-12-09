import { CityKind, type CityDefinition } from '@tabletop/prairie-railroads'

// How a place is drawn, in the style of Preussische Ostbahn. A town is a paper disc with an ink
// ring; a city adds a grey rim. Once grown, either fills wheat, with a heavier ink ring and a thin
// outer ring. A hub is a blue-grey hexagon and a start city an ink square; neither grows.
export type PlaceLook =
    | {
          shape: 'circle'
          radius: number
          fill: string
          strokeWidth: number
          // A city's grey rim round a paper centre.
          rim: boolean
          // A grown place's thin outer ring.
          outerRing: boolean
          incomeSize: number
      }
    | { shape: 'hexagon'; radius: number; incomeSize: number }
    | { shape: 'square' }

// The radius a city's grey rim leaves for its paper centre.
export const CITY_CENTRE_RADIUS = 9.2
// How far a grown place's outer ring stands outside it.
export const OUTER_RING_GAP = 3.2

export function placeLook(city: CityDefinition, grown: boolean): PlaceLook {
    switch (city.kind) {
        case CityKind.Start:
            return { shape: 'square' }
        case CityKind.Hub:
            return { shape: 'hexagon', radius: 18, incomeSize: 15 }
        case CityKind.City:
            return grown
                ? {
                      shape: 'circle',
                      radius: 14,
                      fill: 'var(--pr-grown)',
                      strokeWidth: 2.4,
                      rim: false,
                      outerRing: true,
                      incomeSize: 14
                  }
                : {
                      shape: 'circle',
                      radius: 13,
                      fill: 'var(--pr-spot)',
                      strokeWidth: 1.4,
                      rim: true,
                      outerRing: false,
                      incomeSize: 12.5
                  }
        default:
            return grown
                ? {
                      shape: 'circle',
                      radius: 12,
                      fill: 'var(--pr-grown)',
                      strokeWidth: 1.8,
                      rim: false,
                      outerRing: true,
                      incomeSize: 13
                  }
                : {
                      shape: 'circle',
                      radius: 10.5,
                      fill: 'var(--pr-spot)',
                      strokeWidth: 1.5,
                      rim: false,
                      outerRing: false,
                      incomeSize: 12
                  }
    }
}
