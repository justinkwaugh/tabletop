// Land between the waters: the polders of Holland for Two and the cities of River Madness.
import { Phase, Subject } from '@tabletop/roads-and-boats'
import { BLUE, RED, settled } from './country.mjs'

// Red lives in the north and Blue in the south. The last brick filled a green row, so the polders
// are dry, and the next one floods them.
const GREEN_ROW_FULL = 'n r b n r n b r n r b n b r n b r'.split(' ')

export const polders = ({ phase = Phase.Movement, ...rest } = {}) =>
    settled({
        map: 'holland-for-two',
        order: [RED, BLUE],
        phase,
        turn: 9,
        laid: GREEN_ROW_FULL,
        research: { [RED]: [Subject.Rowboats], [BLUE]: [Subject.Trucks] },
        towns: {
            '4,1': {
                home: RED,
                building: 'papermill',
                goods: { paper: 1, trunks: 2 },
                crew: [[RED, 'donkey', { boards: 1, stone: 1 }]]
            },
            '3,1': { building: 'woodcutter', goods: { trunks: 3 } },
            '3,0': { building: 'quarry', goods: { stone: 3 } },
            // Dry land for now: a sawmill, and the road to the mountains.
            '3,2': {
                building: 'sawmill',
                goods: { boards: 3 },
                crew: [[RED, 'donkey', { trunks: 2 }]]
            },
            '3,3': {
                building: 'mine',
                ore: { gold: 2, iron: 2 },
                goods: { gold: 1 },
                crew: [[RED, 'wagon', { gold: 2, iron: 1 }]]
            },
            // One raft was left there when the water went, the other lies at its edge.
            '1,2': { goods: { clay: 1 }, boats: [[RED, 'raft', { clay: 2 }]] },
            '2,2': { goods: { goose: 2 }, boats: [[RED, 'raft', { boards: 1 }, 4]] },
            '1,7': {
                home: BLUE,
                building: 'coalBurner',
                goods: { fuel: 2, trunks: 1 },
                crew: [[BLUE, 'donkey', { trunks: 2 }]]
            },
            '0,6': { building: 'woodcutter', goods: { trunks: 2 } },
            '0,7': { building: 'quarry', goods: { stone: 2 } },
            '0,5': {
                building: 'raftFactory',
                goods: { boards: 2 },
                crew: [[BLUE, 'wagon', { boards: 2 }]]
            },
            '0,4': { building: 'mine', ore: { gold: 1, iron: 3 }, goods: { iron: 2 } },
            '1,6': { boats: [[BLUE, 'rowboat', { stone: 2, fuel: 1 }]] }
        },
        roads: [
            ['3,1', 1],
            ['3,2', 1],
            ['3,1', 0],
            ['3,0', 1],
            ['0,6', 4],
            ['0,5', 4],
            ['0,6', 1]
        ],
        bridges: [],
        ...rest
    })

// Two factories in the western city that both take trunks, and room in the eastern one.
export const cities = ({ phase = Phase.Production, ...rest } = {}) =>
    settled({
        map: 'river-madness',
        order: [RED, BLUE],
        phase,
        turn: 8,
        laid: 'n r b n b n r b n r n b n r'.split(' '),
        research: { [RED]: [Subject.Rowboats], [BLUE]: [Subject.Trucks] },
        towns: {
            '1,3': {
                building: 'sawmill',
                second: 'papermill',
                goods: { trunks: 2, boards: 1 },
                crew: [[RED, 'wagon', { trunks: 3 }]],
                boats: [[RED, 'raft', { clay: 1, stone: 1 }]]
            },
            '1,4': { building: 'woodcutter', goods: { trunks: 1 } },
            '1,2': { building: 'quarry', goods: { stone: 2 } },
            '4,3': {
                building: 'stoneFactory',
                goods: { clay: 2, stone: 2 },
                crew: [
                    [RED, 'donkey', { boards: 2 }],
                    [BLUE, 'wagon', { stone: 1, boards: 2 }]
                ]
            },
            '3,3': { goods: { goose: 2 } },
            '4,4': { building: 'woodcutter', goods: { trunks: 2 } },
            '0,1': { building: 'quarry', goods: { stone: 2 } },
            '-1,2': {
                home: RED,
                building: 'woodcutter',
                goods: { trunks: 2 },
                crew: [[RED, 'donkey', {}]]
            },
            '7,2': {
                home: BLUE,
                building: 'woodcutter',
                goods: { trunks: 3 },
                crew: [[BLUE, 'donkey', { trunks: 1 }]]
            },
            '6,3': { boats: [[BLUE, 'raft', { trunks: 2 }]] }
        },
        roads: [
            ['1,3', 1],
            ['1,3', 4],
            ['4,3', 1]
        ],
        bridges: ['1,3/m1', '1,3/m4', '4,3/m1'],
        ...rest
    })
