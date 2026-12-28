// Written by scripts/list-art.mjs. Every picture is imported one by one because the UI bundle
// does not resolve import.meta.glob.
import mapsARiverRunsThroughIt from './maps/a-river-runs-through-it.webp'
import mapsAcrossTheSandDeserts from './maps/across-the-sand-deserts.webp'
import mapsAcrossTheSandPastures from './maps/across-the-sand-pastures.webp'
import mapsAral from './maps/aral.webp'
import mapsArchipelago from './maps/archipelago.webp'
import mapsAtlantis from './maps/atlantis.webp'
import mapsAtlantisForFour from './maps/atlantis-for-four.webp'
import mapsBeehive from './maps/beehive.webp'
import mapsCastle from './maps/castle.webp'
import mapsCharingCross from './maps/charing-cross.webp'
import mapsConflicts from './maps/conflicts.webp'
import mapsDeadSea from './maps/dead-sea.webp'
import mapsDifferences from './maps/differences.webp'
import mapsDisneyland from './maps/disneyland.webp'
import mapsDrawALine from './maps/draw-a-line.webp'
import mapsEgypt from './maps/egypt.webp'
import mapsEntangled from './maps/entangled.webp'
import mapsFinland from './maps/finland.webp'
import mapsFortress from './maps/fortress.webp'
import mapsFourSailors from './maps/four-sailors.webp'
import mapsFourWinds from './maps/four-winds.webp'
import mapsGreatLakes from './maps/great-lakes.webp'
import mapsHollandForTwo from './maps/holland-for-two.webp'
import mapsInlandNavigation from './maps/inland-navigation.webp'
import mapsJejobrapjath from './maps/jejobrapjath.webp'
import mapsJoraltagui from './maps/joraltagui.webp'
import mapsLacLeman from './maps/lac-leman.webp'
import mapsLagoTiticaca from './maps/lago-titicaca.webp'
import mapsLordOfTheRing from './maps/lord-of-the-ring.webp'
import mapsMeetingPlace from './maps/meeting-place.webp'
import mapsMesopotamia from './maps/mesopotamia.webp'
import mapsMidoceanicRidge from './maps/midoceanic-ridge.webp'
import mapsMississippi from './maps/mississippi.webp'
import mapsMississippiForFour from './maps/mississippi-for-four.webp'
import mapsRandomLarge from './maps/random-large.webp'
import mapsRandomMedium from './maps/random-medium.webp'
import mapsRandomSmall from './maps/random-small.webp'
import mapsRings from './maps/rings.webp'
import mapsRingsEtcetera from './maps/rings-etcetera.webp'
import mapsRiverMadness from './maps/river-madness.webp'
import mapsRocketScience from './maps/rocket-science.webp'
import mapsRondvaart from './maps/rondvaart.webp'
import mapsRowing from './maps/rowing.webp'
import mapsSaba from './maps/saba.webp'
import mapsSandbank from './maps/sandbank.webp'
import mapsSandbankBasic from './maps/sandbank-basic.webp'
import mapsSandbankPreIndustrial from './maps/sandbank-pre-industrial.webp'
import mapsSeaForOne from './maps/sea-for-one.webp'
import mapsSheikhOfTheRing from './maps/sheikh-of-the-ring.webp'
import mapsSmallWorldS22 from './maps/small-world-s22.webp'
import mapsSmallWorldS33 from './maps/small-world-s33.webp'
import mapsSmallWorldS42 from './maps/small-world-s42.webp'
import mapsSmallWorldS52 from './maps/small-world-s52.webp'
import mapsSmallWorldSx2 from './maps/small-world-sx2.webp'
import mapsSpecialization from './maps/specialization.webp'
import mapsSpecializationDeserts from './maps/specialization-deserts.webp'
import mapsSpecializationSeas from './maps/specialization-seas.webp'
import mapsSticksStones from './maps/sticks-stones.webp'
import mapsSuchACuteLittleSea from './maps/such-a-cute-little-sea.webp'
import mapsTheGreatPlains from './maps/the-great-plains.webp'
import mapsTheHandicapPrinciple from './maps/the-handicap-principle.webp'
import mapsThePacific from './maps/the-pacific.webp'
import mapsTheSeasOfSine from './maps/the-seas-of-sine.webp'
import mapsTheTriangle from './maps/the-triangle.webp'
import mapsTheValley from './maps/the-valley.webp'
import mapsThreeGeeseAswimming from './maps/three-geese-aswimming.webp'
import mapsTierraDelFuegoS11 from './maps/tierra-del-fuego-s11.webp'
import mapsUnequal from './maps/unequal.webp'
import mapsWorldsApart from './maps/worlds-apart.webp'

