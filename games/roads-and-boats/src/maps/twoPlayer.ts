import { Module } from '../components/modules.js'
import { Good, goodsOf } from '../components/goods.js'
import type { Scenario } from './scenario.js'

export const TWO_PLAYER_MAPS: readonly Scenario[] = [
    {
        id: 'the-pacific',
        name: 'The Pacific',
        players: 2,
        firstRow: -1,
        rows: [
            [2, 'd d w p'],
            [0, 'd s s s s w'],
            [-1, 'd s m s m s w'],
            [-2, 'w s s s s s s w'],
            [-3, 'p s m s m s m s r'],
            [-3, 'w s s s s s s w'],
            [-3, 'w s m s m s p'],
            [-3, 'w s s s s w'],
            [-3, 'r w p w']
        ],
        homes: { eitherSideOf: 1 }
    },
    {
        id: 'such-a-cute-little-sea',
        name: 'Such a Cute Little Sea',
        players: 2,
        firstRow: -4,
        rows: [
            [6, 'p m2'],
            [5, 'p02 p135 m'],
            [3, 'p w25 p12 p24 m'],
            [1, 'r p w15 p25 p45 m1 m'],
            [0, 'p w w s p02 p03 p34 m'],
            [0, 'p p m w45 w p p m'],
            [0, 'p w w p'],
            [0, 'p r']
        ]
    },
    {
        id: 'draw-a-line',
        name: 'Draw a Line',
        players: 2,
        rows: [
            [0, 'd s s s s d'],
            [-2, 'w w m m m m m w w'],
            [-3, 'w w p r p p r p w w'],
            [-3, 'w w m m m m m w w'],
            [-2, 'd s s s s d']
        ]
    },
    {
        id: 'the-seas-of-sine',
        name: 'The Seas of Sine',
        players: 2,
        rows: [
            [-1, 'w s r w s s m'],
            [-2, 'w w s p s p s d'],
            [-2, 'w s s p s d s'],
            [-3, 'w s r s d m s r'],
            [-3, 's m m s m m s'],
            [-4, 'r s m d s r s w'],
            [-4, 's d s p s s w'],
            [-5, 'd s p s p s w w'],
            [-5, 'm s s w r s w']
        ],
        extra: goodsOf({ [Good.Boards]: 1 })
    },
    {
        id: 'dead-sea',
        name: 'Dead Sea',
        players: 2,
        rows: [
            [0, 'd d m m'],
            [-1, 'd s m s r'],
            [-2, 'm m s s s m2'],
            [-3, 'm s s p024 p03 w35 w'],
            [-3, 'r s p25 p w r'],
            [-3, 'm0 w35 w m w'],
            [-3, 'w r w d']
        ],
        homes: { eitherSideOf: 0 }
    },
    {
        id: 'saba',
        name: 'Saba',
        players: 2,
        rows: [
            [0, 'd s s s'],
            [-1, 's m w r s'],
            [-2, 's w m p w s'],
            [-3, 's r p m p r s'],
            [-3, 's w p m w s'],
            [-3, 's r w m s'],
            [-3, 's s s d']
        ],
        homes: { eitherSideOf: 0 }
    },
    {
        id: 'archipelago',
        name: 'Archipelago',
        players: 2,
        suggests: [Module.Planes, Module.Bombs],
        firstRow: -2,
        rows: [
            [6, 'r m'],
            [3, 'w s w p r'],
            [0, 'm m s p s p w'],
            [0, 'm m s w s s s'],
            [0, 's s s s w p w'],
            [-1, 'w p w s s s s'],
            [-1, 's s s w s m m'],
            [-1, 'r p s p s m m'],
            [-2, 'w p r s w'],
            [-2, 'm w']
        ],
        extra: goodsOf({ [Good.Stone]: 1 })
    },
    {
        id: 'sandbank',
        name: 'Sandbank',
        players: 2,
        requires: [Module.Planes, Module.Bombs],
        rows: [
            [0, 'w w p d p m m'],
            [-1, 'p s p s s p s p'],
            [-1, 'w s w s m s m'],
            [-1, 's s s s s s'],
            [-1, 'd d d d d'],
            [-2, 's s s s s s'],
            [-3, 'p p p p p p p'],
            [-4, 'r r p p p p r r'],
            [-4, 'm w p p p w m']
        ],
        rails: ['1,4/0']
    },
    {
        id: 'sandbank-basic',
        name: 'Sandbank Basic',
        players: 2,
        rows: [
            [0, 'w w p d p m m'],
            [-1, 'p s p s s p s p'],
            [-1, 'w s w s m s m'],
            [-1, 's s s s s s'],
            [-1, 'd d d d d'],
            [-2, 's s s s s s'],
            [-3, 'p p p p p p p'],
            [-4, 'r r p p p p r r'],
            [-4, 'm w p p p w m']
        ]
    },
    {
        id: 'specialization',
        name: 'Specialization',
        players: 2,
        rows: [
            [0, 'w w . . m m'],
            [-1, 'w r w . m p m'],
            [-1, 'w w d d m m'],
            [0, 'd w d'],
            [-2, 'p p d d r r'],
            [-3, 'p m p . r w r'],
            [-3, 'p p . . r r']
        ],
        neutralBricks: 28
    },
    {
        id: 'specialization-deserts',
        name: 'Specialization, Deserts',
        players: 2,
        rows: [
            [0, 'w w d d m m'],
            [-1, 'w r w d m p m'],
            [-2, 'd w w d d m m d'],
            [-2, 'd d d w d d d'],
            [-3, 'd p p d d r r d'],
            [-3, 'p m p d r w r'],
            [-3, 'p p d d r r']
        ],
        neutralBricks: 28
    },
    {
        id: 'specialization-seas',
        name: 'Specialization, Seas',
        players: 2,
        rows: [
            [0, 'w w s s m m'],
            [-1, 'w r w s m p m'],
            [-2, 's w w d d m m s'],
            [-2, 's s d w d s s'],
            [-3, 's p p d d r r s'],
            [-3, 'p m p s r w r'],
            [-3, 'p p s s r r']
        ],
        neutralBricks: 28
    },
    {
        id: 'sandbank-pre-industrial',
        name: 'Sandbank, Pre-Industrial',
        players: 2,
        firstRow: -7,
        rows: [
            [3, 'p r02 p023 m03 m03 s r13 p'],
            [3, 'w15 p15 m0 s m3 p24 w24'],
            [2, 'd s s s s s s p'],
            [2, 'm1 d d05 w35/12 d d m2'],
            [1, 'd s s s p034 s s d'],
            [1, 'w p p p p p w'],
            [0, 'r r w p p w r r'],
            [0, 'm w p p p w m']
        ]
    },
    {
        id: 'the-great-plains',
        name: 'The Great Plains',
        players: 2,
        requires: [Module.Planes, Module.Bombs],
        rows: [
            [0, 'r w p w r'],
            [-1, 'r p p p p r'],
            [-1, 'p p p p p'],
            [0, 'd d'],
            [-1, 'd d d'],
            [-3, 'w p d d p m'],
            [-4, 'w s w d m s m'],
            [-4, 'w w . . m m']
        ],
        rails: ['0,2:1', '0,3:1', '0,4:1', '0,5:0', '2,2:2', '1,3:2', '0,4:2', '-2,5:0']
    },
    {
        id: 'river-madness',
        name: 'River Madness',
        players: 2,
        requires: [Module.FundamentalResearch, Module.Planes],
        rows: [
            [0, 'm m s s d s s m m'],
            [-1, 'p r s d d d d s r p'],
            [-1, 'w s r14 w02 w03 w13 p25 s w'],
            [-2, 'w s m0 c p03 p03 c m3 s w'],
            [-2, 'w s p25 w04 w03 r35 w14 s w'],
            [-3, 'p r s d d d d s r p'],
            [-3, 'm m s s d s s m m']
        ],
        homes: {
            groups: [
                [
                    '0,0',
                    '1,0',
                    '0,1',
                    '-1,1',
                    '-1,2',
                    '-2,3',
                    '-2,4',
                    '-2,5',
                    '-3,5',
                    '-2,6',
                    '-3,6'
                ],
                ['8,0', '8,1', '7,1', '7,0', '7,2', '7,3', '6,4', '6,5', '5,5', '5,6', '4,6']
            ]
        }
    },
    {
        id: 'unequal',
        name: 'Unequal',
        players: 2,
        requires: [Module.Electricity, Module.Management, Module.FundamentalResearch],
        rows: [
            [0, 'c p03 p03 m3'],
            [-1, 'w w04 r23 m m'],
            [-2, 'w w r15 d d d'],
            [-3, 'd d d s s s s'],
            [-3, 's s s d d d'],
            [-3, 'w15 w15 r r d'],
            [-3, 'w14 w14 c r'],
            [-3, 'm4 m4 m']
        ]
    },
    {
        id: 'holland-for-two',
        name: 'Holland for Two',
        players: 2,
        requires: [Module.Electricity, Module.Management],
        rows: [
            [0, 'p p p r w w'],
            [-1, 's s s s w p p'],
            [-1, 'o o o o o o o'],
            [-2, 'o o o m o m m o'],
            [-2, 'o m m o m o o o'],
            [-2, 'o o o o o o o'],
            [-2, 'p p w s s s s'],
            [-2, 'w w r p p p']
        ]
    }
]
