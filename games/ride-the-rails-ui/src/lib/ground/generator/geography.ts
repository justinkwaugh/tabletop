// The atlas ground's sources: public geographic facts written as numbers. Each city's real place;
// the seas, large lakes and islands traced from known shore points (ports, capes, river mouths);
// each map's terrain by latitude and longitude; where each name stands. No map data, image or file
// is copied.
import type { Point } from '@tabletop/common'
import type { MapId } from '@tabletop/ride-the-rails'

/** A real place, in decimal degrees: latitude, then longitude. */
export type LatLon = readonly [lat: number, lon: number]

export type TerrainKind =
    | 'desert'
    | 'steppe'
    | 'chaparral'
    | 'shortgrass'
    | 'brush'
    | 'tallgrass'
    | 'conifer'
    | 'deciduous'
    | 'southern-pine'
    | 'bottomland'
    | 'subtropic'
    | 'saltbush'
    | 'mallee'
    | 'mediterranean'
    | 'wheat'
    | 'grassland'
    | 'woodland'
    | 'eucalypt'
    | 'pasture'
    | 'boreal'
    | 'mixedwood'
    | 'farmland'
    | 'carolinian'
    | 'lowland'
    | 'maquis'
    | 'montane'
    | 'forest'
    | 'pine'
    | 'upland'
    | 'bocage'
    | 'vine'
    | 'mixed'
    | 'southwest'
    | 'marsh'
    | 'heath'
    | 'loess'
    | 'rhine'
    | 'alpine'
    | 'jura'

/** Where a name may stand: a real place or a board place, each turned and sized for its room. */
export type NamePlace = ({ lat: number; lon: number } | Point) & { size: number; rotate?: number }
/** A name in the sea or on a neighbour's land, at its first place that is clear of the map. */
export type NameSource = { text: string; kind: 'water' | 'land'; places: readonly NamePlace[] }

/**
 * The coast as real geography: water (the sea and the large lakes) and islands drawn back on it, in
 * latitude and longitude. Everything else is land.
 */
type RealShores = {
    kind: 'real'
    water: readonly (readonly LatLon[])[]
    islands: readonly (readonly LatLon[])[]
}
/** The coast as land drawn in board units on an open sea: the neighbours the title's hexes meet. */
type BoardShores = { kind: 'board'; land: readonly (readonly Point[])[] }

export type MapGeography = {
    /** Each city's real place, by its name on the board. */
    cities: Readonly<Record<string, LatLon>>
    /** Cities left out of the fit: long-distance links standing on the board's edges. */
    unfitted: readonly string[]
    /** How far, in squared degrees, a city's correction reaches before fading. */
    smoothing: number
    shores: RealShores | BoardShores
    names: readonly NameSource[]
    terrain(lat: number, lon: number): TerrainKind
}

// The neighbours' sea coasts traced on the board; their sides against the USA tuck under its hexes.
const CANADA: readonly Point[] = [
    { x: 40, y: -5 },
    { x: 2270, y: -5 },
    { x: 2270, y: 150 },
    { x: 2215, y: 150 },
    { x: 2200, y: 100 },
    { x: 2160, y: 62 },
    { x: 2125, y: 130 },
    { x: 2110, y: 175 },
    { x: 1945, y: 175 },
    { x: 1905, y: 215 },
    { x: 1880, y: 242 },
    { x: 1790, y: 246 },
    { x: 1760, y: 274 },
    { x: 1690, y: 286 },
    { x: 1662, y: 266 },
    { x: 1700, y: 240 },
    { x: 1702, y: 150 },
    { x: 1652, y: 108 },
    { x: 1602, y: 40 },
    { x: 1330, y: 34 },
    { x: 1292, y: 58 },
    { x: 90, y: 58 },
    { x: 60, y: 40 }
]
const MEXICO: readonly Point[] = [
    { x: 300, y: 875 },
    { x: 559, y: 885 },
    { x: 802, y: 950 },
    { x: 975, y: 1015 },
    { x: 1010, y: 1075 },
    { x: 1050, y: 1150 },
    { x: 1068, y: 1178 },
    { x: 1085, y: 1250 },
    { x: 720, y: 1250 },
    { x: 575, y: 1065 },
    { x: 458, y: 965 },
    { x: 430, y: 1065 },
    { x: 480, y: 1250 },
    { x: 400, y: 1250 },
    { x: 340, y: 1100 },
    { x: 285, y: 960 }
]

