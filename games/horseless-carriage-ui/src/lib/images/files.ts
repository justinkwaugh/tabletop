// Written by scripts/prepare-art.mjs.
import stationsBattery from './stations/battery.webp'
import stationsBenzLadenburg from './stations/benzLadenburg.webp'
import stationsBenzMannheim from './stations/benzMannheim.webp'
import stationsBenzStuttgart from './stations/benzStuttgart.webp'
import stationsBody from './stations/body.webp'
import stationsBrakes from './stations/brakes.webp'
import stationsBumper from './stations/bumper.webp'
import stationsChassis from './stations/chassis.webp'
import stationsClaxon from './stations/claxon.webp'
import stationsDashboard from './stations/dashboard.webp'
import stationsDoor from './stations/door.webp'
import stationsEngine from './stations/engine.webp'
import stationsFamilyCarBack from './stations/familyCarBack.webp'
import stationsFamilyCarFront from './stations/familyCarFront.webp'
import stationsFiatGrugliasco from './stations/fiatGrugliasco.webp'
import stationsFiatPomigliano from './stations/fiatPomigliano.webp'
import stationsFiatTorino from './stations/fiatTorino.webp'
import stationsFordDearborn from './stations/fordDearborn.webp'
import stationsFordDetroit from './stations/fordDetroit.webp'
import stationsFordKansasCity from './stations/fordKansasCity.webp'
import stationsFuelTank from './stations/fuelTank.webp'
import stationsGears from './stations/gears.webp'
import stationsHeadlights from './stations/headlights.webp'
import stationsMarketingBenz from './stations/marketingBenz.webp'
import stationsMarketingFiat from './stations/marketingFiat.webp'
import stationsMarketingFord from './stations/marketingFord.webp'
import stationsMarketingPeugeot from './stations/marketingPeugeot.webp'
import stationsMarketingVauxhall from './stations/marketingVauxhall.webp'
import stationsPaint from './stations/paint.webp'
import stationsPeugeotAudincourt from './stations/peugeotAudincourt.webp'
import stationsPeugeotFivesLille from './stations/peugeotFivesLille.webp'
import stationsPeugeotSochaux from './stations/peugeotSochaux.webp'
import stationsPlanning from './stations/planning.webp'
import stationsRadiator from './stations/radiator.webp'
import stationsResearch from './stations/research.webp'
import stationsSportsCarBack from './stations/sportsCarBack.webp'
import stationsSportsCarFront from './stations/sportsCarFront.webp'
import stationsSteeringWheel from './stations/steeringWheel.webp'
import stationsTires from './stations/tires.webp'
import stationsTruckBack from './stations/truckBack.webp'
import stationsTruckFront from './stations/truckFront.webp'
import stationsVauxhallDunstable from './stations/vauxhallDunstable.webp'
import stationsVauxhallEllesmerePort from './stations/vauxhallEllesmerePort.webp'
import stationsVauxhallLuton from './stations/vauxhallLuton.webp'
import stationsWindshield from './stations/windshield.webp'
import blueprintsBattery from './blueprints/battery.webp'
import blueprintsBenzLadenburg from './blueprints/benzLadenburg.webp'
import blueprintsBenzMannheim from './blueprints/benzMannheim.webp'
import blueprintsBenzStuttgart from './blueprints/benzStuttgart.webp'
import blueprintsBody from './blueprints/body.webp'
import blueprintsBrakes from './blueprints/brakes.webp'
import blueprintsBumper from './blueprints/bumper.webp'
import blueprintsChassis from './blueprints/chassis.webp'
import blueprintsClaxon from './blueprints/claxon.webp'
import blueprintsDashboard from './blueprints/dashboard.webp'
import blueprintsDoor from './blueprints/door.webp'
import blueprintsEngine from './blueprints/engine.webp'
import blueprintsFamilyCarBack from './blueprints/familyCarBack.webp'
import blueprintsFamilyCarFront from './blueprints/familyCarFront.webp'
import blueprintsFiatGrugliasco from './blueprints/fiatGrugliasco.webp'
import blueprintsFiatPomigliano from './blueprints/fiatPomigliano.webp'
import blueprintsFiatTorino from './blueprints/fiatTorino.webp'
import blueprintsFordDearborn from './blueprints/fordDearborn.webp'
import blueprintsFordDetroit from './blueprints/fordDetroit.webp'
import blueprintsFordKansasCity from './blueprints/fordKansasCity.webp'
import blueprintsFuelTank from './blueprints/fuelTank.webp'
import blueprintsGears from './blueprints/gears.webp'
import blueprintsHeadlights from './blueprints/headlights.webp'
import blueprintsMarketingBenz from './blueprints/marketingBenz.webp'
import blueprintsMarketingFiat from './blueprints/marketingFiat.webp'
import blueprintsMarketingFord from './blueprints/marketingFord.webp'
import blueprintsMarketingPeugeot from './blueprints/marketingPeugeot.webp'
import blueprintsMarketingVauxhall from './blueprints/marketingVauxhall.webp'
import blueprintsPaint from './blueprints/paint.webp'
import blueprintsPeugeotAudincourt from './blueprints/peugeotAudincourt.webp'
import blueprintsPeugeotFivesLille from './blueprints/peugeotFivesLille.webp'
import blueprintsPeugeotSochaux from './blueprints/peugeotSochaux.webp'
import blueprintsPlanning from './blueprints/planning.webp'
import blueprintsRadiator from './blueprints/radiator.webp'
import blueprintsResearch from './blueprints/research.webp'
import blueprintsSportsCarBack from './blueprints/sportsCarBack.webp'
import blueprintsSportsCarFront from './blueprints/sportsCarFront.webp'
import blueprintsSteeringWheel from './blueprints/steeringWheel.webp'
import blueprintsTires from './blueprints/tires.webp'
import blueprintsTruckBack from './blueprints/truckBack.webp'
import blueprintsTruckFront from './blueprints/truckFront.webp'
import blueprintsVauxhallDunstable from './blueprints/vauxhallDunstable.webp'
import blueprintsVauxhallEllesmerePort from './blueprints/vauxhallEllesmerePort.webp'
import blueprintsVauxhallLuton from './blueprints/vauxhallLuton.webp'
import blueprintsWindshield from './blueprints/windshield.webp'
import tokensTimecardMarker from './tokens/timecardMarker.webp'
import tracksDesign from './tracks/design.webp'
import tracksRange from './tracks/range.webp'
import tracksReliability from './tracks/reliability.webp'
import tracksSafety from './tracks/safety.webp'
import tracksSpeed from './tracks/speed.webp'
import groundFactoryFloorA from './ground/factoryFloorA.webp'
import groundFactoryFloorAddonA from './ground/factoryFloorAddonA.webp'
import groundLogo from './ground/logo.webp'

