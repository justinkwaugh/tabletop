import type { GameAction } from '@tabletop/common'
import {
    Good,
    isBoard,
    isBombBuilding,
    isBreakWall,
    isBreedDonkeys,
    isBuild,
    isBuildBridge,
    isBuildPowerLine,
    isBuildRoad,
    isBuildWall,
    isBuyBrick,
    isDigShaft,
    isDropGoods,
    isFlee,
    isGiveUpBoats,
    isFly,
    isLandPlane,
    isLeaveManager,
    isMakeTransporter,
    isMove,
    isMoveGoods,
    isMoveHome,
    isPlaceHolder,
    isProduce,
    isResearch,
    isStrengthen,
    isTakeTrain,
    isUnload,
    isUpgradeFactory,
    isUseManager,
    mergeGoods,
    paidGoods,
    TransporterKind,
    type BuildingType,
    type Terrain,
    type Goods,
    type PlaceId,
    type SchoolSite,
    type ShowReport,
    type Subject
} from '@tabletop/roads-and-boats'
import { lessGoods } from '$lib/model/worth.js'

export type Line = 'road' | 'bridge' | 'powerLine' | 'wall' | 'gap'
export type Way = 'way' | 'above' | 'air' | 'rail' | 'refuge'

type Journey = {
    readonly kind: 'trip'
    readonly transporterId: string
    readonly mover: TransporterKind
    readonly load: Goods
    readonly passenger?: TransporterKind
    readonly to: PlaceId
    readonly ground: Terrain
    readonly dropped: Goods
    readonly steps: number
    readonly by: Way
    readonly count: number
    readonly show?: ShowReport
}

export type Told =
    | { readonly kind: 'made'; readonly goods: Goods }
    | { readonly kind: 'unattended'; readonly goods: Goods }
    | { readonly kind: 'wasted'; readonly goods: Goods }
    | {
          readonly kind: 'transporter'
          readonly made: TransporterKind
          readonly retired?: TransporterKind
      }
    | { readonly kind: 'research'; readonly subject: Subject }
    | { readonly kind: 'upgrade'; readonly from?: BuildingType; readonly to: BuildingType }
    | { readonly kind: 'manager'; readonly works: boolean }
    | {
          readonly kind: 'cargo'
          readonly transporterId: string
          readonly place?: PlaceId
          readonly loaded: Goods
          readonly unloaded: Goods
      }
    | { readonly kind: 'handed'; readonly goods: Goods }
    | { readonly kind: 'dropped'; readonly transporterId: string; readonly goods: Goods }
    | Journey
    | {
          readonly kind: 'aboard' | 'ashore'
          readonly rider: TransporterKind
          readonly carrier: TransporterKind
          readonly show?: ShowReport
      }
    | { readonly kind: 'home' }
    | { readonly kind: 'crashed' }
    | { readonly kind: 'gaveUp'; readonly boats: readonly TransporterKind[] }
    | { readonly kind: 'built'; readonly building: BuildingType; readonly school?: SchoolSite }
    | { readonly kind: 'shaft' }
    | { readonly kind: 'line'; readonly line: Line; readonly count: number }
    | { readonly kind: 'strengthened'; readonly building: BuildingType }
    | { readonly kind: 'bombed'; readonly destroyed: readonly BuildingType[] }
    | { readonly kind: 'brick'; readonly goods: Goods; readonly count: number }

// What is told, and the actions that did it.
export type Deed = Told & { readonly actionIds: readonly string[] }

export type DeedOf<Kind extends Deed['kind']> = Extract<Deed, { kind: Kind }>
export type Trip = DeedOf<'trip'>

export function deedOf(action: GameAction): Deed | undefined {
    const told = producing(action) ?? moving(action) ?? building(action)
    return told && { ...told, actionIds: [action.id] }
}

function producing(action: GameAction): Told | undefined {
    if (isProduce(action)) return { kind: 'made', goods: action.metadata?.made ?? [] }
    if (isMakeTransporter(action) && action.metadata) {
        const { kind: made, retired } = action.metadata
        return { kind: 'transporter', made, retired }
    }
    if (isBreedDonkeys(action)) {
        const retired = action.metadata?.retired
        return { kind: 'transporter', made: TransporterKind.Donkey, retired }
    }
    if (isResearch(action)) return { kind: 'research', subject: action.subject }
    if (isUpgradeFactory(action)) {
        return { kind: 'upgrade', from: action.metadata?.from, to: action.to }
    }
    if (isUseManager(action)) return { kind: 'manager', works: true }
    if (isLeaveManager(action)) return { kind: 'manager', works: false }
    if (isBuyBrick(action)) return { kind: 'brick', goods: paidGoods(action.payment), count: 1 }
    return undefined
}