const USA: MapGeography = {
    cities: {
        Seattle: [47.61, -122.33],
        Spokane: [47.66, -117.43],
        Billings: [45.78, -108.5],
        Fargo: [46.88, -96.79],
        Butte: [46.0, -112.53],
        Bismarck: [46.81, -100.78],
        'Green Bay': [44.51, -88.01],
        'Portland (Oregon)': [45.52, -122.68],
        Minneapolis: [44.98, -93.27],
        'Portland (Maine)': [43.66, -70.26],
        'Rapid City': [44.08, -103.23],
        Milwaukee: [43.04, -87.91],
        Boise: [43.62, -116.2],
        Pocatello: [42.87, -112.45],
        Detroit: [42.33, -83.05],
        Buffalo: [42.89, -78.88],
        Albany: [42.65, -73.76],
        Boston: [42.36, -71.06],
        Cheyenne: [41.14, -104.82],
        Omaha: [41.26, -95.94],
        'Des Moines': [41.59, -93.62],
        Chicago: [41.88, -87.63],
        'Salt Lake City': [40.76, -111.89],
        'New York': [40.71, -74.01],
        Reno: [39.53, -119.81],
        Pittsburgh: [40.44, -80.0],
        Philadelphia: [39.95, -75.17],
        Denver: [39.74, -104.99],
        'Kansas City': [39.1, -94.58],
        'Saint Louis': [38.63, -90.2],
        Cincinnati: [39.1, -84.51],
        'San Francisco': [37.77, -122.42],
        Baltimore: [39.29, -76.61],
        'Las Vegas': [36.17, -115.14],
        'Oklahoma City': [35.47, -97.52],
        Nashville: [36.16, -86.78],
        'Santa Fe': [35.69, -105.94],
        'Little Rock': [34.75, -92.29],
        Washington: [38.91, -77.04],
        'Los Angeles': [34.05, -118.24],
        Atlanta: [33.75, -84.39],
        Charleston: [32.78, -79.93],
        Phoenix: [33.45, -112.07],
        Dallas: [32.78, -96.8],
        'El Paso': [31.76, -106.49],
        Jacksonville: [30.33, -81.66],
        Houston: [29.76, -95.37],
        'New Orleans': [29.95, -90.07],
        Tampa: [27.95, -82.46],
        'Corpus Christi': [27.8, -97.4],
        Miami: [25.76, -80.19]
    },
    unfitted: [],
    smoothing: 4,
    shores: { kind: 'board', land: [CANADA, MEXICO] },
    names: [
        {
            text: 'Pacific Ocean',
            kind: 'water',
            places: [{ x: 22, y: 560, size: 15, rotate: -90 }]
        },
        { text: 'Atlantic Ocean', kind: 'water', places: [{ x: 2060, y: 860, size: 18 }] },
        { text: 'Gulf of Mexico', kind: 'water', places: [{ x: 1310, y: 1150, size: 18 }] },
        {
            text: 'Lake Michigan',
            kind: 'water',
            places: [
                { x: 1497, y: 228, size: 11, rotate: -82 },
                { x: 1489, y: 228, size: 11, rotate: -82 }
            ]
        },
        { text: 'Lake Superior', kind: 'water', places: [{ x: 1440, y: 74, size: 11 }] },
        { text: 'CANADA', kind: 'land', places: [{ x: 640, y: 25, size: 14 }] },
        { text: 'CANADA', kind: 'land', places: [{ x: 2030, y: 105, size: 14 }] },
        { text: 'MEXICO', kind: 'land', places: [{ x: 880, y: 1160, size: 14 }] }
    ],
    terrain(lat, lon) {
        if (lat < 28.3 && lon > -83) return 'subtropic'
        if (lon < -121.3 && lat > 39.5) return 'conifer'
        if (lon < -120.3 && lat > 42) return 'conifer'
        if (lat < 35 && lon < -116.8) return 'chaparral'
        if (lat >= 35 && lat < 39.5 && lon < -119.8) return 'chaparral'
        if (lat < 37.2 && lon < -103.3)
            return lat > 35 && lon > -112.5 && lon < -105.5 ? 'steppe' : 'desert'
        if (lat < 31.8 && lon < -101.5) return 'desert'
        if (lon >= -117 && lon < -110 && lat > 44.5) return 'conifer'
        if (lon >= -120.3 && lon < -117 && lat > 46.6) return 'conifer'
        if (lon >= -109 && lon < -105 && lat >= 37.2 && lat < 41) return 'conifer'
        if (lon < -111 && lat >= 37.2) return 'steppe'
        if (lon < -106 && lat >= 41 && lat < 44.8) return 'steppe'
        if (lon < -98.5) return lat < 30.5 ? 'brush' : 'shortgrass'
        if (lat < 30.6 && lon < -93.5) return 'tallgrass'
        if (lon < -95.5 && lat < 33.6) return 'tallgrass'
        if (lat > 46 && lon > -95.5 && lon < -84) return 'conifer'
        if (lat > 44.8 && lon > -86.5 && lon < -82.5) return 'conifer'
        if (lat > 43.4 && lon > -76.5) return 'conifer'
        if (lon > -91.6 && lon < -89.8 && lat > 30.5 && lat < 36.5) return 'bottomland'
        if (lat >= 35.5 && lat < 38.2 && lon > -94.6 && lon < -90.5) return 'deciduous'
        if (lon < -90.5 && lat > 36.5) return 'tallgrass'
        if (lon < -87.5 && lat > 39 && lat < 43) return 'tallgrass'
        if (lat < 34.3 && lon > -95.5) return 'southern-pine'
        return 'deciduous'
    }
}