export const stations = {
    battery: stationsBattery,
    benzLadenburg: stationsBenzLadenburg,
    benzMannheim: stationsBenzMannheim,
    benzStuttgart: stationsBenzStuttgart,
    body: stationsBody,
    brakes: stationsBrakes,
    bumper: stationsBumper,
    chassis: stationsChassis,
    claxon: stationsClaxon,
    dashboard: stationsDashboard,
    door: stationsDoor,
    engine: stationsEngine,
    familyCarBack: stationsFamilyCarBack,
    familyCarFront: stationsFamilyCarFront,
    fiatGrugliasco: stationsFiatGrugliasco,
    fiatPomigliano: stationsFiatPomigliano,
    fiatTorino: stationsFiatTorino,
    fordDearborn: stationsFordDearborn,
    fordDetroit: stationsFordDetroit,
    fordKansasCity: stationsFordKansasCity,
    fuelTank: stationsFuelTank,
    gears: stationsGears,
    headlights: stationsHeadlights,
    marketingBenz: stationsMarketingBenz,
    marketingFiat: stationsMarketingFiat,
    marketingFord: stationsMarketingFord,
    marketingPeugeot: stationsMarketingPeugeot,
    marketingVauxhall: stationsMarketingVauxhall,
    paint: stationsPaint,
    peugeotAudincourt: stationsPeugeotAudincourt,
    peugeotFivesLille: stationsPeugeotFivesLille,
    peugeotSochaux: stationsPeugeotSochaux,
    planning: stationsPlanning,
    radiator: stationsRadiator,
    research: stationsResearch,
    sportsCarBack: stationsSportsCarBack,
    sportsCarFront: stationsSportsCarFront,
    steeringWheel: stationsSteeringWheel,
    tires: stationsTires,
    truckBack: stationsTruckBack,
    truckFront: stationsTruckFront,
    vauxhallDunstable: stationsVauxhallDunstable,
    vauxhallEllesmerePort: stationsVauxhallEllesmerePort,
    vauxhallLuton: stationsVauxhallLuton,
    windshield: stationsWindshield
} as const

