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
    isFlee,
    isGiveUpBoats,
    isFly,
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
    type Goods,
    type PlaceId,
    type SchoolSite,
    type ShowReport,
    type Subject
} from '@tabletop/roads-and-boats'
import { lessGoods } from '$lib/model/worth.js'

export type Line = 'road' | 'bridge' | 'powerLine' | 'wall' | 'gap'
export type Way = 'way' | 'air' | 'rail' | 'refuge'

export type Trip = {
    readonly kind: 'trip'
    readonly transporterId: string
    readonly mover: TransporterKind
    readonly load: Goods
    readonly passenger?: TransporterKind
    readonly to: PlaceId
    readonly steps: number
    readonly by: Way
    readonly count: number
    readonly show?: ShowReport
}

export type Deed =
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
    | { readonly kind: 'cargo'; readonly loaded: Goods; readonly unloaded: Goods }
    | { readonly kind: 'handed'; readonly goods: Goods }
    | Trip
    | {
          readonly kind: 'aboard' | 'ashore'
          readonly rider: TransporterKind
          readonly carrier: TransporterKind
          readonly show?: ShowReport
      }
    | { readonly kind: 'home' }
    | { readonly kind: 'gaveUp'; readonly boats: readonly TransporterKind[] }
    | { readonly kind: 'built'; readonly building: BuildingType; readonly school?: SchoolSite }
    | { readonly kind: 'shaft' }
    | { readonly kind: 'line'; readonly line: Line; readonly count: number }
    | { readonly kind: 'strengthened'; readonly building: BuildingType }
    | { readonly kind: 'bombed'; readonly destroyed: readonly BuildingType[] }
    | { readonly kind: 'brick'; readonly goods: Goods }

export type DeedOf<Kind extends Deed['kind']> = Extract<Deed, { kind: Kind }>

export function deedOf(action: GameAction): Deed | undefined {
    return producing(action) ?? moving(action) ?? building(action)
}

function producing(action: GameAction): Deed | undefined {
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
    if (isBuyBrick(action)) return { kind: 'brick', goods: paidGoods(action.payment) }
    return undefined
}

function moving(action: GameAction): Deed | undefined {
    if (isMoveGoods(action)) {
        const { from, to, goods } = action
        if (isPlaceHolder(from)) return { kind: 'cargo', loaded: goods, unloaded: [] }
        if (isPlaceHolder(to)) return { kind: 'cargo', loaded: [], unloaded: goods }
        return { kind: 'handed', goods }
    }
    if (isMove(action)) {
        const end = action.path.at(-1)
        return end ? tripOf({ ...action, to: end.place }, 'way', action.path.length) : undefined
    }
    if (isFly(action)) return tripOf(action, 'air', 1)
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
            load: Goods
            passenger?: TransporterKind
            show?: ShowReport
        }
    },
    by: Way,
    steps: number
): Trip | undefined {
    if (!metadata) return undefined
    const { kind: mover, load, passenger, show } = metadata
    const flock = geese > 0 ? [{ good: Good.Goose, count: geese }] : []
    return {
        kind: 'trip',
        transporterId,
        mover,
        load: mergeGoods(load, flock),
        passenger,
        to,
        steps,
        by,
        count: 1,
        show
    }
}

function building(action: GameAction): Deed | undefined {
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
    const index = deeds.findIndex((deed) => joins(deed, next))
    if (index < 0) return [...deeds, next]
    return deeds.with(index, joinedDeed(deeds[index], next))
}

function joins(deed: Deed, next: Deed): boolean {
    if (isDeed(deed, 'trip')) {
        return isDeed(next, 'trip') && deed.transporterId === next.transporterId
    }
    if (isDeed(deed, 'line')) return isDeed(next, 'line') && deed.line === next.line
    return (
        ['made', 'unattended', 'wasted', 'cargo', 'handed', 'brick'].includes(deed.kind) &&
        deed.kind === next.kind
    )
}

function joinedDeed(deed: Deed, next: Deed): Deed {
    if (isDeed(deed, 'trip') && isDeed(next, 'trip')) {
        return { ...next, steps: deed.steps + next.steps }
    }
    if (isDeed(deed, 'line') && isDeed(next, 'line')) {
        return { ...deed, count: deed.count + next.count }
    }
    if (isDeed(deed, 'cargo') && isDeed(next, 'cargo')) {
        return settled(
            mergeGoods(deed.loaded, next.loaded),
            mergeGoods(deed.unloaded, next.unloaded)
        )
    }
    if ('goods' in deed && 'goods' in next) {
        return { ...deed, goods: mergeGoods(deed.goods, next.goods) }
    }
    return next
}

function settled(loaded: Goods, unloaded: Goods): Deed {
    return {
        kind: 'cargo',
        loaded: lessGoods(loaded, unloaded),
        unloaded: lessGoods(unloaded, loaded)
    }
}

// Transporters of a kind with the same load that went to the same ground are told together.
export function gatherTrips(deeds: readonly Deed[], groundOf: (to: PlaceId) => string): Deed[] {
    const gathered: Deed[] = []
    for (const deed of deeds) {
        const index = gathered.findIndex((other) => goTogether(other, deed, groundOf))
        const other = gathered[index]
        if (other && isDeed(other, 'trip') && isDeed(deed, 'trip')) {
            gathered[index] = {
                ...other,
                count: other.count + deed.count,
                steps: other.steps + deed.steps
            }
        } else gathered.push(deed)
    }
    return gathered
}

function goTogether(deed: Deed, next: Deed, groundOf: (to: PlaceId) => string): boolean {
    if (!isDeed(deed, 'trip') || !isDeed(next, 'trip')) return false
    const told = ({ mover, load, passenger, by, show, to }: Trip) =>
        JSON.stringify([mover, load, passenger, by, show, groundOf(to)])
    return told(deed) === told(next)
}

export function saysSomething(deed: Deed): boolean {
    if (isDeed(deed, 'cargo')) return deed.loaded.length + deed.unloaded.length > 0
    return !('goods' in deed) || deed.goods.length > 0
}