const AUSTRALIA: MapGeography = {
    cities: {
        'Broken Hill': [-31.953, 141.453],
        Menindee: [-32.393, 142.418],
        Peterborough: [-32.972, 138.838],
        Ivanhoe: [-32.899, 144.299],
        Dubbo: [-32.243, 148.604],
        Brisbane: [-27.468, 153.028],
        Roto: [-33.05, 145.467],
        Mudgee: [-32.595, 149.588],
        Muswellbrook: [-32.265, 150.889],
        Condobolin: [-33.088, 147.149],
        Parkes: [-33.137, 148.176],
        Newcastle: [-32.927, 151.776],
        Orange: [-33.284, 149.1],
        Lithgow: [-33.481, 150.157],
        Perth: [-31.952, 115.861],
        Mildura: [-34.185, 142.163],
        Griffith: [-34.29, 146.04],
        Wyalongo: [-33.924, 147.205],
        Adelaide: [-34.929, 138.601],
        Loxton: [-34.451, 140.57],
        Benanee: [-34.517, 142.867],
        Hay: [-34.508, 144.843],
        Cowra: [-33.834, 148.692],
        Narrandera: [-34.748, 146.551],
        Sydney: [-33.869, 151.209],
        'Murray Bridge': [-35.12, 139.273],
        Cootamundra: [-34.64, 148.026],
        Goulburn: [-34.755, 149.718],
        Pinaroo: [-35.263, 140.906],
        Patchewollock: [-35.383, 142.188],
        'Swan Hill': [-35.338, 143.554],
        Deniliquin: [-35.532, 144.959],
        'Wagga Wagga': [-35.118, 147.369],
        Yaapeet: [-35.767, 142.054],
        Canberra: [-35.281, 149.13],
        Bordertown: [-36.311, 140.772],
        Echuca: [-36.131, 144.751],
        'St. Arnaud': [-36.616, 143.258],
        Albury: [-36.081, 146.916],
        Kingston: [-36.828, 139.851],
        Bendigo: [-36.757, 144.279],
        Wangaratta: [-36.358, 146.312],
        Bombala: [-36.912, 149.24],
        Morea: [-36.727, 141.346],
        Ararat: [-37.284, 142.928],
        Ballarat: [-37.562, 143.85],
        'Mount Gambier': [-37.829, 140.783],
        Melbourne: [-37.814, 144.963],
        Bairnsdale: [-37.823, 147.611],
        Orbost: [-37.708, 148.457],
        Warrnambool: [-38.383, 142.484],
        Geelong: [-38.149, 144.361],
        Wonthaggi: [-38.606, 145.592],
        'Port Albert': [-38.672, 146.692]
    },
    unfitted: ['Perth', 'Brisbane'],
    smoothing: 0.4,
    shores: {
        kind: 'real',
        water: [
            // Southern Ocean, Spencer Gulf, Gulf St Vincent, Port Phillip, Western Port, Bass Strait, Tasman Sea.
            [
                [-40, 130],
                [-35.0, 135.95],
                [-34.73, 135.87],
                [-34.38, 136.1],
                [-33.92, 136.57],
                [-33.68, 136.92],
                [-33.03, 137.58],
                [-32.5, 137.77],
                [-33.18, 138.02],
                [-33.6, 137.93],
                [-33.93, 137.63],
                [-34.05, 137.55],
                [-34.5, 137.48],
                [-34.9, 137.0],
                [-35.3, 136.88],
                [-35.08, 137.75],
                [-34.78, 137.86],
                [-34.42, 137.92],
                [-34.19, 138.15],
                [-34.65, 138.45],
                [-34.98, 138.51],
                [-35.15, 138.47],
                [-35.45, 138.32],
                [-35.6, 138.1],
                [-35.56, 138.62],
                [-35.53, 138.78],
                [-35.56, 138.88],
                [-35.9, 139.25],
                [-36.4, 139.6],
                [-36.83, 139.85],
                [-36.95, 139.67],
                [-37.16, 139.76],
                [-37.48, 140.01],
                [-37.57, 140.13],
                [-38.05, 140.7],
                [-38.05, 141.0],
                [-38.38, 141.4],
                [-38.35, 141.6],
                [-38.38, 142.24],
                [-38.39, 142.48],
                [-38.6, 142.88],
                [-38.86, 143.51],
                [-38.76, 143.67],
                [-38.54, 143.98],
                [-38.33, 144.32],
                [-38.28, 144.5],
                [-38.29, 144.61],
                [-38.27, 144.66],
                [-38.11, 144.65],
                [-38.13, 144.36],
                [-38.1, 144.53],
                [-37.97, 144.7],
                [-37.87, 144.9],
                [-37.84, 144.94],
                [-37.87, 144.98],
                [-37.92, 145.0],
                [-38.0, 145.09],
                [-38.14, 145.12],
                [-38.22, 145.04],
                [-38.34, 144.96],
                [-38.36, 144.9],
                [-38.34, 144.74],
                [-38.31, 144.65],
                [-38.49, 144.89],
                [-38.48, 145.05],
                [-38.31, 145.19],
                [-38.21, 145.38],
                [-38.41, 145.43],
                [-38.52, 145.37],
                [-38.55, 145.47],
                [-38.63, 145.57],
                [-38.64, 145.73],
                [-38.9, 145.92],
                [-38.85, 146.07],
                [-39.0, 146.3],
                [-39.13, 146.38],
                [-39.05, 146.47],
                [-38.7, 146.45],
                [-38.67, 146.69],
                [-38.6, 146.88],
                [-38.38, 147.19],
                [-38.22, 147.4],
                [-37.88, 147.99],
                [-37.8, 148.53],
                [-37.81, 148.73],
                [-37.8, 149.27],
                [-37.56, 149.76],
                [-37.5, 149.98],
                [-37.07, 149.91],
                [-36.89, 149.91],
                [-36.42, 150.07],
                [-36.22, 150.13],
                [-35.91, 150.15],
                [-35.71, 150.18],
                [-35.36, 150.47],
                [-35.05, 150.75],
                [-34.67, 150.86],
                [-34.42, 150.9],
                [-34.22, 150.98],
                [-34.06, 151.15],
                [-34.0, 151.2],
                [-33.83, 151.29],
                [-33.6, 151.32],
                [-33.45, 151.45],
                [-33.34, 151.5],
                [-33.09, 151.65],
                [-32.93, 151.78],
                [-32.72, 152.1],
                [-32.44, 152.53],
                [-32.18, 152.52],
                [-31.84, 152.74],
                [-31.43, 152.92],
                [-30.88, 153.04],
                [-30.3, 153.14],
                [-29.43, 153.36],
                [-28.64, 153.64],
                [-28.0, 153.43],
                [-27.4, 153.15],
                [-25, 153.3],
                [-25, 165],
                [-45, 165],
                [-45, 130]
            ],
            [
                [-35.3, 139.0],
                [-35.3, 139.3],
                [-35.45, 139.45],
                [-35.62, 139.42],
                [-35.75, 139.38],
                [-35.62, 139.3],
                [-35.55, 138.9],
                [-35.43, 138.92]
            ], // Lake Alexandrina and Albert
            [
                [-38.05, 147.15],
                [-37.95, 147.5],
                [-37.85, 147.75],
                [-37.88, 148.0],
                [-37.95, 147.85],
                [-38.15, 147.4]
            ] // Gippsland Lakes
        ],
        islands: [
            [
                [-35.65, 137.6],
                [-35.75, 138.1],
                [-35.85, 138.0],
                [-36.05, 137.6],
                [-36.0, 136.6],
                [-35.75, 136.55]
            ], // Kangaroo Island
            [
                [-38.45, 145.13],
                [-38.48, 145.35],
                [-38.56, 145.35],
                [-38.53, 145.12]
            ] // Phillip Island
        ]
    },
    names: [
        {
            text: 'Southern Ocean',
            kind: 'water',
            places: [{ lat: -37.6, lon: 139.25, size: 16, rotate: -58 }]
        },
        { text: 'Bass Strait', kind: 'water', places: [{ lat: -39.0, lon: 145.0, size: 15 }] },
        {
            text: 'Tasman Sea',
            kind: 'water',
            places: [{ lat: -35.6, lon: 151.6, size: 17, rotate: -60 }]
        },
        {
            text: 'Spencer Gulf',
            kind: 'water',
            places: [{ lat: -33.9, lon: 137.3, size: 11, rotate: -62 }]
        },
        { text: 'QUEENSLAND', kind: 'land', places: [{ lat: -28.8, lon: 150.0, size: 12 }] }
    ],
    terrain(lat, lon) {
        if (lon > 149.4 && lat > -37.6) return 'eucalypt'
        if (lat < -36.4 && lon > 145.6) return lat < -38.2 && lon < 147 ? 'pasture' : 'eucalypt'
        if (lat < -37.4 && lon > 142.3) return lat > -37.9 && lon < 143.4 ? 'pasture' : 'eucalypt'
        if (lon > 147.6 && lat > -36.4) return 'woodland'
        if (lon >= 138.0 && lon < 139.2 && lat < -33.8 && lat > -35.7) return 'mediterranean'
        if (lat > -33.4 && lon < 145.8) return lon < 141 ? 'desert' : 'saltbush'
        if (lat < -36.4 && lon < 142.3) return 'pasture'
        if (lat < -35.8 && lat >= -37.4 && lon >= 141.4 && lon < 143.4) return 'wheat'
        if (lon < 143.4) return 'mallee'
        if (lon < 147.6) return lat > -34.0 ? 'saltbush' : 'grassland'
        return 'woodland'
    }
}

