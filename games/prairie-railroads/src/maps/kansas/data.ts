import {
    CityKind,
    type CityDefinition,
    type GrowthChartRow,
    type LinkDefinition,
    type WesternBuildBoxDefinition
} from '../types.js'

// Every place on the board. Rows and columns are the board's own grid, as its growth chart
// prints them; the start cities stand in a column east of it.
export const CITIES: readonly CityDefinition[] = [
    {
        id: 'st-francis',
        name: 'St. Francis',
        kind: CityKind.Town,
        position: { row: 'A', column: 1, offset: { x: 0.018, y: -0.178 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'atwood',
        name: 'Atwood',
        kind: CityKind.Town,
        position: { row: 'A', column: 2, offset: { x: -0.109, y: 0.071 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'oberlin',
        name: 'Oberlin',
        kind: CityKind.Town,
        position: { row: 'A', column: 3, offset: { x: -0.331, y: 0.204 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'norton',
        name: 'Norton',
        kind: CityKind.City,
        position: { row: 'A', column: 3, offset: { x: 0.34, y: 0.134 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'smith-center',
        name: 'Smith Center',
        kind: CityKind.Town,
        position: { row: 'A', column: 5, offset: { x: -0.037, y: -0.243 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'mankato',
        name: 'Mankato',
        kind: CityKind.Town,
        position: { row: 'A', column: 5, offset: { x: 0.242, y: 0.078 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'cuba',
        name: 'Cuba',
        kind: CityKind.Town,
        position: { row: 'A', column: 6, offset: { x: 0.099, y: -0.07 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'marysville',
        name: 'Marysville',
        kind: CityKind.City,
        position: { row: 'A', column: 7, offset: { x: -0.107, y: 0.068 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'whiting',
        name: 'Whiting',
        kind: CityKind.Town,
        position: { row: 'A', column: 8, offset: { x: 0.282, y: 0.193 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'goodland',
        name: 'Goodland',
        kind: CityKind.City,
        position: { row: 'B', column: 1, offset: { x: 0.221, y: 0.104 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'colby',
        name: 'Colby',
        kind: CityKind.City,
        position: { row: 'B', column: 2, offset: { x: 0.117, y: -0.153 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'hill-city',
        name: 'Hill City',
        kind: CityKind.Town,
        position: { row: 'B', column: 3, offset: { x: 0.43, y: 0.08 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'osborne',
        name: 'Osborne',
        kind: CityKind.Town,
        position: { row: 'B', column: 5, offset: { x: -0.069, y: -0.159 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'beloit',
        name: 'Beloit',
        kind: CityKind.City,
        position: { row: 'B', column: 5, offset: { x: 0.386, y: 0.39 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'concordia',
        name: 'Concordia',
        kind: CityKind.City,
        position: { row: 'B', column: 6, offset: { x: -0.165, y: -0.274 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'clay-center',
        name: 'Clay Center',
        kind: CityKind.City,
        position: { row: 'B', column: 7, offset: { x: -0.348, y: -0.121 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'manhattan',
        name: 'Manhattan',
        kind: CityKind.City,
        position: { row: 'B', column: 7, offset: { x: 0.427, y: -0.102 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'duluth',
        name: 'Duluth',
        kind: CityKind.Town,
        position: { row: 'B', column: 8, offset: { x: 0.078, y: -0.022 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'sharon-springs',
        name: 'Sharon Springs',
        kind: CityKind.Town,
        position: { row: 'C', column: 1, offset: { x: -0.07, y: -0.137 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'oakley',
        name: 'Oakley',
        kind: CityKind.Town,
        position: { row: 'C', column: 2, offset: { x: 0.073, y: 0.117 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'wakeeney',
        name: 'Wakeeney',
        kind: CityKind.Town,
        position: { row: 'C', column: 3, offset: { x: 0.113, y: 0.055 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'russell',
        name: 'Russell',
        kind: CityKind.City,
        position: { row: 'C', column: 4, offset: { x: -0.088, y: 0.258 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'lincoln',
        name: 'Lincoln',
        kind: CityKind.Town,
        position: { row: 'C', column: 5, offset: { x: -0.391, y: -0.017 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'ellsworth',
        name: 'Ellsworth',
        kind: CityKind.Town,
        position: { row: 'C', column: 5, offset: { x: 0.239, y: 0.44 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'salina',
        name: 'Salina',
        kind: CityKind.City,
        position: { row: 'C', column: 6, offset: { x: 0.057, y: 0 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'abilene',
        name: 'Abilene',
        kind: CityKind.City,
        position: { row: 'C', column: 7, offset: { x: -0.087, y: -0.253 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'junction-city',
        name: 'Junction City',
        kind: CityKind.City,
        position: { row: 'C', column: 7, offset: { x: 0.277, y: -0.061 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'lawrence',
        name: 'Lawrence',
        kind: CityKind.City,
        position: { row: 'C', column: 9, offset: { x: 0.119, y: -0.174 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'tribune',
        name: 'Tribune',
        kind: CityKind.Town,
        position: { row: 'D', column: 1, offset: { x: -0.247, y: -0.119 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'scott-city',
        name: 'Scott City',
        kind: CityKind.City,
        position: { row: 'D', column: 2, offset: { x: 0.025, y: 0.142 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'ransom',
        name: 'Ransom',
        kind: CityKind.Town,
        position: { row: 'D', column: 3, offset: { x: 0.23, y: -0.283 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'ness-city',
        name: 'Ness City',
        kind: CityKind.Town,
        position: { row: 'D', column: 3, offset: { x: -0.254, y: 0.281 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'great-bend',
        name: 'Great Bend',
        kind: CityKind.City,
        position: { row: 'D', column: 5, offset: { x: -0.146, y: 0.137 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'lyons',
        name: 'Lyons',
        kind: CityKind.City,
        position: { row: 'D', column: 5, offset: { x: -0.428, y: -0.206 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'mcpherson',
        name: 'McPherson',
        kind: CityKind.City,
        position: { row: 'D', column: 6, offset: { x: 0.027, y: -0.213 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'herrington',
        name: 'Herrington',
        kind: CityKind.City,
        position: { row: 'D', column: 7, offset: { x: -0.288, y: -0.44 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'council-grove',
        name: 'Council Grove',
        kind: CityKind.Town,
        position: { row: 'D', column: 7, offset: { x: 0.083, y: -0.238 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'marion',
        name: 'Marion',
        kind: CityKind.Town,
        position: { row: 'D', column: 7, offset: { x: -0.46, y: 0.371 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'cottonwood-falls',
        name: 'Cottonwood Falls',
        kind: CityKind.Town,
        position: { row: 'D', column: 7, offset: { x: 0.46, y: 0.44 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'emporia',
        name: 'Emporia',
        kind: CityKind.City,
        position: { row: 'D', column: 8, offset: { x: -0.065, y: 0.065 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'ottawa',
        name: 'Ottawa',
        kind: CityKind.City,
        position: { row: 'D', column: 9, offset: { x: -0.148, y: -0.423 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'garnett',
        name: 'Garnett',
        kind: CityKind.Town,
        position: { row: 'D', column: 9, offset: { x: 0.313, y: 0.23 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'syracuse',
        name: 'Syracuse',
        kind: CityKind.Town,
        position: { row: 'E', column: 1, offset: { x: 0.166, y: 0.147 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'garden-city',
        name: 'Garden City',
        kind: CityKind.City,
        position: { row: 'E', column: 2, offset: { x: 0.247, y: 0.182 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'jobu',
        name: 'Jobu',
        kind: CityKind.Town,
        position: { row: 'E', column: 3, offset: { x: -0.023, y: 0.01 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'larned',
        name: 'Larned',
        kind: CityKind.City,
        position: { row: 'E', column: 4, offset: { x: -0.244, y: -0.361 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'kinsley',
        name: 'Kinsley',
        kind: CityKind.Town,
        position: { row: 'E', column: 4, offset: { x: 0.119, y: 0.242 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'hutchinson',
        name: 'Hutchinson',
        kind: CityKind.City,
        position: { row: 'E', column: 6, offset: { x: -0.44, y: 0.13 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'newton',
        name: 'Newton',
        kind: CityKind.City,
        position: { row: 'E', column: 6, offset: { x: 0.224, y: 0.014 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'burlington',
        name: 'Burlington',
        kind: CityKind.Town,
        position: { row: 'E', column: 8, offset: { x: 0.427, y: 0.03 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'iola',
        name: 'Iola',
        kind: CityKind.City,
        position: { row: 'E', column: 9, offset: { x: 0.278, y: -0.02 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'johnson',
        name: 'Johnson',
        kind: CityKind.Town,
        position: { row: 'F', column: 1, offset: { x: -0.104, y: -0.177 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'santana',
        name: 'Santana',
        kind: CityKind.Town,
        position: { row: 'F', column: 2, offset: { x: -0.295, y: 0.089 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'dodge-city',
        name: 'Dodge City',
        kind: CityKind.City,
        position: { row: 'F', column: 3, offset: { x: 0.093, y: -0.411 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'bucklin',
        name: 'Bucklin',
        kind: CityKind.Town,
        position: { row: 'F', column: 3, offset: { x: -0.192, y: -0.023 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'belvidere',
        name: 'Belvidere',
        kind: CityKind.Town,
        position: { row: 'F', column: 4, offset: { x: -0.38, y: 0.201 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'pratt',
        name: 'Pratt',
        kind: CityKind.City,
        position: { row: 'F', column: 5, offset: { x: -0.304, y: -0.162 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'kingman',
        name: 'Kingman',
        kind: CityKind.City,
        position: { row: 'F', column: 5, offset: { x: 0.329, y: 0.178 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'el-dorado',
        name: 'El Dorado',
        kind: CityKind.City,
        position: { row: 'F', column: 7, offset: { x: 0.362, y: 0.271 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'eureka',
        name: 'Eureka',
        kind: CityKind.City,
        position: { row: 'F', column: 8, offset: { x: -0.355, y: -0.398 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'fredonia',
        name: 'Fredonia',
        kind: CityKind.City,
        position: { row: 'F', column: 8, offset: { x: 0.322, y: 0.082 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'erie',
        name: 'Erie',
        kind: CityKind.Town,
        position: { row: 'F', column: 9, offset: { x: 0.337, y: -0.046 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'hugoton',
        name: 'Hugoton',
        kind: CityKind.Town,
        position: { row: 'G', column: 1, offset: { x: 0.099, y: -0.045 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'liberal',
        name: 'Liberal',
        kind: CityKind.City,
        position: { row: 'G', column: 2, offset: { x: -0.076, y: -0.146 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'meade',
        name: 'Meade',
        kind: CityKind.Town,
        position: { row: 'G', column: 3, offset: { x: -0.233, y: -0.184 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'ashland',
        name: 'Ashland',
        kind: CityKind.Town,
        position: { row: 'G', column: 3, offset: { x: 0.204, y: -0.126 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'anthony',
        name: 'Anthony',
        kind: CityKind.Town,
        position: { row: 'G', column: 6, offset: { x: -0.234, y: -0.4 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'wellington',
        name: 'Wellington',
        kind: CityKind.City,
        position: { row: 'G', column: 6, offset: { x: 0.044, y: 0.314 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'winfield',
        name: 'Winfield',
        kind: CityKind.City,
        position: { row: 'G', column: 7, offset: { x: -0.276, y: -0.298 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'sedan',
        name: 'Sedan',
        kind: CityKind.Town,
        position: { row: 'G', column: 8, offset: { x: 0.333, y: 0.34 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'moline',
        name: 'Moline',
        kind: CityKind.Town,
        position: { row: 'G', column: 8, offset: { x: -0.227, y: -0.092 } },
        baseIncome: 1,
        grownIncome: 2
    },
    {
        id: 'coffeyville',
        name: 'Coffeyville',
        kind: CityKind.City,
        position: { row: 'G', column: 9, offset: { x: 0.18, y: 0.045 } },
        baseIncome: 2,
        grownIncome: 3
    },
    {
        id: 'topeka',
        name: 'Topeka',
        kind: CityKind.Hub,
        position: { row: 'C', column: 8, offset: { x: 0.29, y: 0.158 } },
        baseIncome: 4,
        grownIncome: 4
    },
    {
        id: 'wichita',
        name: 'Wichita',
        kind: CityKind.Hub,
        position: { row: 'F', column: 6, offset: { x: 0.086, y: -0.132 } },
        baseIncome: 5,
        grownIncome: 5
    },
    {
        id: 'troy',
        name: 'Troy',
        kind: CityKind.Start,
        position: { row: 'A', column: 10, offset: { x: -0.152, y: -0.172 } },
        baseIncome: 0,
        grownIncome: 0
    },
    {
        id: 'atchison',
        name: 'Atchison',
        kind: CityKind.Start,
        position: { row: 'A', column: 10, offset: { x: 0.317, y: -0.007 } },
        baseIncome: 0,
        grownIncome: 0
    },
    {
        id: 'leavenworth',
        name: 'Leavenworth',
        kind: CityKind.Start,
        position: { row: 'B', column: 10, offset: { x: 0.348, y: -0.08 } },
        baseIncome: 0,
        grownIncome: 0
    },
    {
        id: 'kansas-city',
        name: 'Kansas City',
        kind: CityKind.Start,
        position: { row: 'C', column: 10, offset: { x: -0.158, y: -0.303 } },
        baseIncome: 0,
        grownIncome: 0
    },
    {
        id: 'paola',
        name: 'Paola',
        kind: CityKind.Start,
        position: { row: 'D', column: 10, offset: { x: 0, y: 0.336 } },
        baseIncome: 0,
        grownIncome: 0
    },
    {
        id: 'fort-scott',
        name: 'Fort Scott',
        kind: CityKind.Start,
        position: { row: 'E', column: 10, offset: { x: 0.191, y: 0.056 } },
        baseIncome: 0,
        grownIncome: 0
    },
    {
        id: 'girard',
        name: 'Girard',
        kind: CityKind.Start,
        position: { row: 'F', column: 10, offset: { x: 0.119, y: 0.255 } },
        baseIncome: 0,
        grownIncome: 0
    },
    {
        id: 'columbus',
        name: 'Columbus',
        kind: CityKind.Start,
        position: { row: 'G', column: 10, offset: { x: -0.033, y: 0.021 } },
        baseIncome: 0,
        grownIncome: 0
    }
]

export const LINKS: readonly LinkDefinition[] = [
    { id: 'st-francis-atwood', ends: ['st-francis', 'atwood'] },
    { id: 'atwood-oberlin', ends: ['atwood', 'oberlin'] },
    { id: 'oberlin-norton', ends: ['oberlin', 'norton'] },
    { id: 'norton-smith-center', ends: ['norton', 'smith-center'] },
    { id: 'smith-center-mankato', ends: ['smith-center', 'mankato'] },
    { id: 'mankato-cuba', ends: ['mankato', 'cuba'] },
    { id: 'cuba-marysville', ends: ['cuba', 'marysville'] },
    { id: 'marysville-troy', ends: ['marysville', 'troy'] },
    { id: 'troy-whiting', ends: ['troy', 'whiting'] },
    { id: 'whiting-topeka', ends: ['whiting', 'topeka'], oneWayFrom: 'whiting' },
    { id: 'mankato-concordia', ends: ['mankato', 'concordia'] },
    { id: 'cuba-concordia', ends: ['cuba', 'concordia'] },
    { id: 'cuba-manhattan', ends: ['cuba', 'manhattan'] },
    { id: 'marysville-manhattan', ends: ['marysville', 'manhattan'] },
    { id: 'marysville-duluth', ends: ['marysville', 'duluth'] },
    { id: 'duluth-topeka', ends: ['duluth', 'topeka'] },
    { id: 'manhattan-topeka', ends: ['manhattan', 'topeka'] },
    { id: 'concordia-clay-center', ends: ['concordia', 'clay-center'] },
    { id: 'clay-center-manhattan', ends: ['clay-center', 'manhattan'] },
    { id: 'concordia-beloit', ends: ['concordia', 'beloit'] },
    { id: 'beloit-osborne', ends: ['beloit', 'osborne'] },
    { id: 'osborne-lincoln', ends: ['osborne', 'lincoln'] },
    { id: 'osborne-hill-city', ends: ['osborne', 'hill-city'] },
    { id: 'hill-city-lincoln', ends: ['hill-city', 'lincoln'] },
    { id: 'colby-hill-city', ends: ['colby', 'hill-city'] },
    { id: 'colby-norton', ends: ['colby', 'norton'] },
    { id: 'colby-oakley', ends: ['colby', 'oakley'] },
    { id: 'goodland-colby', ends: ['goodland', 'colby'] },
    { id: 'oakley-sharon-springs', ends: ['oakley', 'sharon-springs'] },
    { id: 'oakley-wakeeney', ends: ['oakley', 'wakeeney'] },
    { id: 'wakeeney-russell', ends: ['wakeeney', 'russell'] },
    { id: 'russell-ellsworth', ends: ['russell', 'ellsworth'] },
    { id: 'ellsworth-salina', ends: ['ellsworth', 'salina'] },
    { id: 'ellsworth-lyons', ends: ['ellsworth', 'lyons'] },
    { id: 'lincoln-salina', ends: ['lincoln', 'salina'] },
    { id: 'beloit-abilene', ends: ['beloit', 'abilene'] },
    { id: 'concordia-abilene', ends: ['concordia', 'abilene'] },
    { id: 'salina-abilene', ends: ['salina', 'abilene'] },
    { id: 'salina-mcpherson', ends: ['salina', 'mcpherson'] },
    { id: 'abilene-junction-city', ends: ['abilene', 'junction-city'] },
    { id: 'abilene-herrington', ends: ['abilene', 'herrington'] },
    { id: 'junction-city-manhattan', ends: ['junction-city', 'manhattan'] },
    { id: 'junction-city-council-grove', ends: ['junction-city', 'council-grove'] },
    { id: 'herrington-council-grove', ends: ['herrington', 'council-grove'] },
    { id: 'herrington-mcpherson', ends: ['herrington', 'mcpherson'] },
    { id: 'herrington-marion', ends: ['herrington', 'marion'] },
    { id: 'council-grove-topeka', ends: ['council-grove', 'topeka'] },
    { id: 'council-grove-emporia', ends: ['council-grove', 'emporia'] },
    { id: 'emporia-topeka', ends: ['emporia', 'topeka'] },
    { id: 'emporia-ottawa', ends: ['emporia', 'ottawa'] },
    { id: 'ottawa-topeka', ends: ['ottawa', 'topeka'], oneWayFrom: 'ottawa' },
    { id: 'lawrence-topeka', ends: ['lawrence', 'topeka'], oneWayFrom: 'lawrence' },
    { id: 'lawrence-leavenworth', ends: ['lawrence', 'leavenworth'] },
    { id: 'lawrence-kansas-city', ends: ['lawrence', 'kansas-city'] },
    { id: 'lawrence-ottawa', ends: ['lawrence', 'ottawa'] },
    { id: 'ottawa-paola', ends: ['ottawa', 'paola'] },
    { id: 'ottawa-kansas-city', ends: ['ottawa', 'kansas-city'] },
    { id: 'ottawa-garnett', ends: ['ottawa', 'garnett'] },
    { id: 'garnett-paola', ends: ['garnett', 'paola'] },
    { id: 'garnett-iola', ends: ['garnett', 'iola'] },
    { id: 'atchison-topeka', ends: ['atchison', 'topeka'], oneWayFrom: 'atchison' },
    { id: 'emporia-burlington', ends: ['emporia', 'burlington'] },
    { id: 'emporia-cottonwood-falls', ends: ['emporia', 'cottonwood-falls'] },
    { id: 'emporia-eureka', ends: ['emporia', 'eureka'] },
    { id: 'burlington-ottawa', ends: ['burlington', 'ottawa'] },
    { id: 'burlington-iola', ends: ['burlington', 'iola'] },
    { id: 'iola-eureka', ends: ['iola', 'eureka'] },
    { id: 'iola-fort-scott', ends: ['iola', 'fort-scott'] },
    { id: 'iola-erie', ends: ['iola', 'erie'] },
    { id: 'iola-fredonia', ends: ['iola', 'fredonia'] },
    { id: 'erie-fort-scott', ends: ['erie', 'fort-scott'] },
    { id: 'erie-girard', ends: ['erie', 'girard'] },
    { id: 'erie-fredonia', ends: ['erie', 'fredonia'] },
    { id: 'erie-coffeyville', ends: ['erie', 'coffeyville'] },
    { id: 'fredonia-eureka', ends: ['fredonia', 'eureka'] },
    { id: 'fredonia-coffeyville', ends: ['fredonia', 'coffeyville'] },
    { id: 'fredonia-moline', ends: ['fredonia', 'moline'] },
    { id: 'coffeyville-sedan', ends: ['coffeyville', 'sedan'] },
    { id: 'coffeyville-columbus', ends: ['coffeyville', 'columbus'] },
    { id: 'sedan-moline', ends: ['sedan', 'moline'] },
    { id: 'sedan-winfield', ends: ['sedan', 'winfield'] },
    { id: 'moline-winfield', ends: ['moline', 'winfield'] },
    { id: 'moline-eureka', ends: ['moline', 'eureka'] },
    { id: 'eureka-el-dorado', ends: ['eureka', 'el-dorado'] },
    { id: 'winfield-wellington', ends: ['winfield', 'wellington'] },
    { id: 'winfield-wichita', ends: ['winfield', 'wichita'], oneWayFrom: 'winfield' },
    { id: 'winfield-el-dorado', ends: ['winfield', 'el-dorado'] },
    { id: 'wellington-anthony', ends: ['wellington', 'anthony'] },
    { id: 'wellington-wichita', ends: ['wellington', 'wichita'], oneWayFrom: 'wellington' },
    { id: 'anthony-kingman', ends: ['anthony', 'kingman'] },
    { id: 'anthony-belvidere', ends: ['anthony', 'belvidere'] },
    { id: 'belvidere-ashland', ends: ['belvidere', 'ashland'] },
    { id: 'belvidere-pratt', ends: ['belvidere', 'pratt'] },
    { id: 'pratt-bucklin', ends: ['pratt', 'bucklin'] },
    { id: 'pratt-kingman', ends: ['pratt', 'kingman'] },
    { id: 'pratt-hutchinson', ends: ['pratt', 'hutchinson'] },
    { id: 'kingman-hutchinson', ends: ['kingman', 'hutchinson'] },
    { id: 'kingman-wichita', ends: ['kingman', 'wichita'] },
    { id: 'hutchinson-wichita', ends: ['hutchinson', 'wichita'] },
    { id: 'hutchinson-newton', ends: ['hutchinson', 'newton'] },
    { id: 'hutchinson-mcpherson', ends: ['hutchinson', 'mcpherson'] },
    { id: 'hutchinson-great-bend', ends: ['hutchinson', 'great-bend'] },
    { id: 'newton-wichita', ends: ['newton', 'wichita'], oneWayFrom: 'newton' },
    { id: 'newton-el-dorado', ends: ['newton', 'el-dorado'] },
    { id: 'newton-marion', ends: ['newton', 'marion'] },
    { id: 'el-dorado-wichita', ends: ['el-dorado', 'wichita'], oneWayFrom: 'el-dorado' },
    { id: 'el-dorado-cottonwood-falls', ends: ['el-dorado', 'cottonwood-falls'] },
    { id: 'cottonwood-falls-marion', ends: ['cottonwood-falls', 'marion'] },
    { id: 'mcpherson-marion', ends: ['mcpherson', 'marion'] },
    { id: 'great-bend-lyons', ends: ['great-bend', 'lyons'] },
    { id: 'great-bend-larned', ends: ['great-bend', 'larned'] },
    { id: 'great-bend-ness-city', ends: ['great-bend', 'ness-city'] },
    { id: 'lyons-ransom', ends: ['lyons', 'ransom'] },
    { id: 'lyons-mcpherson', ends: ['lyons', 'mcpherson'] },
    { id: 'larned-kinsley', ends: ['larned', 'kinsley'] },
    { id: 'larned-jobu', ends: ['larned', 'jobu'] },
    { id: 'kinsley-dodge-city', ends: ['kinsley', 'dodge-city'] },
    { id: 'dodge-city-garden-city', ends: ['dodge-city', 'garden-city'] },
    { id: 'dodge-city-bucklin', ends: ['dodge-city', 'bucklin'] },
    { id: 'dodge-city-santana', ends: ['dodge-city', 'santana'] },
    { id: 'bucklin-meade', ends: ['bucklin', 'meade'] },
    { id: 'meade-liberal', ends: ['meade', 'liberal'] },
    { id: 'garden-city-scott-city', ends: ['garden-city', 'scott-city'] },
    { id: 'garden-city-syracuse', ends: ['garden-city', 'syracuse'] },
    { id: 'santana-johnson', ends: ['santana', 'johnson'] },
    { id: 'santana-hugoton', ends: ['santana', 'hugoton'] },
    { id: 'scott-city-ransom', ends: ['scott-city', 'ransom'] },
    { id: 'scott-city-ness-city', ends: ['scott-city', 'ness-city'] },
    { id: 'scott-city-tribune', ends: ['scott-city', 'tribune'] }
]

export const GROWTH_CHART: readonly GrowthChartRow[] = [
    { roll: 11, primaryId: 'salina', secondaryId: 'belvidere' },
    { roll: 12, primaryId: 'pratt', secondaryId: 'ransom' },
    { roll: 13, primaryId: 'colby', secondaryId: 'anthony' },
    { roll: 14, primaryId: 'lyons', secondaryId: 'ashland' },
    { roll: 15, primaryId: 'beloit', secondaryId: 'jobu' },
    { roll: 16, primaryId: 'iola', secondaryId: 'whiting' },
    { roll: 21, primaryId: 'marysville', secondaryId: 'santana' },
    { roll: 22, primaryId: 'herrington', secondaryId: 'johnson' },
    { roll: 23, primaryId: 'clay-center', secondaryId: 'syracuse' },
    { roll: 24, primaryId: 'manhattan', secondaryId: 'tribune' },
    { roll: 25, primaryId: 'dodge-city', secondaryId: 'garnett' },
    { roll: 26, primaryId: 'wellington', secondaryId: 'duluth' },
    { roll: 31, primaryId: 'lawrence', secondaryId: 'cottonwood-falls' },
    { roll: 32, primaryId: 'goodland', secondaryId: 'sharon-springs' },
    { roll: 33, primaryId: 'scott-city', secondaryId: 'burlington' },
    { roll: 34, primaryId: 'concordia', secondaryId: 'council-grove' },
    { roll: 35, primaryId: 'el-dorado', secondaryId: 'wakeeney' },
    { roll: 36, primaryId: 'coffeyville', secondaryId: 'st-francis' },
    { roll: 41, primaryId: 'ottawa', secondaryId: 'oakley' },
    { roll: 42, primaryId: 'larned', secondaryId: 'atwood' },
    { roll: 43, primaryId: 'russell', secondaryId: 'oberlin' },
    { roll: 44, primaryId: 'abilene', secondaryId: 'hill-city' },
    { roll: 45, primaryId: 'norton', secondaryId: 'osborne' },
    { roll: 46, primaryId: 'eureka', secondaryId: 'lincoln' },
    { roll: 51, primaryId: 'kingman', secondaryId: 'mankato' },
    { roll: 52, primaryId: 'junction-city', secondaryId: 'hugoton' },
    { roll: 53, primaryId: 'smith-center', secondaryId: 'ness-city' },
    { roll: 54, primaryId: 'fredonia', secondaryId: 'ellsworth' },
    { roll: 55, primaryId: 'emporia', secondaryId: 'marion' },
    { roll: 56, primaryId: 'winfield', secondaryId: 'moline' },
    { roll: 61, primaryId: 'liberal', secondaryId: 'erie' },
    { roll: 62, primaryId: 'newton', secondaryId: 'bucklin' },
    { roll: 63, primaryId: 'garden-city', secondaryId: 'kinsley' },
    { roll: 64, primaryId: 'great-bend', secondaryId: 'sedan' },
    { roll: 65, primaryId: 'mcpherson', secondaryId: 'cuba' },
    { roll: 66, primaryId: 'hutchinson', secondaryId: 'meade' }
]

// One box a row down the west edge, each beside the one segment of the town next to it.
export const WESTERN_BUILD_BOXES: readonly WesternBuildBoxDefinition[] = [
    { id: 'west-a', linkId: 'st-francis-atwood' },
    { id: 'west-b', linkId: 'goodland-colby' },
    { id: 'west-c', linkId: 'oakley-sharon-springs' },
    { id: 'west-d', linkId: 'scott-city-tribune' },
    { id: 'west-e', linkId: 'garden-city-syracuse' },
    { id: 'west-f', linkId: 'santana-johnson' },
    { id: 'west-g', linkId: 'santana-hugoton' }
]
