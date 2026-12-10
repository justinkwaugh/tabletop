import type { MapDefinition } from '../map.js'
import { MapId } from '../mapId.js'
import { Ability, RailroadId } from '../railroads.js'

export const PARIS = 'paris'

// Read from Stephan Suhar's 2024 redraw of John Bohrer's France Rails board. Each railroad is
// named for its home city and uses the Preußische Ostbahn cubes of its color.
export const FRANCE_RAILS: MapDefinition = {
    id: MapId.FranceRails,
    name: 'France Rails',
    rows: [
        '17p=calais 19p=dunkerque',
        '16p=boulogne 18p 20p=lille 22p=mons',
        '15p=dieppe 17p=amiens 19p 21p 23h',
        '8p=cherbourg 12p=leHavre 14p 16p=rouen 18p 20p=compiegne 22p 24h=sedan 26h 28h=thionville',
        '9p=stLo 11p=caen 13p 15p 17a 19a 21p 23p=reims 25p=verdun 27p 29h=metz 31h 33h=wissembourg',
        '0p=brest 2p 4p=stBrieuc 6p 8p 10p 12p=alencon 14p 16a 18p=paris 20a 22p 24p 26p 28p=nancy 30p 32p=strasbourg',
        '1p 3p 5p 7p 9p=rennes 11p 13p 15p=chartres 17a 19a 21p 23p=troyes 25p=chaumont 27p 29p=epinal 31h=mulhouse',
        '2p=lorient 4p 6p 8p 10p 12p=leMans 14p 16p 18p=orleans 20p 22p=auxerre 24p 26p 28p 30h 32h=basel',
        '5p=stNazaire 7p=nantes 9p 11p=angers 13p=tours 15p 17p=vierzon 19p 21p 23p 25p=dijon 27p 29h=besancon',
        '8p 10p 12p 14p 16p=chateauroux 18p 20p=nevers 22p 24p 26p 28h',
        '9p=laRochelle 11p 13p=poitiers 15p 17p 19p 21p 23p 25p=macon 27h 29m=geneve',
        '10p 12p 14p 16p=limoges 18h 20h=clermontFerrand 22h 24p 26p=lyon 28m 30m',
        '9p 11p 13p=angouleme 15p 17h 19h 21h 23h=stEtienne 25p 27p 29m 31m',
        '8p 10p=bordeaux 12p 14p=perigueux 16p 18h 20m 22h 24h 26p 28m=grenoble 30m',
        '9p=arcachon 11p 13p 15p 17p 19h=decazeville 21h 23h 25p 27h 29m 31m',
        '8p 10p 12p 14p=agen 16p 18h 20h 22h 24p=nimes 26p 28h 30m=digne 32m',
        '9p=bayonne 11p 13p 15p 17p 19p 21h 23p=montpellier 25p=avignon 27p 29h 31h 33p=nice',
        '8h 10p 12h=tarbes 14h 16p=toulouse 18p 20p=narbonne 22p=beziers 28p=marseille 30p=toulon',
        '9m 11m 13m 15m 17h 19p',
        '16m 18m 20h=perpignan'
    ],
    cities: {
        calais: { name: 'Calais', value: 1 },
        dunkerque: { name: 'Dunkerque', value: 1 },
        boulogne: { name: 'Boulogne', value: 1 },
        lille: { name: 'Lille', value: 1 },
        mons: { name: 'Mons', value: 1 },
        dieppe: { name: 'Dieppe', value: 1 },
        amiens: { name: 'Amiens', value: 1 },
        cherbourg: { name: 'Cherbourg', value: 1 },
        leHavre: { name: 'Le Havre', value: 1 },
        rouen: { name: 'Rouen', value: 1 },
        compiegne: { name: 'Compiègne', value: 1 },
        sedan: { name: 'Sedan', value: 1 },
        thionville: { name: 'Thionville', value: 1 },
        stLo: { name: 'St Lô', value: 1 },
        caen: { name: 'Caen', value: 1 },
        reims: { name: 'Reims', value: 1 },
        verdun: { name: 'Verdun', value: 1 },
        metz: { name: 'Metz', value: 1 },
        wissembourg: { name: 'Wissembourg', value: 1 },
        brest: { name: 'Brest', value: 1 },
        stBrieuc: { name: 'St Brieuc', value: 1 },
        alencon: { name: 'Alençon', value: 1 },
        paris: { name: 'Paris', value: 3 },
        nancy: { name: 'Nancy', value: 1 },
        strasbourg: { name: 'Strasbourg', value: 1 },
        rennes: { name: 'Rennes', value: 1 },
        chartres: { name: 'Chartres', value: 1 },
        troyes: { name: 'Troyes', value: 1 },
        chaumont: { name: 'Chaumont', value: 1 },
        epinal: { name: 'Épinal', value: 1 },
        mulhouse: { name: 'Mulhouse', value: 1 },
        lorient: { name: 'Lorient', value: 1 },
        leMans: { name: 'Le Mans', value: 1 },
        orleans: { name: 'Orléans', value: 1 },
        auxerre: { name: 'Auxerre', value: 1 },
        basel: { name: 'Basel', value: 1 },
        stNazaire: { name: 'St Nazaire', value: 1 },
        nantes: { name: 'Nantes', value: 1 },
        angers: { name: 'Angers', value: 1 },
        tours: { name: 'Tours', value: 1 },
        vierzon: { name: 'Vierzon', value: 1 },
        dijon: { name: 'Dijon', value: 1 },
        besancon: { name: 'Besançon', value: 1 },
        chateauroux: { name: 'Châteauroux', value: 1 },
        nevers: { name: 'Nevers', value: 1 },
        laRochelle: { name: 'La Rochelle', value: 1 },
        poitiers: { name: 'Poitiers', value: 1 },
        macon: { name: 'Mâcon', value: 1 },
        geneve: { name: 'Genève', value: 1 },
        limoges: { name: 'Limoges', value: 1 },
        clermontFerrand: { name: 'Clermont-Ferrand', value: 1 },
        lyon: { name: 'Lyon', value: 2 },
        angouleme: { name: 'Angoulême', value: 1 },
        stEtienne: { name: 'St Étienne', value: 1 },
        bordeaux: { name: 'Bordeaux', value: 2 },
        perigueux: { name: 'Périgueux', value: 1 },
        grenoble: { name: 'Grenoble', value: 1 },
        arcachon: { name: 'Arcachon', value: 1 },
        decazeville: { name: 'Decazeville', value: 1 },
        agen: { name: 'Agen', value: 1 },
        nimes: { name: 'Nîmes', value: 1 },
        digne: { name: 'Digne', value: 1 },
        bayonne: { name: 'Bayonne', value: 1 },
        montpellier: { name: 'Montpellier', value: 1 },
        avignon: { name: 'Avignon', value: 1 },
        nice: { name: 'Nice', value: 1 },
        tarbes: { name: 'Tarbes', value: 1 },
        toulouse: { name: 'Toulouse', value: 1 },
        narbonne: { name: 'Narbonne', value: 1 },
        beziers: { name: 'Béziers', value: 1 },
        marseille: { name: 'Marseille', value: 1 },
        toulon: { name: 'Toulon', value: 1 },
        perpignan: { name: 'Perpignan', value: 1 }
    },
    approachCityId: PARIS,
    impassable: [
        ['caen', 'leHavre'],
        ['r12c9', 'r11c10'],
        ['r12c9', 'r12c11']
    ],
    railroads: [
        {
            id: RailroadId.Bordeaux,
            name: 'Bordeaux',
            homeSpaceId: 'bordeaux',
            track: 20,
            ability: Ability.FourTrack
        },
        {
            id: RailroadId.Marseille,
            name: 'Marseille',
            homeSpaceId: 'marseille',
            track: 17,
            ability: Ability.CityBonus
        },
        {
            id: RailroadId.StEtienne,
            name: 'St Étienne',
            homeSpaceId: 'stEtienne',
            track: 14,
            ability: Ability.CheaperRoughTrack
        },
        {
            id: RailroadId.Strasbourg,
            name: 'Strasbourg',
            homeSpaceId: 'strasbourg',
            track: 16,
            ability: Ability.FreeRural
        },
        {
            id: RailroadId.Thionville,
            name: 'Thionville',
            homeSpaceId: 'thionville',
            track: 12,
            ability: Ability.FiveDollarMax
        },
        {
            id: RailroadId.Lille,
            name: 'Lille',
            homeSpaceId: 'lille',
            track: 11,
            ability: Ability.TwoTrack
        },
        {
            id: RailroadId.Rouen,
            name: 'Rouen',
            homeSpaceId: 'rouen',
            track: 13,
            ability: Ability.DearerTrack
        },
        {
            id: RailroadId.Rennes,
            name: 'Rennes',
            homeSpaceId: 'rennes',
            track: 15,
            ability: Ability.MustConnect,
            termini: [PARIS]
        }
    ],
    ruralCapacity: 1,
    cityCapacity: Infinity,
    startCityIds: []
}