const CANADA_MAP: MapGeography = {
    cities: {
        Haileybury: [47.443, -79.639],
        'Sault Ste. Marie': [46.522, -84.346],
        Cartier: [46.706, -81.554],
        Thessalon: [46.257, -83.554],
        'Blind River': [46.185, -82.957],
        Sudbury: [46.49, -80.99],
        'Québec City': [46.813, -71.208],
        'North Bay': [46.309, -79.461],
        Maniwaki: [46.375, -75.966],
        'Trois-Rivières': [46.343, -72.543],
        Massey: [46.213, -82.074],
        'Saint-Jérôme': [45.78, -74.004],
        Nicolet: [46.225, -72.617],
        Mattawa: [46.317, -78.7],
        Joliette: [46.023, -73.443],
        Britt: [45.783, -80.533],
        Pembroke: [45.826, -77.111],
        'Sorel-Tracy': [46.04, -73.113],
        'Thetford Mines': [46.093, -71.305],
        Montréal: [45.502, -73.567],
        Asbestos: [45.774, -71.944],
        'Parry Sound': [45.347, -80.035],
        Huntsville: [45.326, -79.216],
        "Barry's Bay": [45.488, -77.679],
        Arnprior: [45.435, -76.354],
        Ottawa: [45.421, -75.697],
        'Saint-Jean-sur-Richelieu': [45.307, -73.262],
        Sutton: [45.105, -72.616],
        Sherbrooke: [45.404, -71.893],
        'Owen Sound': [44.567, -80.943],
        Orillia: [44.608, -79.419],
        Bancroft: [45.057, -77.855],
        Cornwall: [45.021, -74.73],
        Barrie: [44.389, -79.69],
        Peterborough: [44.305, -78.319],
        Prescott: [44.712, -75.517],
        Walkerton: [44.13, -81.149],
        Lindsay: [44.356, -78.739],
        Kingston: [44.231, -76.486],
        Orangeville: [43.92, -80.094],
        Belleville: [44.163, -77.383],
        Goderich: [43.743, -81.714],
        Kitchener: [43.452, -80.493],
        Toronto: [43.653, -79.383],
        Hamilton: [43.256, -79.869],
        Sarnia: [42.975, -82.405],
        London: [42.984, -81.246],
        'Niagra Falls': [43.09, -79.085],
        Simcoe: [42.837, -80.304],
        Chatham: [42.405, -82.191],
        'St. Thomas': [42.779, -81.192],
        Windsor: [42.317, -83.036]
    },
    unfitted: [],
    smoothing: 0.3,
    shores: {
        kind: 'real',
        water: [
            // Lake Superior's eastern end.
            [
                [46.48, -84.63],
                [46.5, -84.85],
                [46.62, -85.0],
                [46.77, -84.96],
                [46.7, -85.4],
                [46.65, -86.6],
                [47.6, -86.6],
                [47.6, -84.85],
                [47.0, -84.72],
                [46.85, -84.6],
                [46.68, -84.52],
                [46.53, -84.58]
            ],
            // Lake Huron with Georgian Bay and the North Channel.
            [
                [42.98, -82.42],
                [43.31, -81.76],
                [43.74, -81.72],
                [44.18, -81.64],
                [44.44, -81.39],
                [44.5, -81.37],
                [44.63, -81.27],
                [44.73, -81.27],
                [44.95, -81.4],
                [45.0, -81.38],
                [45.23, -81.73],
                [45.26, -81.66],
                [45.24, -81.29],
                [44.98, -81.25],
                [44.95, -81.03],
                [44.74, -81.14],
                [44.57, -80.94],
                [44.6, -80.59],
                [44.56, -80.45],
                [44.5, -80.22],
                [44.52, -80.0],
                [44.47, -80.05],
                [44.77, -79.93],
                [44.87, -79.82],
                [45.34, -80.04],
                [45.6, -80.38],
                [45.77, -80.55],
                [45.95, -80.9],
                [45.97, -81.51],
                [46.05, -81.7],
                [46.12, -81.73],
                [46.2, -82.0],
                [46.18, -82.3],
                [46.17, -82.55],
                [46.18, -82.96],
                [46.25, -83.55],
                [46.3, -83.79],
                [46.33, -83.93],
                [46.3, -84.1],
                [46.05, -84.0],
                [45.99, -83.9],
                [46.0, -83.4],
                [45.99, -84.36],
                [45.85, -84.73],
                [45.65, -84.47],
                [45.42, -83.82],
                [45.35, -83.48],
                [45.06, -83.43],
                [44.66, -83.3],
                [44.42, -83.33],
                [44.25, -83.5],
                [44.05, -83.7],
                [43.63, -83.85],
                [43.73, -83.45],
                [43.94, -83.27],
                [44.07, -82.97],
                [43.85, -82.65],
                [43.43, -82.54],
                [43.27, -82.53]
            ],
            [
                [42.62, -82.65],
                [42.55, -82.88],
                [42.38, -82.9],
                [42.32, -82.75],
                [42.33, -82.5],
                [42.45, -82.42],
                [42.6, -82.55]
            ], // Lake St. Clair
            // Lake Erie.
            [
                [42.05, -83.12],
                [42.03, -82.74],
                [41.91, -82.51],
                [42.08, -82.45],
                [42.26, -81.92],
                [42.66, -81.21],
                [42.64, -80.8],
                [42.62, -80.45],
                [42.57, -80.38],
                [42.55, -80.05],
                [42.6, -80.25],
                [42.68, -80.33],
                [42.78, -80.2],
                [42.8, -80.05],
                [42.86, -79.58],
                [42.88, -79.25],
                [42.9, -78.93],
                [42.88, -78.88],
                [42.48, -79.33],
                [42.13, -80.08],
                [41.97, -80.55],
                [41.9, -80.8],
                [41.5, -81.7],
                [41.47, -82.18],
                [41.45, -82.7],
                [41.51, -82.94],
                [41.7, -83.45],
                [41.92, -83.38]
            ],
            // Lake Ontario.
            [
                [43.27, -79.87],
                [43.32, -79.8],
                [43.45, -79.67],
                [43.55, -79.6],
                [43.63, -79.38],
                [43.7, -79.2],
                [43.82, -79.05],
                [43.86, -78.85],
                [43.88, -78.68],
                [43.95, -78.29],
                [43.96, -78.17],
                [44.0, -77.73],
                [43.95, -77.35],
                [43.83, -77.15],
                [43.93, -76.85],
                [44.13, -76.7],
                [44.22, -76.48],
                [44.17, -76.35],
                [44.13, -76.33],
                [43.95, -76.12],
                [43.85, -76.2],
                [43.46, -76.51],
                [43.27, -76.97],
                [43.26, -77.6],
                [43.37, -77.95],
                [43.34, -78.72],
                [43.26, -79.07],
                [43.2, -79.25],
                [43.2, -79.56],
                [43.24, -79.75]
            ],
            [
                [46.32, -80.2],
                [46.35, -79.95],
                [46.3, -79.55],
                [46.22, -79.45],
                [46.15, -79.7],
                [46.1, -80.0],
                [46.2, -80.2]
            ], // Lake Nipissing
            [
                [44.6, -79.42],
                [44.45, -79.2],
                [44.3, -79.25],
                [44.2, -79.45],
                [44.25, -79.55],
                [44.38, -79.67],
                [44.42, -79.6],
                [44.5, -79.55]
            ], // Lake Simcoe
            [
                [45.05, -73.35],
                [44.8, -73.32],
                [44.5, -73.33],
                [44.2, -73.4],
                [43.9, -73.42],
                [43.6, -73.43],
                [43.6, -73.37],
                [44.0, -73.33],
                [44.5, -73.22],
                [44.8, -73.15],
                [45.02, -73.12]
            ] // Lake Champlain
        ],
        islands: [
            [
                [45.73, -81.7],
                [45.62, -82.0],
                [45.65, -82.5],
                [45.75, -82.9],
                [45.83, -83.2],
                [45.95, -83.1],
                [45.98, -82.6],
                [46.0, -82.0],
                [45.97, -81.75]
            ] // Manitoulin
        ]
    },
    names: [
        { text: 'Lake Huron', kind: 'water', places: [{ lat: 44.4, lon: -82.35, size: 16 }] },
        {
            text: 'Georgian Bay',
            kind: 'water',
            places: [{ lat: 45.25, lon: -80.75, size: 13, rotate: -35 }]
        },
        { text: 'Lake Erie', kind: 'water', places: [{ lat: 42.15, lon: -81.3, size: 15 }] },
        { text: 'Lake Ontario', kind: 'water', places: [{ lat: 43.62, lon: -77.9, size: 15 }] },
        { text: 'UNITED STATES', kind: 'land', places: [{ lat: 42.9, lon: -75.9, size: 14 }] }
    ],
    terrain(lat, lon) {
        const shield =
            lon < -76.2 ? lat > 44.75 + (lon + 79.5) * 0.06 : lat > 45.95 + (lon + 76) * 0.02
        if (shield) return lat > 46.2 && lon < -79 ? 'boreal' : 'mixedwood'
        if (lon > -72.8 && lat < 46.2) return 'mixedwood'
        if (lat < 42.9 && lon < -79) return 'carolinian'
        if (lon > -76.5) return 'lowland'
        return 'farmland'
    }
}

