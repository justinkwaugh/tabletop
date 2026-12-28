// Written by scripts/list-art.mjs. Every picture is imported one by one because the UI bundle
// does not resolve import.meta.glob.
import hexesCity from './hexes/city.webp'
import hexesDesert01 from './hexes/desert-01.webp'
import hexesDesert02 from './hexes/desert-02.webp'
import hexesDesert03 from './hexes/desert-03.webp'
import hexesDesert04 from './hexes/desert-04.webp'
import hexesDesert05 from './hexes/desert-05.webp'
import hexesDesertRiver01 from './hexes/desert-river-01.webp'
import hexesDesertRiver02 from './hexes/desert-river-02.webp'
import hexesMountain01 from './hexes/mountain-01.webp'
import hexesMountain02 from './hexes/mountain-02.webp'
import hexesMountain03 from './hexes/mountain-03.webp'
import hexesMountain04 from './hexes/mountain-04.webp'
import hexesMountain05 from './hexes/mountain-05.webp'
import hexesMountainRiver01 from './hexes/mountain-river-01.webp'
import hexesMountainRiver02 from './hexes/mountain-river-02.webp'
import hexesPasture01 from './hexes/pasture-01.webp'
import hexesPasture02 from './hexes/pasture-02.webp'
import hexesPasture03 from './hexes/pasture-03.webp'
import hexesPasture04 from './hexes/pasture-04.webp'
import hexesPasture05 from './hexes/pasture-05.webp'
import hexesPasture06 from './hexes/pasture-06.webp'
import hexesPasture07 from './hexes/pasture-07.webp'
import hexesPasture08 from './hexes/pasture-08.webp'
import hexesPasture09 from './hexes/pasture-09.webp'
import hexesPastureRiver01 from './hexes/pasture-river-01.webp'
import hexesPastureRiver02 from './hexes/pasture-river-02.webp'
import hexesPastureRiver03 from './hexes/pasture-river-03.webp'
import hexesPastureRiver04 from './hexes/pasture-river-04.webp'
import hexesPastureRiver05 from './hexes/pasture-river-05.webp'
import hexesPastureRiver06 from './hexes/pasture-river-06.webp'
import hexesPastureRiver07 from './hexes/pasture-river-07.webp'
import hexesPastureRiver08 from './hexes/pasture-river-08.webp'
import hexesPastureRiver09 from './hexes/pasture-river-09.webp'
import hexesPolder01 from './hexes/polder-01.webp'
import hexesPolder02 from './hexes/polder-02.webp'
import hexesPolder03 from './hexes/polder-03.webp'
import hexesPolder04 from './hexes/polder-04.webp'
import hexesPolder05 from './hexes/polder-05.webp'
import hexesPolderWet01 from './hexes/polder-wet-01.webp'
import hexesPolderWet02 from './hexes/polder-wet-02.webp'
import hexesPolderWet03 from './hexes/polder-wet-03.webp'
import hexesPolderWet04 from './hexes/polder-wet-04.webp'
import hexesPolderWet05 from './hexes/polder-wet-05.webp'
import hexesRock01 from './hexes/rock-01.webp'
import hexesRock02 from './hexes/rock-02.webp'
import hexesRock03 from './hexes/rock-03.webp'
import hexesRock04 from './hexes/rock-04.webp'
import hexesRock05 from './hexes/rock-05.webp'
import hexesRock06 from './hexes/rock-06.webp'
import hexesRockRiver01 from './hexes/rock-river-01.webp'
import hexesRockRiver02 from './hexes/rock-river-02.webp'
import hexesRockRiver03 from './hexes/rock-river-03.webp'
import hexesSea01 from './hexes/sea-01.webp'
import hexesSea02 from './hexes/sea-02.webp'
import hexesSea03 from './hexes/sea-03.webp'
import hexesSea04 from './hexes/sea-04.webp'
import hexesSea05 from './hexes/sea-05.webp'
import hexesSea06 from './hexes/sea-06.webp'
import hexesSea07 from './hexes/sea-07.webp'
import hexesSea08 from './hexes/sea-08.webp'
import hexesWoods01 from './hexes/woods-01.webp'
import hexesWoods02 from './hexes/woods-02.webp'
import hexesWoods03 from './hexes/woods-03.webp'
import hexesWoods04 from './hexes/woods-04.webp'
import hexesWoods05 from './hexes/woods-05.webp'
import hexesWoodsRiver01 from './hexes/woods-river-01.webp'
import hexesWoodsRiver04 from './hexes/woods-river-04.webp'
import hexesWoodsRiver05 from './hexes/woods-river-05.webp'
import hexesWoodsRiver06 from './hexes/woods-river-06.webp'
import groundsCity from './grounds/city.webp'
import groundsDesert from './grounds/desert.webp'
import groundsMountain from './grounds/mountain.webp'
import groundsPasture from './grounds/pasture.webp'
import groundsPolder from './grounds/polder.webp'
import groundsPolderWet from './grounds/polder-wet.webp'
import groundsRock from './grounds/rock.webp'
import groundsSea from './grounds/sea.webp'
import groundsWoods from './grounds/woods.webp'
import buildingsAirport from './buildings/airport.webp'
import buildingsAtelier from './buildings/atelier.webp'
import buildingsBombFactory from './buildings/bombFactory.webp'
import buildingsClayPit from './buildings/clayPit.webp'
import buildingsCoalBurner from './buildings/coalBurner.webp'
import buildingsMine from './buildings/mine.webp'
import buildingsMint from './buildings/mint.webp'
import buildingsOilRig from './buildings/oilRig.webp'
import buildingsPapermill from './buildings/papermill.webp'
import buildingsPearlFishery from './buildings/pearlFishery.webp'
import buildingsPowerPlant from './buildings/powerPlant.webp'
import buildingsQuarry from './buildings/quarry.webp'
import buildingsRaftFactory from './buildings/raftFactory.webp'
import buildingsRowboatFactory from './buildings/rowboatFactory.webp'
import buildingsSawmill from './buildings/sawmill.webp'
import buildingsSchoolDesert from './buildings/school-desert.webp'
import buildingsSchoolMountain from './buildings/school-mountain.webp'
import buildingsSchoolPasture from './buildings/school-pasture.webp'
import buildingsSchoolRock from './buildings/school-rock.webp'
import buildingsSchoolShore from './buildings/school-shore.webp'
import buildingsSchoolWoods from './buildings/school-woods.webp'
import buildingsSteamerFactory from './buildings/steamerFactory.webp'
import buildingsStockExchange from './buildings/stockExchange.webp'
import buildingsStoneFactory from './buildings/stoneFactory.webp'
import buildingsTruckFactory from './buildings/truckFactory.webp'
import buildingsWagonFactory from './buildings/wagonFactory.webp'
import buildingsWoodcutter from './buildings/woodcutter.webp'
import goodsBoards from './goods/boards.webp'
import goodsBomb from './goods/bomb.webp'
import goodsCarving from './goods/carving.webp'
import goodsClay from './goods/clay.webp'
import goodsCoins from './goods/coins.webp'
import goodsFuel from './goods/fuel.webp'
import goodsGold from './goods/gold.webp'
import goodsGoose from './goods/goose.webp'
import goodsIron from './goods/iron.webp'
import goodsManager from './goods/manager.webp'
import goodsMarble from './goods/marble.webp'
import goodsPaper from './goods/paper.webp'
import goodsPearl from './goods/pearl.webp'
import goodsPottery from './goods/pottery.webp'
import goodsRing from './goods/ring.webp'
import goodsSketch from './goods/sketch.webp'
import goodsStatue from './goods/statue.webp'
import goodsStock from './goods/stock.webp'
import goodsStone from './goods/stone.webp'
import goodsTrunks from './goods/trunks.webp'
import looseBoards from './loose/boards.webp'
import looseBomb from './loose/bomb.webp'
import looseCarving from './loose/carving.webp'
import looseClay from './loose/clay.webp'
import looseCoins from './loose/coins.webp'
import looseFuel from './loose/fuel.webp'
import looseGold from './loose/gold.webp'
import looseGoose from './loose/goose.webp'
import looseIron from './loose/iron.webp'
import looseManager from './loose/manager.webp'
import looseMarble from './loose/marble.webp'
import loosePaper from './loose/paper.webp'
import loosePearl from './loose/pearl.webp'
import loosePottery from './loose/pottery.webp'
import looseRing from './loose/ring.webp'
import looseSketch from './loose/sketch.webp'
import looseStatue from './loose/statue.webp'
import looseStock from './loose/stock.webp'
import looseStone from './loose/stone.webp'
import looseTrunks from './loose/trunks.webp'
import researchBigMines from './research/bigMines.webp'
import researchFundamental from './research/fundamental.webp'
import researchNewShafts from './research/newShafts.webp'
import researchOilRigs from './research/oilRigs.webp'
import researchRowboats from './research/rowboats.webp'
import researchSpecializedMines from './research/specializedMines.webp'
import researchSteamers from './research/steamers.webp'
import researchTrucks from './research/trucks.webp'