function moving(action: GameAction): Told | undefined {
    if (isMoveGoods(action)) {
        const { from, to, goods, transporterId, metadata } = action
        const cargo = { kind: 'cargo', transporterId, place: metadata?.place } as const
        if (isPlaceHolder(from)) return { ...cargo, loaded: goods, unloaded: [] }
        if (isPlaceHolder(to)) return { ...cargo, loaded: [], unloaded: goods }
        return { kind: 'handed', goods }
    }
    if (isMove(action)) {
        const end = action.path.at(-1)
        return end ? tripOf({ ...action, to: end.place }, 'way', action.path.length) : undefined
    }
    if (isFly(action)) {
        return tripOf(action, 'above', 1)
    }
    if (isLandPlane(action)) return tripOf({ ...action, geese: 0 }, 'air', 1)
    if (isDropGoods(action)) {
        const { transporterId, goods, geese } = action
        return { kind: 'dropped', transporterId, goods: mergeGoods(goods, flockOf(geese)) }
    }
    if (isTakeTrain(action)) return tripOf({ ...action, to: action.to.place }, 'rail', 1)
    if (isFlee(action)) return tripOf({ ...action, to: action.to.place, geese: 0 }, 'refuge', 1)
    if (isMoveHome(action)) return { kind: 'home' }
    if (isGiveUpBoats(action)) {
        const boats = action.metadata?.boats.map(({ kind }) => kind) ?? []
        return boats.length > 0 ? { kind: 'gaveUp', boats } : undefined
    }
    if (isBoard(action) && action.metadata) {
        const { kind: rider, carrier } = action.metadata
        return { kind: 'aboard', rider, carrier }
    }
    if (isUnload(action) && action.metadata) {
        const { kind: rider, carrier, show } = action.metadata
        return { kind: 'ashore', rider, carrier, show }
    }
    return undefined
}

function flockOf(geese: number): Goods {
    return geese > 0 ? [{ good: Good.Goose, count: geese }] : []
}

function tripOf(
    {
        transporterId,
        to,
        geese,
        metadata
    }: {
        transporterId: string
        to: PlaceId
        geese: number
        metadata?: {
            kind: TransporterKind
            ground: Terrain
            load: Goods
            passenger?: TransporterKind
            show?: ShowReport
        }
    },
    by: Way,
    steps: number
): Journey | undefined {
    if (!metadata) return undefined
    const { kind: mover, ground, load, passenger, show } = metadata
    return {
        kind: 'trip',
        transporterId,
        mover,
        load: mergeGoods(load, flockOf(geese)),
        passenger,
        to,
        ground,
        dropped: [],
        steps,
        by,
        count: 1,
        show
    }
}

function building(action: GameAction): Told | undefined {
    if (isBuild(action)) {
        return { kind: 'built', building: action.building, school: action.metadata?.school }
    }
    if (isDigShaft(action)) return { kind: 'shaft' }
    if (isBuildRoad(action)) return { kind: 'line', line: 'road', count: 1 }
    if (isBuildBridge(action)) return { kind: 'line', line: 'bridge', count: 1 }
    if (isBuildPowerLine(action)) return { kind: 'line', line: 'powerLine', count: 1 }
    if (isBuildWall(action)) return { kind: 'line', line: 'wall', count: 1 }
    if (isBreakWall(action)) return { kind: 'line', line: 'gap', count: 1 }
    if (isStrengthen(action) && action.metadata) {
        return { kind: 'strengthened', building: action.metadata.building }
    }
    if (isBombBuilding(action)) {
        return { kind: 'bombed', destroyed: action.metadata?.destroyed ?? [] }
    }
    return undefined
}

function isDeed<Kind extends Deed['kind']>(deed: Deed, kind: Kind): deed is DeedOf<Kind> {
    return deed.kind === kind
}

export function withDeed(deeds: readonly Deed[], next: Deed): Deed[] {
    if (isDeed(next, 'trip')) return withTrip(deeds, next)
    if (isDeed(next, 'dropped')) return withDrop(deeds, next)
    const index = deeds.findLastIndex((deed) => joins(deed, next))
    const isOpen = !isDeed(next, 'cargo') || index === lastBy(deeds, next.transporterId)
    if (index < 0 || !isOpen) return [...deeds, next]
    const { actionIds } = together(deeds[index], next)
    return deeds.with(index, { ...joinedDeed(deeds[index], next), actionIds })
}

function together(deed: Deed, next: Deed): Pick<Deed, 'actionIds'> {
    return { actionIds: [...new Set([...deed.actionIds, ...next.actionIds])] }
}