const FRANCE: MapGeography = {
    cities: {
        Dunkerque: [51.034, 2.377],
        Lille: [50.629, 3.057],
        Valenciennes: [50.358, 3.523],
        Dieppe: [49.923, 1.078],
        Cherbourg: [49.639, -1.616],
        'Le Havre': [49.494, 0.108],
        Amiens: [49.894, 2.296],
        Sedan: [49.702, 4.94],
        Caen: [49.183, -0.371],
        Rouen: [49.443, 1.099],
        Reims: [49.258, 4.032],
        Metz: [49.12, 6.176],
        'St. Lo': [49.116, -1.091],
        Brest: [48.39, -4.486],
        Nancy: [48.692, 6.184],
        Strasbourg: [48.573, 7.752],
        Rennes: [48.117, -1.678],
        Paris: [48.857, 2.352],
        Troyes: [48.297, 4.074],
        'Le Mans': [48.006, 0.199],
        Lorient: [47.748, -3.37],
        Chaumont: [48.111, 5.139],
        Laroche: [47.965, 3.518],
        'St. Nazaire': [47.273, -2.214],
        Nantes: [47.218, -1.554],
        Tours: [47.394, 0.685],
        Orleans: [47.903, 1.909],
        Basel: [47.56, 7.589],
        Besancon: [47.238, 6.024],
        Dijon: [47.322, 5.041],
        Chateauroux: [46.811, 1.691],
        Poitiers: [46.58, 0.34],
        'La Rochelle': [46.16, -1.151],
        Macon: [46.307, 4.828],
        Geneve: [46.204, 6.143],
        Vichy: [46.128, 3.426],
        Culot: [45.847, 5.785],
        Limonges: [45.834, 1.262],
        Angouleme: [45.649, 0.156],
        'Clemont-Ferrand': [45.778, 3.087],
        Lyon: [45.764, 4.836],
        Perigueux: [45.184, 0.721],
        Bordeaux: [44.838, -0.579],
        Valence: [44.933, 4.892],
        Morcenx: [44.035, -0.912],
        Capdenac: [44.576, 2.08],
        Montauban: [44.018, 1.355],
        Toulouse: [43.605, 1.444],
        Nimes: [43.837, 4.36],
        Nice: [43.71, 7.262],
        Narbonne: [43.184, 3.004],
        Marseille: [43.297, 5.381]
    },
    unfitted: [],
    smoothing: 0.4,
    shores: {
        kind: 'real',
        water: [
            // North Sea, Channel, Atlantic and the Bay of Biscay, with Britain's south coast as the Channel's far shore.
            [
                [51.1, 2.55],
                [51.23, 2.92],
                [51.33, 3.2],
                [51.45, 3.6],
                [51.7, 4.0],
                [53.0, 4.5],
                [53.0, 1.75],
                [52.48, 1.75],
                [52.08, 1.57],
                [51.95, 1.28],
                [51.79, 1.15],
                [51.6, 0.95],
                [51.53, 0.71],
                [51.48, 0.5],
                [51.44, 0.76],
                [51.36, 1.03],
                [51.39, 1.38],
                [51.38, 1.45],
                [51.33, 1.42],
                [51.22, 1.4],
                [51.14, 1.37],
                [51.12, 1.31],
                [51.08, 1.17],
                [50.91, 0.97],
                [50.94, 0.77],
                [50.85, 0.58],
                [50.77, 0.29],
                [50.73, 0.24],
                [50.79, 0.05],
                [50.82, -0.14],
                [50.81, -0.37],
                [50.78, -0.68],
                [50.72, -0.79],
                [50.78, -1.09],
                [50.75, -1.53],
                [50.71, -1.75],
                [50.72, -1.88],
                [50.69, -1.95],
                [50.61, -1.95],
                [50.57, -2.06],
                [50.61, -2.45],
                [50.51, -2.46],
                [50.71, -2.76],
                [50.72, -2.94],
                [50.68, -3.24],
                [50.61, -3.41],
                [50.55, -3.5],
                [50.46, -3.53],
                [50.4, -3.48],
                [50.34, -3.58],
                [50.22, -3.64],
                [50.21, -3.79],
                [50.34, -4.14],
                [50.31, -4.22],
                [50.35, -4.45],
                [50.33, -4.64],
                [50.22, -4.8],
                [50.15, -5.05],
                [49.96, -5.2],
                [50.08, -5.32],
                [50.12, -5.54],
                [50.07, -5.72],
                [50.3, -5.6],
                [50.5, -8],
                [42.0, -10],
                [43.0, -9.3],
                [43.37, -8.4],
                [43.54, -7.04],
                [43.55, -5.66],
                [43.47, -3.8],
                [43.33, -3.03],
                [43.32, -1.98],
                [43.37, -1.78],
                [43.39, -1.66],
                [43.48, -1.56],
                [43.53, -1.52],
                [43.64, -1.45],
                [43.79, -1.4],
                [44.21, -1.3],
                [44.44, -1.25],
                [44.58, -1.2],
                [44.66, -1.17],
                [44.74, -1.1],
                [44.77, -1.14],
                [44.7, -1.24],
                [44.62, -1.25],
                [45.0, -1.2],
                [45.2, -1.17],
                [45.58, -1.07],
                [45.45, -0.98],
                [45.2, -0.75],
                [45.13, -0.66],
                [45.48, -0.8],
                [45.62, -1.03],
                [45.77, -1.14],
                [45.95, -1.1],
                [46.16, -1.15],
                [46.33, -1.3],
                [46.34, -1.43],
                [46.5, -1.79],
                [46.7, -1.95],
                [46.83, -2.13],
                [46.95, -2.2],
                [47.0, -2.0],
                [47.12, -2.1],
                [47.25, -2.17],
                [47.25, -2.0],
                [47.27, -2.2],
                [47.29, -2.55],
                [47.38, -2.54],
                [47.5, -2.5],
                [47.58, -2.75],
                [47.55, -2.95],
                [47.48, -3.12],
                [47.6, -3.15],
                [47.73, -3.37],
                [47.87, -3.92],
                [47.87, -4.11],
                [47.8, -4.37],
                [48.02, -4.54],
                [48.04, -4.74],
                [48.1, -4.33],
                [48.18, -4.55],
                [48.25, -4.62],
                [48.33, -4.6],
                [48.3, -4.3],
                [48.38, -4.49],
                [48.33, -4.77],
                [48.36, -4.78],
                [48.6, -4.56],
                [48.67, -4.32],
                [48.73, -3.98],
                [48.65, -3.85],
                [48.69, -3.64],
                [48.73, -3.46],
                [48.82, -3.44],
                [48.79, -3.23],
                [48.78, -3.04],
                [48.65, -2.83],
                [48.53, -2.75],
                [48.63, -2.47],
                [48.68, -2.32],
                [48.64, -2.25],
                [48.65, -2.03],
                [48.68, -1.85],
                [48.63, -1.51],
                [48.84, -1.6],
                [49.05, -1.6],
                [49.33, -1.7],
                [49.37, -1.79],
                [49.53, -1.88],
                [49.72, -1.94],
                [49.65, -1.62],
                [49.67, -1.26],
                [49.59, -1.27],
                [49.41, -1.18],
                [49.32, -1.1],
                [49.39, -1.05],
                [49.34, -0.62],
                [49.28, -0.25],
                [49.29, -0.12],
                [49.36, 0.07],
                [49.42, 0.23],
                [49.45, 0.35],
                [49.49, 0.1],
                [49.51, 0.07],
                [49.71, 0.2],
                [49.76, 0.37],
                [49.87, 0.71],
                [49.93, 1.08],
                [50.06, 1.37],
                [50.22, 1.63],
                [50.4, 1.56],
                [50.52, 1.58],
                [50.73, 1.6],
                [50.87, 1.58],
                [50.95, 1.85],
                [51.0, 2.12],
                [51.05, 2.37]
            ],
            // The Mediterranean.
            [
                [41.0, 1.0],
                [41.38, 2.18],
                [41.7, 2.8],
                [41.85, 3.13],
                [42.32, 3.32],
                [42.44, 3.17],
                [42.53, 3.08],
                [42.55, 3.05],
                [42.7, 3.04],
                [42.91, 3.05],
                [43.02, 3.06],
                [43.1, 3.1],
                [43.17, 3.18],
                [43.25, 3.29],
                [43.28, 3.51],
                [43.4, 3.7],
                [43.53, 3.93],
                [43.56, 4.08],
                [43.53, 4.14],
                [43.45, 4.43],
                [43.38, 4.58],
                [43.39, 4.82],
                [43.42, 4.95],
                [43.33, 5.15],
                [43.3, 5.36],
                [43.21, 5.54],
                [43.17, 5.6],
                [43.13, 5.75],
                [43.05, 5.86],
                [43.1, 5.93],
                [43.03, 6.13],
                [43.1, 6.2],
                [43.13, 6.37],
                [43.17, 6.53],
                [43.27, 6.64],
                [43.3, 6.64],
                [43.42, 6.77],
                [43.5, 6.94],
                [43.55, 7.02],
                [43.56, 7.13],
                [43.69, 7.27],
                [43.7, 7.31],
                [43.73, 7.42],
                [43.77, 7.5],
                [43.79, 7.6],
                [43.81, 7.78],
                [43.88, 8.03],
                [44.0, 8.17],
                [44.05, 8.22],
                [44.3, 8.48],
                [44.41, 8.93],
                [44.1, 9.8],
                [43.5, 10.3],
                [40, 10],
                [40, 1]
            ],
            [
                [43.55, 5.05],
                [43.52, 5.22],
                [43.43, 5.2],
                [43.42, 5.05]
            ], // Étang de Berre
            [
                [46.2, 6.15],
                [46.38, 6.24],
                [46.46, 6.34],
                [46.51, 6.63],
                [46.46, 6.84],
                [46.43, 6.91],
                [46.4, 6.93],
                [46.39, 6.8],
                [46.4, 6.59],
                [46.37, 6.48],
                [46.37, 6.33],
                [46.3, 6.24]
            ], // Lac Léman
            [
                [47.0, 6.95],
                [46.9, 6.85],
                [46.78, 6.64],
                [46.82, 6.6],
                [46.95, 6.82],
                [47.03, 7.03]
            ], // Lac de Neuchâtel
            [
                [45.8, 5.86],
                [45.75, 5.89],
                [45.65, 5.88],
                [45.65, 5.85],
                [45.73, 5.84]
            ] // Lac du Bourget
        ],
        islands: [
            [
                [50.77, -1.3],
                [50.7, -1.07],
                [50.59, -1.2],
                [50.57, -1.3],
                [50.66, -1.55],
                [50.7, -1.53]
            ], // Isle of Wight
            [
                [49.26, -2.25],
                [49.25, -2.02],
                [49.17, -2.02],
                [49.18, -2.24]
            ], // Jersey
            [
                [49.5, -2.68],
                [49.5, -2.5],
                [49.42, -2.53],
                [49.42, -2.67]
            ], // Guernsey
            [
                [46.05, -1.42],
                [46.0, -1.25],
                [45.82, -1.18],
                [45.8, -1.3]
            ], // Oléron
            [
                [46.25, -1.56],
                [46.22, -1.3],
                [46.15, -1.32],
                [46.2, -1.55]
            ], // Ré
            [
                [43.0, 9.4],
                [42.7, 9.45],
                [42.3, 9.55],
                [42.0, 9.4],
                [41.4, 9.2],
                [41.6, 8.8],
                [42.1, 8.65],
                [42.5, 8.6],
                [42.7, 9.1],
                [42.95, 9.35]
            ] // Corsica
        ]
    },
    names: [
        { text: 'La Manche', kind: 'water', places: [{ lat: 50.0, lon: -2.6, size: 15 }] },
        {
            text: 'Atlantic Ocean',
            kind: 'water',
            places: [{ lat: 46.2, lon: -3.7, size: 17, rotate: -90 }]
        },
        { text: 'Bay of Biscay', kind: 'water', places: [{ lat: 44.6, lon: -2.4, size: 14 }] },
        {
            text: 'Mediterranean Sea',
            kind: 'water',
            places: [
                { lat: 42.85, lon: 5.4, size: 15 },
                { lat: 42.8, lon: 5.4, size: 15 }
            ]
        },
        { text: 'ENGLAND', kind: 'land', places: [{ lat: 51.15, lon: -1.2, size: 13 }] },
        { text: 'BELGIUM', kind: 'land', places: [{ lat: 50.55, lon: 4.5, size: 12 }] },
        {
            text: 'GERMANY',
            kind: 'land',
            places: [
                { lat: 49.3, lon: 8.1, size: 12, rotate: -90 },
                { lat: 49.3, lon: 8.15, size: 12, rotate: -90 }
            ]
        },
        {
            text: 'SWITZERLAND',
            kind: 'land',
            places: [
                { lat: 46.85, lon: 7.9, size: 12 },
                { lat: 46.75, lon: 8.15, size: 11, rotate: -90 },
                { lat: 46.6, lon: 7.6, size: 11 }
            ]
        },
        { text: 'ITALY', kind: 'land', places: [{ lat: 45.1, lon: 7.9, size: 12 }] },
        { text: 'SPAIN', kind: 'land', places: [{ lat: 42.75, lon: -0.6, size: 13 }] }
    ],
    terrain(lat, lon) {
        if (lat < 44.2 && lon > 3.0) return 'maquis'
        if (lat < 44.7 && lon > 4.6 && lon < 5.6) return 'maquis'
        if (lon > 5.6 && lat < 47.6 && lat > 43.9) return 'montane'
        if (lon > 6.6 && lat >= 47.6 && lat < 49.1) return 'forest'
        if (lat > 43.6 && lat < 44.8 && lon > -1.45 && lon < -0.2) return 'pine'
        if (lat > 44.3 && lat < 46.3 && lon > 1.9 && lon < 4.3) return 'upland'
        if (lon < -0.6 && lat > 47.2) return 'bocage'
        if (lat > 48.4 && lon < 1.3 && lat < 49.9) return 'bocage'
        if (lat > 47.6 && lat < 50.4 && lon > 0.8 && lon < 4.9) return 'wheat'
        if (lat >= 50.4) return 'farmland'
        if (lat > 46.3 && lat < 48.2 && lon >= 3.5 && lon < 5.6) return 'vine'
        if (lat > 46.7 && lat < 47.8) return 'farmland'
        if (lat > 48.2 && lon > 4.9) return 'mixed'
        return 'southwest'
    }
}