export const HEXES: ReadonlyMap<string, string> = new Map([
    ['city', hexesCity],
    ['desert-01', hexesDesert01],
    ['desert-02', hexesDesert02],
    ['desert-03', hexesDesert03],
    ['desert-04', hexesDesert04],
    ['desert-05', hexesDesert05],
    ['desert-river-01', hexesDesertRiver01],
    ['desert-river-02', hexesDesertRiver02],
    ['mountain-01', hexesMountain01],
    ['mountain-02', hexesMountain02],
    ['mountain-03', hexesMountain03],
    ['mountain-04', hexesMountain04],
    ['mountain-05', hexesMountain05],
    ['mountain-river-01', hexesMountainRiver01],
    ['mountain-river-02', hexesMountainRiver02],
    ['pasture-01', hexesPasture01],
    ['pasture-02', hexesPasture02],
    ['pasture-03', hexesPasture03],
    ['pasture-04', hexesPasture04],
    ['pasture-05', hexesPasture05],
    ['pasture-06', hexesPasture06],
    ['pasture-07', hexesPasture07],
    ['pasture-08', hexesPasture08],
    ['pasture-09', hexesPasture09],
    ['pasture-river-01', hexesPastureRiver01],
    ['pasture-river-02', hexesPastureRiver02],
    ['pasture-river-03', hexesPastureRiver03],
    ['pasture-river-04', hexesPastureRiver04],
    ['pasture-river-05', hexesPastureRiver05],
    ['pasture-river-06', hexesPastureRiver06],
    ['pasture-river-07', hexesPastureRiver07],
    ['pasture-river-08', hexesPastureRiver08],
    ['pasture-river-09', hexesPastureRiver09],
    ['polder-01', hexesPolder01],
    ['polder-02', hexesPolder02],
    ['polder-03', hexesPolder03],
    ['polder-04', hexesPolder04],
    ['polder-05', hexesPolder05],
    ['polder-wet-01', hexesPolderWet01],
    ['polder-wet-02', hexesPolderWet02],
    ['polder-wet-03', hexesPolderWet03],
    ['polder-wet-04', hexesPolderWet04],
    ['polder-wet-05', hexesPolderWet05],
    ['rock-01', hexesRock01],
    ['rock-02', hexesRock02],
    ['rock-03', hexesRock03],
    ['rock-04', hexesRock04],
    ['rock-05', hexesRock05],
    ['rock-06', hexesRock06],
    ['rock-river-01', hexesRockRiver01],
    ['rock-river-02', hexesRockRiver02],
    ['rock-river-03', hexesRockRiver03],
    ['sea-01', hexesSea01],
    ['sea-02', hexesSea02],
    ['sea-03', hexesSea03],
    ['sea-04', hexesSea04],
    ['sea-05', hexesSea05],
    ['sea-06', hexesSea06],
    ['sea-07', hexesSea07],
    ['sea-08', hexesSea08],
    ['woods-01', hexesWoods01],
    ['woods-02', hexesWoods02],
    ['woods-03', hexesWoods03],
    ['woods-04', hexesWoods04],
    ['woods-05', hexesWoods05],
    ['woods-river-01', hexesWoodsRiver01],
    ['woods-river-04', hexesWoodsRiver04],
    ['woods-river-05', hexesWoodsRiver05],
    ['woods-river-06', hexesWoodsRiver06]
])

