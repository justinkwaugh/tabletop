import { assert } from '@tabletop/common'
import {
    isHalt,
    type RevenueCenter,
    type RouteBonus,
    type RouteResult,
    type RouteVisit,
    type RunTrains,
    type TrainRoute
} from '@tabletop/18xx'
import type { MapRoute } from '../maps/mapDrawing.js'
import type { TitlePresentation } from '../session/titlePresentation.js'

export const DefaultRouteColors: readonly string[] = [
    '#b24bce',
    '#ed9226',
    '#d34b38',
    '#325aba',
    '#e3489a',
    '#13a6c9',
    '#8fd11f',
    '#5b3fc4'
]
/** A train's route color, which the table sets from the player's picks. */
export function routeColor(index: number): string {
    const place = index % DefaultRouteColors.length
    return `var(--route-color-${place}, ${DefaultRouteColors[place]})`
}
/** The table's route color variables for a player's picks, by place. */
export function routeColorVariables(
    picks: Readonly<Record<string, string>>
): Readonly<Record<string, string>> {
    return Object.fromEntries(
        Object.entries(picks).map(([place, color]) => [`--route-color-${place}`, color])
    )
}

export function routeBonusArrows(
    bonuses: readonly RouteBonus[] = []
): Pick<MapRoute, 'bonusArrowIds'> {
    const bonusArrowIds = [...new Set(bonuses.flatMap((bonus) => bonus.arrowIds ?? []))]
    return bonusArrowIds.length ? { bonusArrowIds } : {}
}

// The run's metadata holds each route as evaluated, with the bonuses it earned.
export function recordedRunRoutes(run: RunTrains): readonly (TrainRoute | RouteResult)[] {
    return run.metadata?.routes ?? run.routes
}

/** What a run's payment to the treasury beside its revenue is called where a title names nothing. */
export const DefaultRunSubsidyName = 'subsidy to the treasury'
/** What a run earns beside its routes is called where a title names nothing. */
export const DefaultRunBonusName = 'run bonus'

/** What a title calls the parts of a run's income that no route earned. */
export interface RunNames {
    subsidy: string
    bonus: string
}

export function titleRunNames(
    presentation: Pick<TitlePresentation, 'runSubsidyName' | 'runBonusName'>
): RunNames {
    return {
        subsidy: presentation.runSubsidyName ?? DefaultRunSubsidyName,
        bonus: presentation.runBonusName ?? DefaultRunBonusName
    }
}

/** The hexes the trains' runs stand on: each start and its track, a run at one station having no track. */
export function runLocationIds(routes: readonly Pick<TrainRoute, 'start' | 'paths'>[]): string[] {
    return [
        ...new Set(
            routes.flatMap((route) => [
                route.start.locationId,
                ...route.paths.map((path) => path.locationId)
            ])
        )
    ]
}

/** Each train's track and any extension; colours follow ``trainIds``, as the train table's do. */
export function trainRouteOverlays(
    routes: readonly (Pick<TrainRoute, 'trainId' | 'paths' | 'extension'> &
        Partial<Pick<TrainRoute, 'start'>> &
        Pick<RouteResult, 'bonuses'>)[],
    trainIds?: readonly string[]
): MapRoute[] {
    return routes.map((route, index) => {
        const place = trainIds ? trainIds.indexOf(route.trainId) : index
        assert(place >= 0, `A route's train is one of the company's: ${route.trainId}`)
        return {
            id: route.trainId,
            color: routeColor(place),
            segments: route.paths,
            // A run at one station, on no track, is marked at the station (1822's L-trains).
            ...(route.paths.length || !route.start ? {} : { start: route.start }),
            ...(route.extension ? { extension: route.extension } : {}),
            ...routeBonusArrows(route.bonuses)
        }
    })
}

/** A stop the chosen train may run by, as its row in the run table offers the choice. */
export type PassableStop = {
    stop: RevenueCenter
    label: string
    passed: boolean
    /** Whether the train calls there; a stop it does not pass may still find no room. */
    called: boolean
}
export function passableStops(
    stops: readonly { visit: RouteVisit; passed: boolean; called: boolean }[],
    placeName: (locationId: string) => string,
    townWord: string
): PassableStop[] {
    return stops.map(({ visit, passed, called }) => ({
        stop: { locationId: visit.locationId, nodeId: visit.nodeId },
        label: `${placeName(visit.locationId)} ${isHalt(visit.node) ? 'halt' : townWord}`,
        passed,
        called
    }))
}