function lastBy(deeds: readonly Deed[], transporterId: string): number {
    return deeds.findLastIndex(
        (deed) => 'transporterId' in deed && deed.transporterId === transporterId
    )
}

// One trip goes on until something is delivered on the way, for that is told where it happened.
function withTrip(deeds: readonly Deed[], next: Trip): Deed[] {
    const isOwn = (deed: Deed) =>
        'transporterId' in deed && deed.transporterId === next.transporterId
    const index = deeds.findLastIndex((deed) => isDeed(deed, 'trip') && isOwn(deed))
    const before = deeds[index]
    if (!before || !isDeed(before, 'trip')) return [...deeds, next]
    const between = deeds.slice(index + 1).filter(isOwn)
    if (between.some((deed) => isDeed(deed, 'cargo') && deed.unloaded.length > 0)) {
        return [...deeds, next]
    }
    const joined = {
        ...next,
        ...together(before, next),
        steps: before.steps + next.steps,
        dropped: mergeGoods(before.dropped, next.dropped)
    }
    return between.length === 0
        ? deeds.with(index, joined)
        : [...deeds.filter((deed) => deed !== before), joined]
}

function withDrop(deeds: readonly Deed[], next: DeedOf<'dropped'>): Deed[] {
    const index = lastBy(deeds, next.transporterId)
    const flight = deeds[index]
    if (!flight || !isDeed(flight, 'trip')) return [...deeds, next]
    return deeds.with(index, {
        ...flight,
        ...together(flight, next),
        dropped: mergeGoods(flight.dropped, next.goods),
        load: lessGoods(flight.load, next.goods)
    })
}

function joins(deed: Deed, next: Deed): boolean {
    if (isDeed(deed, 'line')) return isDeed(next, 'line') && deed.line === next.line
    if (isDeed(deed, 'cargo')) {
        return (
            isDeed(next, 'cargo') &&
            deed.transporterId === next.transporterId &&
            deed.place === next.place
        )
    }
    return (
        ['made', 'unattended', 'wasted', 'handed', 'brick'].includes(deed.kind) &&
        deed.kind === next.kind
    )
}

function joinedDeed(deed: Deed, next: Deed): Deed {
    if (isDeed(deed, 'line') && isDeed(next, 'line')) {
        return { ...deed, count: deed.count + next.count }
    }
    if (isDeed(deed, 'brick') && isDeed(next, 'brick')) {
        const goods = mergeGoods(deed.goods, next.goods)
        return { ...deed, goods, count: deed.count + next.count }
    }
    if (isDeed(deed, 'cargo') && isDeed(next, 'cargo')) {
        const loaded = mergeGoods(deed.loaded, next.loaded)
        const unloaded = mergeGoods(deed.unloaded, next.unloaded)
        return {
            ...deed,
            loaded: lessGoods(loaded, unloaded),
            unloaded: lessGoods(unloaded, loaded)
        }
    }
    if ('goods' in deed && 'goods' in next) {
        return { ...deed, goods: mergeGoods(deed.goods, next.goods) }
    }
    return next
}

// What reads as one: transporters of a kind that went to the same ground with the same load, and
// what several loaded or unloaded one after the other.
export function gathered(deeds: readonly Deed[]): Deed[] {
    const told: Deed[] = []
    for (const deed of deeds) {
        const last = told.at(-1)
        const index = told.findIndex((other) => goTogether(other, deed))
        const other = told[index]
        if (other && isDeed(other, 'trip') && isDeed(deed, 'trip')) {
            told[index] = {
                ...other,
                ...together(other, deed),
                count: other.count + deed.count,
                steps: other.steps + deed.steps
            }
        } else if (last && isDeed(last, 'cargo') && isDeed(deed, 'cargo')) {
            told[told.length - 1] = {
                ...last,
                ...together(last, deed),
                loaded: mergeGoods(last.loaded, deed.loaded),
                unloaded: mergeGoods(last.unloaded, deed.unloaded)
            }
        } else told.push(deed)
    }
    return told
}

function goTogether(deed: Deed, next: Deed): boolean {
    if (!isDeed(deed, 'trip') || !isDeed(next, 'trip')) return false
    const told = ({ mover, load, dropped, passenger, by, show, ground }: Trip) =>
        JSON.stringify([mover, load, dropped, passenger, by, show, ground])
    return told(deed) === told(next)
}

export function saysSomething(deed: Told): boolean {
    if (deed.kind === 'cargo') return deed.loaded.length + deed.unloaded.length > 0
    return !('goods' in deed) || deed.goods.length > 0
}
