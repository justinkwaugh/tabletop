import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions,
    type GameConfigurator,
    type ListConfigOption
} from '@tabletop/common'
import { Terrain } from '../components/terrain.js'
import { MODULES, MODULE_NAMES, Module } from '../components/modules.js'
import { SCENARIOS, findScenario } from '../maps/catalog.js'
import { MAP_FEATURES, MapFeature } from '../maps/features.js'
import { MapSize, type MapPlan } from '../maps/generate.js'
import { tilesOf, type Scenario } from '../maps/scenario.js'

const MAP = 'map'
const LIST = new Intl.ListFormat('en')

export const RANDOM_MAPS: Readonly<Record<string, MapSize>> = {
    'random-small': MapSize.Small,
    'random-medium': MapSize.Medium,
    'random-large': MapSize.Large
}
const DEFAULT_MAP = 'random-medium'

const RANDOM_NAMES: Record<MapSize, string> = {
    [MapSize.Small]: 'Random, small',
    [MapSize.Medium]: 'Random, medium',
    [MapSize.Large]: 'Random, large'
}
const RANDOM_DESCRIPTIONS: Record<MapSize, string> = {
    [MapSize.Small]: 'A new map with about 8 land tiles for each player.',
    [MapSize.Medium]: 'A new map with about 11 land tiles for each player.',
    [MapSize.Large]: 'A new map with about 15 land tiles for each player.'
}

function seats(players: number): string {
    return players === 1 ? '1 player' : `${players} players`
}

const WHEN_IRRIGATED = 'when the wonder irrigates the deserts'

function describeScenario({ rows, rails, players, irrigation, modules }: Scenario): string {
    const terrains = new Set(tilesOf({ rows }).map(({ terrain }) => terrain))
    const features = [
        terrains.has(Terrain.Polder) ? 'polders' : [],
        terrains.has(Terrain.City) ? 'river cities' : [],
        rails ? 'a railway' : [],
        irrigation?.into[Terrain.Sea] ? `a sea that dries up ${WHEN_IRRIGATED}` : [],
        irrigation?.into[Terrain.Pasture] ? `pastures that sink ${WHEN_IRRIGATED}` : []
    ].flat()
    const maker = `By Splotter Spellen, for ${seats(players)}.`
    const suggested = (modules ?? []).map((module) => MODULE_NAMES[module].toLowerCase())
    return [
        maker,
        features.length > 0 ? `With ${LIST.format(features)}.` : [],
        suggested.length > 0 ? `Suggested modules: ${LIST.format(suggested)}.` : []
    ]
        .flat()
        .join(' ')
}

const mapOption: ListConfigOption = {
    id: MAP,
    type: ConfigOptionType.List,
    name: 'Map',
    description: 'A new map, or one of the designers’ own. Each says for how many players it is.',
    default: DEFAULT_MAP,
    options: [
        ...Object.entries(RANDOM_MAPS).map(([value, size]) => ({
            value,
            name: RANDOM_NAMES[size],
            description: RANDOM_DESCRIPTIONS[size]
        })),
        ...SCENARIOS.map((scenario) => ({
            value: scenario.id,
            name: `${seats(scenario.players)}: ${scenario.name}`,
            description: describeScenario(scenario)
        }))
    ]
}

const MODULE_DESCRIPTIONS: Record<Module, string> = {
    [Module.Electricity]:
        'Power plants burn wood and double every primary producer their power lines reach.',
    [Module.Management]:
        'Business schools turn gold into managers, who double the factories on their tile.',
    [Module.Art]: 'Make works of art and show them at the other players’ homes.',
    [Module.Trade]: 'Trade goods that lie at your homes before the wonder is built.',
    [Module.FundamentalResearch]: 'One more subject, which makes later research cheaper.',
    [Module.Planes]: 'Airports build planes, which fly goods anywhere.',
    [Module.Bombs]: 'Bombs destroy buildings that were not strengthened.',
    [Module.Jumpstart]:
        'With three or more players: first fill lots with goods and bid points for them.'
}

const moduleOptions: BooleanConfigOption[] = MODULES.map((module) => ({
    id: module,
    type: ConfigOptionType.Boolean,
    name: MODULE_NAMES[module],
    description: MODULE_DESCRIPTIONS[module],
    default: false
}))

const FEATURE_NAMES: Record<MapFeature, string> = {
    [MapFeature.Polders]: 'Polders',
    [MapFeature.Cities]: 'River cities',
    [MapFeature.Trains]: 'Trains'
}

const FEATURE_DESCRIPTIONS: Record<MapFeature, string> = {
    [MapFeature.Polders]:
        'On a random map: tiles that are land and sea by turns as the wonder grows.',
    [MapFeature.Cities]: 'On a random map: tiles for two buildings, with a moat around them.',
    [MapFeature.Trains]: 'On a random map: a railway that carries transporters any distance.'
}

const featureOptions: BooleanConfigOption[] = MAP_FEATURES.map((feature) => ({
    id: feature,
    type: ConfigOptionType.Boolean,
    name: FEATURE_NAMES[feature],
    description: FEATURE_DESCRIPTIONS[feature],
    default: false
}))

export type RoadsAndBoatsGameConfig = Type.Static<typeof RoadsAndBoatsGameConfig>
export const RoadsAndBoatsGameConfig = Type.Object({
    [MAP]: Type.Optional(Type.String()),
    [MapFeature.Polders]: Type.Optional(Type.Boolean()),
    [MapFeature.Cities]: Type.Optional(Type.Boolean()),
    [MapFeature.Trains]: Type.Optional(Type.Boolean()),
    [Module.Electricity]: Type.Optional(Type.Boolean()),
    [Module.Management]: Type.Optional(Type.Boolean()),
    [Module.Art]: Type.Optional(Type.Boolean()),
    [Module.Trade]: Type.Optional(Type.Boolean()),
    [Module.FundamentalResearch]: Type.Optional(Type.Boolean()),
    [Module.Planes]: Type.Optional(Type.Boolean()),
    [Module.Bombs]: Type.Optional(Type.Boolean()),
    [Module.Jumpstart]: Type.Optional(Type.Boolean())
})

export class RoadsAndBoatsConfigurator
    extends BaseConfigurator<RoadsAndBoatsGameConfig>
    implements GameConfigurator<RoadsAndBoatsGameConfig>
{
    schema = RoadsAndBoatsGameConfig
    options: GameConfigOptions = [mapOption, ...featureOptions, ...moduleOptions]

    override validateConfig(config: GameConfig) {
        super.validateConfig(config)
        mapChoiceOf(config)
    }
}

export function modulesOf(config: GameConfig): Module[] {
    return MODULES.filter((module) => config[module] === true)
}

export type MapChoice = { readonly id: string } & (MapPlan | { readonly scenario: Scenario })

export function mapChoiceOf(config: GameConfig): MapChoice {
    const id = typeof config[MAP] === 'string' ? config[MAP] : DEFAULT_MAP
    const scenario = findScenario(id)
    if (scenario) return { id, scenario }
    const size = RANDOM_MAPS[id]
    if (size === undefined) throw Error(`There is no map ${id}`)
    return { id, size, features: MAP_FEATURES.filter((feature) => config[feature] === true) }
}
