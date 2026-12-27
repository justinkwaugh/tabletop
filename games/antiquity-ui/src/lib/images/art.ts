import { BuildingType, Good, Saint, type TileId } from '@tabletop/antiquity'
import alchemy from './buildings/alchemy.webp'
import biology from './buildings/biology.webp'
import brewery from './buildings/brewery.webp'
import cartShop from './buildings/cartShop.webp'
import cathedral from './buildings/cathedral.webp'
import dump from './buildings/dump.webp'
import explorer from './buildings/explorer.webp'
import forcedLabour from './buildings/forcedLabour.webp'
import fountain from './buildings/fountain.webp'
import granary from './buildings/granary.webp'
import graveArt from './buildings/grave.webp'
import harbour from './buildings/harbour.webp'
import hospital from './buildings/hospital.webp'
import houseA from './buildings/house-a.webp'
import houseB from './buildings/house-b.webp'
import houseC from './buildings/house-c.webp'
import market from './buildings/market.webp'
import philosophy from './buildings/philosophy.webp'
import stables from './buildings/stables.webp'
import storage from './buildings/storage.webp'
import theology from './buildings/theology.webp'
import university from './buildings/university.webp'
import dye from './goods/dye.webp'
import fish from './goods/fish.webp'
import gold from './goods/gold.webp'
import grain from './goods/grain.webp'
import olives from './goods/olives.webp'
import pearls from './goods/pearls.webp'
import sheep from './goods/sheep.webp'
import stone from './goods/stone.webp'
import wine from './goods/wine.webp'
import wood from './goods/wood.webp'
import barbara from './saints/barbara.webp'
import barbaraPrint from './saints/barbara-print.webp'
import christofori from './saints/christofori.webp'
import christoforiPrint from './saints/christofori-print.webp'
import giorgio from './saints/giorgio.webp'
import giorgioPrint from './saints/giorgio-print.webp'
import maria from './saints/maria.webp'
import mariaPrint from './saints/maria-print.webp'
import nicolo from './saints/nicolo.webp'
import nicoloPrint from './saints/nicolo-print.webp'
import tile1 from './tiles/tile-1.webp'
import tile2 from './tiles/tile-2.webp'
import tile3 from './tiles/tile-3.webp'
import tile4 from './tiles/tile-4.webp'
import tile5 from './tiles/tile-5.webp'
import tile6 from './tiles/tile-6.webp'
import tile7 from './tiles/tile-7.webp'
import tile8 from './tiles/tile-8.webp'
import cityBlack from './cities/black.webp'
import cityBlue from './cities/blue.webp'
import cityRed from './cities/red.webp'
import cityYellow from './cities/yellow.webp'
import { Color, assertExists } from '@tabletop/common'

export { default as fisheryArt } from './fishery.webp'
export { default as groundArt } from './ground.webp'
export { default as riderArt } from './rider.webp'
export { default as skullArt } from './skull.webp'
export { default as darkSkullArt } from './skull-dark.webp'
export { graveArt }

export const BUILDING_ART: Record<Exclude<BuildingType, BuildingType.House>, string> = {
    [BuildingType.CartShop]: cartShop,
    [BuildingType.Storage]: storage,
    [BuildingType.Market]: market,
    [BuildingType.Explorer]: explorer,
    [BuildingType.Harbour]: harbour,
    [BuildingType.Brewery]: brewery,
    [BuildingType.Granary]: granary,
    [BuildingType.University]: university,
    [BuildingType.Fountain]: fountain,
    [BuildingType.Hospital]: hospital,
    [BuildingType.Stables]: stables,
    [BuildingType.Cathedral]: cathedral,
    [BuildingType.Dump]: dump,
    [BuildingType.ForcedLabour]: forcedLabour,
    [BuildingType.Theology]: theology,
    [BuildingType.Philosophy]: philosophy,
    [BuildingType.Biology]: biology,
    [BuildingType.Alchemy]: alchemy
}

const HOUSES = [houseA, houseB, houseC]

export function houseArt(house = 1): string {
    return HOUSES[house % HOUSES.length]
}

// Drawn for this edition: the published game has only the saints' names.
export const SAINT_ART: Record<Saint, string> = {
    [Saint.Nicolo]: nicolo,
    [Saint.Barbara]: barbara,
    [Saint.Christofori]: christofori,
    [Saint.Giorgio]: giorgio,
    [Saint.Maria]: maria
}

export const SAINT_PRINTS: Record<Saint, string> = {
    [Saint.Nicolo]: nicoloPrint,
    [Saint.Barbara]: barbaraPrint,
    [Saint.Christofori]: christoforiPrint,
    [Saint.Giorgio]: giorgioPrint,
    [Saint.Maria]: mariaPrint
}

export const GOOD_ART: Record<Good, string> = {
    [Good.Wood]: wood,
    [Good.Stone]: stone,
    [Good.Grain]: grain,
    [Good.Olives]: olives,
    [Good.Sheep]: sheep,
    [Good.Fish]: fish,
    [Good.Wine]: wine,
    [Good.Pearls]: pearls,
    [Good.Dye]: dye,
    [Good.Gold]: gold
}

export const GOOD_COLORS: Record<Good, string> = {
    [Good.Wood]: '#b07f45',
    [Good.Stone]: '#b9afa0',
    [Good.Grain]: '#dfc56a',
    [Good.Olives]: '#93a34a',
    [Good.Sheep]: '#eee6d2',
    [Good.Fish]: '#a9cdd4',
    [Good.Wine]: '#8b3d52',
    [Good.Pearls]: '#c7bfd2',
    [Good.Dye]: '#3a6a9c',
    [Good.Gold]: '#f0ad1f'
}

export const TILE_ART: Record<TileId, string> = {
    '1': tile1,
    '2': tile2,
    '3': tile3,
    '4': tile4,
    '5': tile5,
    '6': tile6,
    '7': tile7,
    '8': tile8
}

const CITY_ART: Partial<Record<Color, string>> = {
    [Color.Red]: cityRed,
    [Color.Blue]: cityBlue,
    [Color.Yellow]: cityYellow,
    [Color.Black]: cityBlack
}

export function cityArt(color: Color): string {
    const art = CITY_ART[color]
    assertExists(art, `There is no city in ${color}`)
    return art
}