export const GROUNDS: ReadonlyMap<string, string> = new Map([
    ['city', groundsCity],
    ['desert', groundsDesert],
    ['mountain', groundsMountain],
    ['pasture', groundsPasture],
    ['polder', groundsPolder],
    ['polder-wet', groundsPolderWet],
    ['rock', groundsRock],
    ['sea', groundsSea],
    ['woods', groundsWoods]
])

export const BUILDINGS: ReadonlyMap<string, string> = new Map([
    ['airport', buildingsAirport],
    ['atelier', buildingsAtelier],
    ['bombFactory', buildingsBombFactory],
    ['clayPit', buildingsClayPit],
    ['coalBurner', buildingsCoalBurner],
    ['mine', buildingsMine],
    ['mint', buildingsMint],
    ['oilRig', buildingsOilRig],
    ['papermill', buildingsPapermill],
    ['pearlFishery', buildingsPearlFishery],
    ['powerPlant', buildingsPowerPlant],
    ['quarry', buildingsQuarry],
    ['raftFactory', buildingsRaftFactory],
    ['rowboatFactory', buildingsRowboatFactory],
    ['sawmill', buildingsSawmill],
    ['school-desert', buildingsSchoolDesert],
    ['school-mountain', buildingsSchoolMountain],
    ['school-pasture', buildingsSchoolPasture],
    ['school-rock', buildingsSchoolRock],
    ['school-shore', buildingsSchoolShore],
    ['school-woods', buildingsSchoolWoods],
    ['steamerFactory', buildingsSteamerFactory],
    ['stockExchange', buildingsStockExchange],
    ['stoneFactory', buildingsStoneFactory],
    ['truckFactory', buildingsTruckFactory],
    ['wagonFactory', buildingsWagonFactory],
    ['woodcutter', buildingsWoodcutter]
])