export const blueprints = {
    battery: blueprintsBattery,
    benzLadenburg: blueprintsBenzLadenburg,
    benzMannheim: blueprintsBenzMannheim,
    benzStuttgart: blueprintsBenzStuttgart,
    body: blueprintsBody,
    brakes: blueprintsBrakes,
    bumper: blueprintsBumper,
    chassis: blueprintsChassis,
    claxon: blueprintsClaxon,
    dashboard: blueprintsDashboard,
    door: blueprintsDoor,
    engine: blueprintsEngine,
    familyCarBack: blueprintsFamilyCarBack,
    familyCarFront: blueprintsFamilyCarFront,
    fiatGrugliasco: blueprintsFiatGrugliasco,
    fiatPomigliano: blueprintsFiatPomigliano,
    fiatTorino: blueprintsFiatTorino,
    fordDearborn: blueprintsFordDearborn,
    fordDetroit: blueprintsFordDetroit,
    fordKansasCity: blueprintsFordKansasCity,
    fuelTank: blueprintsFuelTank,
    gears: blueprintsGears,
    headlights: blueprintsHeadlights,
    marketingBenz: blueprintsMarketingBenz,
    marketingFiat: blueprintsMarketingFiat,
    marketingFord: blueprintsMarketingFord,
    marketingPeugeot: blueprintsMarketingPeugeot,
    marketingVauxhall: blueprintsMarketingVauxhall,
    paint: blueprintsPaint,
    peugeotAudincourt: blueprintsPeugeotAudincourt,
    peugeotFivesLille: blueprintsPeugeotFivesLille,
    peugeotSochaux: blueprintsPeugeotSochaux,
    planning: blueprintsPlanning,
    radiator: blueprintsRadiator,
    research: blueprintsResearch,
    sportsCarBack: blueprintsSportsCarBack,
    sportsCarFront: blueprintsSportsCarFront,
    steeringWheel: blueprintsSteeringWheel,
    tires: blueprintsTires,
    truckBack: blueprintsTruckBack,
    truckFront: blueprintsTruckFront,
    vauxhallDunstable: blueprintsVauxhallDunstable,
    vauxhallEllesmerePort: blueprintsVauxhallEllesmerePort,
    vauxhallLuton: blueprintsVauxhallLuton,
    windshield: blueprintsWindshield
} as const

export const tokens = { timecardMarker: tokensTimecardMarker } as const

export const tracks = {
    design: tracksDesign,
    range: tracksRange,
    reliability: tracksReliability,
    safety: tracksSafety,
    speed: tracksSpeed
} as const

export const ground = {
    factoryFloorA: groundFactoryFloorA,
    factoryFloorAddonA: groundFactoryFloorAddonA,
    logo: groundLogo
} as const
