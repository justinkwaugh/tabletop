import { Module } from '../components/modules.js'
import type { Scenario } from './scenario.js'

export const ONE_PLAYER_MAPS: readonly Scenario[] = [
    {
        id: 'a-river-runs-through-it',
        name: 'A River Runs Through It',
        players: 1,
        rows: [
            [0, 'm0 w03 r13 m'],
            [0, 'd01 w03 p34 s'],
            [0, 'd04 p03 s']
        ]
    },
    {
        id: 'charing-cross',
        name: 'Charing Cross',
        players: 1,
        requires: [Module.FundamentalResearch, Module.Planes, Module.Bombs],
        rows: [
            [0, 's m'],
            [-1, 's p s'],
            [-2, 's w s'],
            [-5, 's s s r s s s'],
            [-6, 'm d w p p w d m'],
            [-6, 's s s r s s s'],
            [-5, 's w s'],
            [-6, 's p s'],
            [-6, 'm s']
        ],
        rails: [
            '-6,4:0',
            '-5,4:0',
            '-4,4:0',
            '-3,4:0',
            '-2,4:0',
            '-1,4:0',
            '0,4:0',
            '-2,3:2',
            '-1,2:2',
            '0,1:2',
            '1,0:2',
            '-2,4:2',
            '-3,5:2',
            '-4,6:2',
            '-5,7:2'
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
        id: 'rocket-science',
        name: 'Rocket Science',
        players: 1,
        requires: [Module.FundamentalResearch, Module.Planes, Module.Bombs],
        rows: [
            [0, 'm'],
            [-2, 'm p s'],
            [-2, 's s s s'],
            [-2, 's p w s s m'],
            [-3, 's r d w s r'],
            [-3, 's r p s s m'],
            [-4, 's s s s'],
            [-5, 'm w s'],
            [-4, 'm']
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
        rows: [
            [0, 'p12 m1 r'],
            [-1, 'p25 p024 p34 p'],
            [-2, 's s w w'],
            [-2, 'p05 m3']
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
        rows: [
            [0, 'm m m1'],
            [-2, 'm0 w13 r02 p03 s m'],
            [-2, 'w p45 r m s'],
            [-3, 'm1 w r m w25'],
            [-3, 'w14 m p02 p35'],
            [-3, 'p04 w35']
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
