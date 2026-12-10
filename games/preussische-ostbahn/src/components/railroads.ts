export enum RailroadId {
    Ostbahn = 'Ostbahn',
    Niederschlesische = 'Niederschlesische',
    Saechsische = 'Saechsische',
    Bayerische = 'Bayerische',
    MainWeser = 'MainWeser',
    Badische = 'Badische',
    KolnMindener = 'KolnMindener',
    BerlinHamburger = 'BerlinHamburger',
    Bordeaux = 'Bordeaux',
    Marseille = 'Marseille',
    StEtienne = 'StEtienne',
    Strasbourg = 'Strasbourg',
    Thionville = 'Thionville',
    Lille = 'Lille',
    Rouen = 'Rouen',
    Rennes = 'Rennes',
    Naranja = 'Naranja',
    Morado = 'Morado',
    Verde = 'Verde',
    Amarillo = 'Amarillo',
    Rojo = 'Rojo',
    Azul = 'Azul',
    Marron = 'Marron',
    Negro = 'Negro'
}

export enum Ability {
    FourTrack = 'FourTrack',
    NoCityPenalty = 'NoCityPenalty',
    TwoTrack = 'TwoTrack',
    CheaperTrack = 'CheaperTrack',
    CheaperRoughTrack = 'CheaperRoughTrack',
    DearerTrack = 'DearerTrack',
    DoubleCity = 'DoubleCity',
    CityBonus = 'CityBonus',
    FreeRural = 'FreeRural',
    FiveDollarMax = 'FiveDollarMax',
    MustConnect = 'MustConnect'
}

export type RailroadDefinition = {
    id: RailroadId
    name: string
    year?: number
    // A railroad without a home starts wherever its first buyer places it.
    homeSpaceId?: string
    track: number
    ability?: Ability
    // A MustConnect railroad pays no dividends until its track reaches every one of these.
    termini?: readonly string[]
}

export const SHARES_PER_RAILROAD = 3
export const STANDARD_TRACK_PER_EXPANSION = 3
export const EXPANSION_SPENDING_LIMIT = 5
export const CITIES_PER_BONUS = 3
