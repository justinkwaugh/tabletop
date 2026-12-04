import { assertExists } from '@tabletop/common'
import type {
    CityDefinition,
    FreeFirstBuild,
    GrowthChartRow,
    LinkDefinition,
    MapDefinition,
    RailroadId,
    WesternBuildBoxDefinition
} from './types.js'

export class PrairieMap {
    private readonly citiesById: Map<string, CityDefinition>
    private readonly linksById: Map<string, LinkDefinition>
    private readonly boxesById: Map<string, WesternBuildBoxDefinition>
    private readonly rowsByRoll: Map<number, GrowthChartRow>

    constructor(readonly definition: MapDefinition) {
        this.citiesById = new Map(definition.cities.map((city) => [city.id, city]))
        this.linksById = new Map(definition.links.map((trackLink) => [trackLink.id, trackLink]))
        this.boxesById = new Map(definition.westernBuildBoxes.map((box) => [box.id, box]))
        this.rowsByRoll = new Map(definition.growthChart.map((row) => [row.roll, row]))
    }

    growthRow(roll: number): GrowthChartRow {
        const found = this.rowsByRoll.get(roll)
        assertExists(found, `No growth chart row for ${roll}`)
        return found
    }

    get cities(): readonly CityDefinition[] {
        return this.definition.cities
    }

    get links(): readonly LinkDefinition[] {
        return this.definition.links
    }

    get growthChart(): readonly GrowthChartRow[] {
        return this.definition.growthChart
    }

    get westernBuildBoxes(): readonly WesternBuildBoxDefinition[] {
        return this.definition.westernBuildBoxes
    }

    city(cityId: string): CityDefinition {
        const found = this.citiesById.get(cityId)
        assertExists(found, `Unknown city ${cityId}`)
        return found
    }

    link(linkId: string): LinkDefinition {
        const found = this.linksById.get(linkId)
        assertExists(found, `Unknown track link ${linkId}`)
        return found
    }

    westernBuildBox(boxId: string): WesternBuildBoxDefinition {
        const found = this.boxesById.get(boxId)
        assertExists(found, `Unknown Western Build box ${boxId}`)
        return found
    }

    freeFirstBuild(railroadId: RailroadId): FreeFirstBuild {
        return this.definition.freeFirstBuilds[railroadId]
    }

    otherEnd(trackLink: LinkDefinition, cityId: string): string {
        return trackLink.ends[0] === cityId ? trackLink.ends[1] : trackLink.ends[0]
    }

    isOneWayFrom(trackLink: LinkDefinition, cityId: string): boolean {
        return trackLink.oneWayFrom === undefined || trackLink.oneWayFrom === cityId
    }
}