const GERMANY: MapGeography = {
    cities: {
        Flensburg: [54.784, 9.436],
        Kiel: [54.323, 10.123],
        Stralsund: [54.309, 13.082],
        Rostock: [54.092, 12.099],
        Greifswald: [54.096, 13.388],
        Lübeck: [53.866, 10.687],
        Hamburg: [53.551, 9.994],
        Bremerhaven: [53.54, 8.581],
        Schwerin: [53.636, 11.401],
        Bremen: [53.079, 8.802],
        Neubrandenburg: [53.557, 13.261],
        Oldenburg: [53.144, 8.214],
        Hannover: [52.376, 9.732],
        Wolfsburg: [52.423, 10.787],
        Berlin: [52.52, 13.405],
        Osnabrück: [52.279, 8.047],
        Potsdam: [52.391, 13.064],
        Bielefeld: [52.03, 8.532],
        Braunschweig: [52.269, 10.521],
        Münster: [51.961, 7.626],
        Magdeburg: [52.121, 11.628],
        Göttingen: [51.541, 9.916],
        Dessau: [51.835, 12.246],
        Essen: [51.456, 7.012],
        Kottbus: [51.756, 14.333],
        Halle: [51.483, 11.97],
        Düsseldorf: [51.227, 6.774],
        Kassel: [51.312, 9.48],
        Leipzig: [51.34, 12.375],
        Erfurt: [50.978, 11.029],
        Dresden: [51.05, 13.738],
        Aachen: [50.776, 6.084],
        Köln: [50.938, 6.96],
        Jena: [50.927, 11.589],
        Chemnitz: [50.833, 12.925],
        Koblenz: [50.356, 7.594],
        Frankfurt: [50.11, 8.682],
        Trier: [49.75, 6.637],
        Mainz: [49.993, 8.247],
        Würzburg: [49.792, 9.954],
        Kaiserslautern: [49.444, 7.769],
        Heidelberg: [49.399, 8.672],
        Nürnberg: [49.454, 11.077],
        Saarbrücken: [49.24, 6.997],
        Heilbronn: [49.142, 9.219],
        Karlsruhe: [49.007, 8.404],
        Regensburg: [49.013, 12.102],
        Stuttgart: [48.776, 9.183],
        Ulm: [48.401, 9.988],
        Augsburg: [48.371, 10.898],
        Freiburg: [47.999, 7.842],
        München: [48.137, 11.576]
    },
    unfitted: [],
    smoothing: 0.4,
    shores: {
        kind: 'real',
        water: [
            // North Sea with the Wadden Sea, the Elbe and Weser mouths and Jade Bight.
            [
                [52.0, 3.0],
                [52.0, 4.0],
                [52.96, 4.76],
                [53.17, 5.42],
                [53.41, 6.2],
                [53.33, 6.93],
                [53.25, 7.15],
                [53.35, 7.2],
                [53.5, 7.1],
                [53.62, 7.15],
                [53.7, 7.7],
                [53.71, 7.82],
                [53.7, 8.02],
                [53.52, 8.13],
                [53.4, 8.1],
                [53.45, 8.2],
                [53.53, 8.25],
                [53.65, 8.35],
                [53.53, 8.54],
                [53.55, 8.58],
                [53.69, 8.55],
                [53.87, 8.7],
                [53.82, 8.9],
                [53.85, 9.1],
                [53.79, 9.42],
                [53.9, 9.14],
                [54.03, 8.88],
                [54.13, 8.86],
                [54.1, 8.98],
                [54.32, 8.95],
                [54.31, 8.62],
                [54.37, 8.64],
                [54.48, 9.05],
                [54.5, 8.85],
                [54.73, 8.69],
                [54.8, 8.68],
                [54.96, 8.68],
                [55.33, 8.66],
                [55.47, 8.43],
                [56.0, 8.1],
                [56.0, 3.0]
            ],
            // The Baltic: Flensburg, Kiel and Lübeck bays, Wismar bay, Pomeranian bay and the Szczecin lagoon.
            [
                [56.5, 10.3],
                [55.5, 9.65],
                [55.25, 9.55],
                [55.04, 9.45],
                [54.84, 9.42],
                [54.79, 9.43],
                [54.83, 9.55],
                [54.75, 9.85],
                [54.67, 10.03],
                [54.47, 9.84],
                [54.45, 10.1],
                [54.39, 10.18],
                [54.32, 10.14],
                [54.41, 10.22],
                [54.42, 10.38],
                [54.32, 10.67],
                [54.37, 11.0],
                [54.37, 11.08],
                [54.15, 10.95],
                [54.1, 10.81],
                [53.99, 10.78],
                [53.96, 10.87],
                [53.94, 10.95],
                [53.99, 11.2],
                [53.9, 11.45],
                [54.11, 11.62],
                [54.15, 11.75],
                [54.18, 12.08],
                [54.25, 12.24],
                [54.37, 12.43],
                [54.47, 12.5],
                [54.44, 12.7],
                [54.43, 13.03],
                [54.31, 13.09],
                [54.18, 13.25],
                [54.1, 13.45],
                [54.13, 13.6],
                [54.0, 13.8],
                [53.85, 13.85],
                [53.74, 14.05],
                [53.65, 14.5],
                [53.55, 14.57],
                [53.85, 14.3],
                [53.91, 14.25],
                [53.93, 14.45],
                [54.03, 14.77],
                [54.18, 15.58],
                [54.6, 17.0],
                [55.6, 17.0],
                [55.4, 14.3],
                [55.35, 13.15],
                [55.6, 12.95],
                [56.5, 12.6]
            ],
            [
                [47.8, 9.07],
                [47.76, 9.16],
                [47.66, 9.48],
                [47.55, 9.68],
                [47.49, 9.74],
                [47.47, 9.6],
                [47.56, 9.38],
                [47.65, 9.18],
                [47.7, 8.98],
                [47.74, 8.97],
                [47.76, 9.02]
            ], // Bodensee
            [
                [53.53, 12.62],
                [53.5, 12.76],
                [53.37, 12.75],
                [53.35, 12.62],
                [53.45, 12.6]
            ], // Müritz
            [
                [53.75, 11.45],
                [53.7, 11.5],
                [53.6, 11.45],
                [53.6, 11.4],
                [53.7, 11.4]
            ], // Schweriner See
            [
                [47.92, 12.42],
                [47.88, 12.5],
                [47.84, 12.42],
                [47.87, 12.35]
            ], // Chiemsee
            [
                [48.0, 11.33],
                [47.83, 11.37],
                [47.83, 11.3],
                [48.0, 11.28]
            ], // Starnberger See
            [
                [48.07, 11.12],
                [47.95, 11.15],
                [47.92, 11.1],
                [48.05, 11.07]
            ] // Ammersee
        ],
        islands: [
            [
                [55.1, 9.75],
                [55.5, 9.7],
                [55.6, 10.4],
                [55.45, 10.85],
                [55.05, 10.65],
                [55.0, 10.2]
            ], // Funen
            [
                [55.2, 11.2],
                [55.6, 10.95],
                [56.1, 11.8],
                [56.0, 12.6],
                [55.6, 12.6],
                [55.25, 12.4],
                [55.05, 12.0]
            ], // Zealand
            [
                [54.82, 10.95],
                [54.92, 11.4],
                [54.75, 11.85],
                [54.63, 11.55],
                [54.66, 11.1]
            ], // Lolland
            [
                [54.97, 11.85],
                [54.85, 12.15],
                [54.56, 11.95],
                [54.68, 11.75]
            ], // Falster
            [
                [55.05, 12.15],
                [55.03, 12.55],
                [54.95, 12.5],
                [54.96, 12.2]
            ], // Møn
            [
                [55.1, 10.75],
                [54.95, 10.95],
                [54.73, 10.75],
                [54.95, 10.65]
            ], // Langeland
            [
                [55.15, 9.6],
                [55.1, 10.05],
                [54.9, 9.95],
                [54.88, 9.65]
            ], // Als
            [
                [54.53, 11.0],
                [54.5, 11.32],
                [54.4, 11.25],
                [54.42, 11.02]
            ], // Fehmarn
            [
                [54.68, 13.4],
                [54.6, 13.65],
                [54.4, 13.7],
                [54.25, 13.55],
                [54.18, 13.4],
                [54.25, 13.15],
                [54.42, 13.1],
                [54.58, 13.12]
            ], // Rügen
            [
                [54.16, 13.77],
                [54.05, 14.0],
                [53.93, 14.25],
                [53.85, 14.0],
                [54.0, 13.85]
            ], // Usedom
            [
                [55.3, 14.75],
                [55.2, 15.15],
                [55.0, 15.1],
                [55.05, 14.7]
            ], // Bornholm
            [
                [55.05, 8.28],
                [55.0, 8.45],
                [54.75, 8.33],
                [54.78, 8.28]
            ], // Sylt
            [
                [54.74, 8.43],
                [54.72, 8.6],
                [54.68, 8.55],
                [54.69, 8.43]
            ], // Föhr
            [
                [53.72, 7.1],
                [53.71, 7.3],
                [53.69, 7.3],
                [53.7, 7.1]
            ], // Norderney
            [
                [53.62, 6.65],
                [53.6, 6.76],
                [53.56, 6.72],
                [53.57, 6.62]
            ] // Borkum
        ]
    },
    names: [
        {
            text: 'North Sea',
            kind: 'water',
            places: [
                { lat: 54.35, lon: 7.7, size: 16 },
                { lat: 54.25, lon: 7.7, size: 16 }
            ]
        },
        { text: 'Baltic Sea', kind: 'water', places: [{ lat: 54.65, lon: 12.3, size: 16 }] },
        { text: 'DENMARK', kind: 'land', places: [{ lat: 55.0, lon: 9.0, size: 12 }] },
        {
            text: 'NETHERLANDS',
            kind: 'land',
            places: [{ lat: 52.45, lon: 6.25, size: 12, rotate: -90 }]
        },
        {
            text: 'BELGIUM',
            kind: 'land',
            places: [{ lat: 50.45, lon: 5.7, size: 12, rotate: -90 }]
        },
        { text: 'FRANCE', kind: 'land', places: [{ lat: 48.6, lon: 7.15, size: 12, rotate: -90 }] },
        {
            text: 'SWITZERLAND',
            kind: 'land',
            places: [
                { lat: 47.45, lon: 8.4, size: 12 },
                { lat: 47.3, lon: 7.6, size: 11 }
            ]
        },
        {
            text: 'AUSTRIA',
            kind: 'land',
            places: [
                { lat: 47.55, lon: 12.6, size: 12 },
                { lat: 47.75, lon: 13.3, size: 12, rotate: -90 }
            ]
        },
        {
            text: 'CZECHIA',
            kind: 'land',
            places: [
                { lat: 49.9, lon: 13.7, size: 12 },
                { lat: 50.1, lon: 14.3, size: 12, rotate: -90 },
                { lat: 49.6, lon: 13.4, size: 12 }
            ]
        },
        { text: 'POLAND', kind: 'land', places: [{ lat: 52.4, lon: 15.0, size: 12, rotate: -90 }] }
    ],
    terrain(lat, lon) {
        if (lat > 53.3 && lon < 9.6) return 'marsh'
        if (lat > 52.8 && lat <= 53.4 && lon >= 9.6 && lon < 10.7) return 'heath'
        if (lat > 51.7 && lat < 53.2 && lon > 12.4) return 'pine'
        if (lat >= 52.3) return 'farmland'
        if (lat > 51.6 && lat < 51.95 && lon > 10.2 && lon < 11.2) return 'forest'
        if (lat > 51.85 && lon > 11.0 && lon < 11.8) return 'loess'
        if (lat > 50.95 && lat < 51.75 && lon > 11.5 && lon < 13.5) return 'loess'
        if (lat > 50.7 && lat < 51.75 && lon < 7.6) return 'lowland'
        if (lat > 49.6 && lat < 51.4 && lon < 8.6) return 'forest'
        if (lat > 50.3 && lat < 50.85 && lon > 10.3 && lon < 11.6) return 'forest'
        if (lat > 50.3 && lat < 50.8 && lon > 12.0 && lon < 14.3) return 'forest'
        if (lat > 48.4 && lat < 49.6 && lon > 12.1) return 'forest'
        if (lat > 47.6 && lat < 48.9 && lon > 7.8 && lon < 8.5) return 'forest'
        if (lon >= 7.5 && lon < 8.7 && lat > 47.8 && lat < 49.95) return 'rhine'
        if (lat < 47.7) return 'montane'
        if (lat < 48.4 && lon > 9.6) return 'alpine'
        if (lat > 48.1 && lat < 48.9 && lon > 8.7 && lon < 10.5) return 'jura'
        return 'mixed'
    }
}

export const GEOGRAPHY: Readonly<Record<MapId, MapGeography>> = {
    'map.usa': USA,
    'map.au': AUSTRALIA,
    'map.ca': CANADA_MAP,
    'map.fr': FRANCE,
    'map.de': GERMANY
}
