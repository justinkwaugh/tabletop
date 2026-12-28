import { Module } from '../components/modules.js'
import type { Scenario } from './scenario.js'

export const ONE_PLAYER_MAPS: readonly Scenario[] = [
    {
        id: 'a-river-runs-through-it',
        name: 'A River Runs Through It',
        players: 1,
        rows: [
            [-1, 'm0 w03 r13 m'],
            [-1, 'd01 w03 p34 s'],
            [-1, 'd04 p03 s']
        ]
    },
    {
        id: 'mesopotamia',
        name: 'Mesopotamia',
        players: 1,
        rows: [
            [0, 'm0 r03 d13'],
            [-1, 'm w02 w13 s'],
            [-2, 'm0 w35 p12 p024 s'],
            [-2, 'm w25 w45 s'],
            [-2, 'm5 r d']
        ]
    },
    {
        id: 'sea-for-one',
        name: 'Sea For One',
        players: 1,
        rows: [
            [0, 'p d w w d m m'],
            [-1, 'p s r r s s s m'],
            [-1, 'p d w w d m m']
        ]
    },
    {
        id: 'sheikh-of-the-ring',
        name: 'Sheikh of the Ring',
        players: 1,
        rows: [
            [0, 'm m m'],
            [-1, 'p d d w'],
            [-2, 'w d s d w'],
            [-2, 'w d d p'],
            [-2, 'r r r']
        ]
    },
    {
        id: 'small-world-s22',
        name: 'Small World S22',
        players: 1,
        rows: [
            [0, 'p m'],
            [-1, 'p p r'],
            [-1, 'w p p']
        ]
    },
    {
        id: 'small-world-s33',
        name: 'Small World S33',
        players: 1,
        rows: [
            [0, 'm p w'],
            [-1, 'm r p'],
            [-2, 'm p p w']
        ]
    },
    {
        id: 'small-world-s42',
        name: 'Small World S42',
        players: 1,
        firstRow: -1,
        rows: [
            [1, 'p12 m1 r'],
            [0, 'p25 p024 p34 p'],
            [-1, 's s w w'],
            [-1, 'p05 m3']
        ]
    },
    {
        id: 'small-world-s52',
        name: 'Small World S52',
        players: 1,
        rows: [
            [0, 'm m2'],
            [-1, 'm s p03 p23 m2'],
            [-1, 'p02 s p135 r25'],
            [-2, 'p05 m3 w p45 w'],
            [-1, 'p r w']
        ]
    },
    {
        id: 'small-world-sx2',
        name: 'Small World SX2',
        players: 1,
        firstRow: -1,
        rows: [
            [2, 'm m m1'],
            [0, 'm0 w13 r02 p03 s m'],
            [0, 'w p45 r m s'],
            [-1, 'm1 w r m w25'],
            [-1, 'w14 m p02 p35'],
            [-1, 'p04 w35']
        ]
    },
    {
        id: 'rocket-science',
        name: 'Rocket Science',
        players: 1,
        requires: [Module.FundamentalResearch, Module.Planes, Module.Bombs],
        firstRow: -1,
        rows: [
            [2, 'm'],
            [0, 'm p s'],
            [0, 's s s s'],
            [0, 's p w s s m'],
            [-1, 's r d w s r'],
            [-1, 's r p s s m'],
            [-2, 's s s s'],
            [-3, 'm w s'],
            [-2, 'm']
        ]
    },
    {
        id: 'lord-of-the-ring',
        name: 'Lord of the Ring',
        players: 1,
        rows: [
            [0, 'm m m'],
            [-1, 'p s s w'],
            [-2, 'w s d s w'],
            [-2, 'w s s p'],
            [-2, 'r r r']
        ]
    },
    {
        id: 'charing-cross',
        name: 'Charing Cross',
        players: 1,
        requires: [Module.FundamentalResearch, Module.Planes, Module.Bombs],
        firstRow: -3,
        rows: [
            [5, 's m'],
            [4, 's p s'],
            [3, 's w s'],
            [0, 's s s r s s s'],
            [-1, 'm d w p p w d m'],
            [-1, 's s s r s s s'],
            [0, 's w s'],
            [-1, 's p s'],
            [-1, 'm s']
        ],
        rails: [
            '-1,1:0',
            '6,-3:2',
            '2,1:0',
            '3,1:0',
            '3,0:1',
            '3,1:2',
            '1,1:0',
            '3,0:2',
            '2,1:1',
            '0,4:2',
            '5,1:0',
            '0,1:0',
            '4,1:0',
            '5,-2:2',
            '1,3:2',
            '2,2:2',
            '4,-1:2'
        ]
    },
    {
        id: 'tierra-del-fuego-s11',
        name: 'Tierra del Fuego S11',
        players: 1,
        rows: [
            [0, 'w'],
            [-1, 'p r'],
            [-2, 'm p p']
        ]
    }
]