export const GOODS: ReadonlyMap<string, string> = new Map([
    ['boards', goodsBoards],
    ['bomb', goodsBomb],
    ['carving', goodsCarving],
    ['clay', goodsClay],
    ['coins', goodsCoins],
    ['fuel', goodsFuel],
    ['gold', goodsGold],
    ['goose', goodsGoose],
    ['iron', goodsIron],
    ['manager', goodsManager],
    ['marble', goodsMarble],
    ['paper', goodsPaper],
    ['pearl', goodsPearl],
    ['pottery', goodsPottery],
    ['ring', goodsRing],
    ['sketch', goodsSketch],
    ['statue', goodsStatue],
    ['stock', goodsStock],
    ['stone', goodsStone],
    ['trunks', goodsTrunks]
])

export const LOOSE: ReadonlyMap<string, string> = new Map([
    ['boards', looseBoards],
    ['bomb', looseBomb],
    ['carving', looseCarving],
    ['clay', looseClay],
    ['coins', looseCoins],
    ['fuel', looseFuel],
    ['gold', looseGold],
    ['goose', looseGoose],
    ['iron', looseIron],
    ['manager', looseManager],
    ['marble', looseMarble],
    ['paper', loosePaper],
    ['pearl', loosePearl],
    ['pottery', loosePottery],
    ['ring', looseRing],
    ['sketch', looseSketch],
    ['statue', looseStatue],
    ['stock', looseStock],
    ['stone', looseStone],
    ['trunks', looseTrunks]
])

export const RESEARCH: ReadonlyMap<string, string> = new Map([
    ['bigMines', researchBigMines],
    ['fundamental', researchFundamental],
    ['newShafts', researchNewShafts],
    ['oilRigs', researchOilRigs],
    ['rowboats', researchRowboats],
    ['specializedMines', researchSpecializedMines],
    ['steamers', researchSteamers],
    ['trucks', researchTrucks]
])