export const MAPS: ReadonlyMap<string, string> = new Map([
    ['a-river-runs-through-it', mapsARiverRunsThroughIt],
    ['across-the-sand-deserts', mapsAcrossTheSandDeserts],
    ['across-the-sand-pastures', mapsAcrossTheSandPastures],
    ['aral', mapsAral],
    ['archipelago', mapsArchipelago],
    ['atlantis', mapsAtlantis],
    ['atlantis-for-four', mapsAtlantisForFour],
    ['beehive', mapsBeehive],
    ['castle', mapsCastle],
    ['charing-cross', mapsCharingCross],
    ['conflicts', mapsConflicts],
    ['dead-sea', mapsDeadSea],
    ['differences', mapsDifferences],
    ['disneyland', mapsDisneyland],
    ['draw-a-line', mapsDrawALine],
    ['egypt', mapsEgypt],
    ['entangled', mapsEntangled],
    ['finland', mapsFinland],
    ['fortress', mapsFortress],
    ['four-sailors', mapsFourSailors],
    ['four-winds', mapsFourWinds],
    ['great-lakes', mapsGreatLakes],
    ['holland-for-two', mapsHollandForTwo],
    ['inland-navigation', mapsInlandNavigation],
    ['jejobrapjath', mapsJejobrapjath],
    ['joraltagui', mapsJoraltagui],
    ['lac-leman', mapsLacLeman],
    ['lago-titicaca', mapsLagoTiticaca],
    ['lord-of-the-ring', mapsLordOfTheRing],
    ['meeting-place', mapsMeetingPlace],
    ['mesopotamia', mapsMesopotamia],
    ['midoceanic-ridge', mapsMidoceanicRidge],
    ['mississippi', mapsMississippi],
    ['mississippi-for-four', mapsMississippiForFour],
    ['random-large', mapsRandomLarge],
    ['random-medium', mapsRandomMedium],
    ['random-small', mapsRandomSmall],
    ['rings', mapsRings],
    ['rings-etcetera', mapsRingsEtcetera],
    ['river-madness', mapsRiverMadness],
    ['rocket-science', mapsRocketScience],
    ['rondvaart', mapsRondvaart],
    ['rowing', mapsRowing],
    ['saba', mapsSaba],
    ['sandbank', mapsSandbank],
    ['sandbank-basic', mapsSandbankBasic],
    ['sandbank-pre-industrial', mapsSandbankPreIndustrial],
    ['sea-for-one', mapsSeaForOne],
    ['sheikh-of-the-ring', mapsSheikhOfTheRing],
    ['small-world-s22', mapsSmallWorldS22],
    ['small-world-s33', mapsSmallWorldS33],
    ['small-world-s42', mapsSmallWorldS42],
    ['small-world-s52', mapsSmallWorldS52],
    ['small-world-sx2', mapsSmallWorldSx2],
    ['specialization', mapsSpecialization],
    ['specialization-deserts', mapsSpecializationDeserts],
    ['specialization-seas', mapsSpecializationSeas],
    ['sticks-stones', mapsSticksStones],
    ['such-a-cute-little-sea', mapsSuchACuteLittleSea],
    ['the-great-plains', mapsTheGreatPlains],
    ['the-handicap-principle', mapsTheHandicapPrinciple],
    ['the-pacific', mapsThePacific],
    ['the-seas-of-sine', mapsTheSeasOfSine],
    ['the-triangle', mapsTheTriangle],
    ['the-valley', mapsTheValley],
    ['three-geese-aswimming', mapsThreeGeeseAswimming],
    ['tierra-del-fuego-s11', mapsTierraDelFuegoS11],
    ['unequal', mapsUnequal],
    ['worlds-apart', mapsWorldsApart]
])
