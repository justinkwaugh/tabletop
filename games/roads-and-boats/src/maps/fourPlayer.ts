import { Module } from '../components/modules.js'
import { PASTURES_SINK, type Scenario } from './scenario.js'

export const FOUR_PLAYER_MAPS: readonly Scenario[] = [
    {
        id: 'four-sailors',
        name: 'Four Sailors',
        players: 4,
        rows: [
            [-2, 'w w s r s w w'],
            [-2, 'w r s s r w'],
            [-3, 'd p s m s p d'],
            [-4, 'p d s m m s d p'],
            [-4, 'r m s s s m r'],
            [-5, 'p d s m m s d p'],
            [-5, 'd p s m s p d'],
            [-5, 'w r s s r w'],
            [-6, 'w w s r s w w']
        ]
    },
    {
        id: 'the-handicap-principle',
        name: 'The Handicap Principle',
        players: 4,
        firstRow: -4,
        rows: [
            [7, 'w r'],
            [5, 'p p p p'],
            [3, 'p s s s s w'],
            [1, 'w p s p p d s s'],
            [0, 'r p s p m m d d p'],
            [0, 'p s d m m m p w p'],
            [0, 'w s d m m m p w d'],
            [0, 's d p m p r r p'],
            [0, 'p w p r d w'],
            [0, 'p w r w'],
            [0, 'd p']
        ],
        homes: { groups: [['1,0'], ['7,-3'], ['2,4'], ['6,2']] }
    },
    {
        id: 'lac-leman',
        name: 'Lac Leman',
        players: 4,
        rows: [
            [0, 'm m w d'],
            [-2, 'd p w w p d'],
            [-3, 'd p r m m p r'],
            [-4, 'r w m s s w m r'],
            [-4, 'm w m s m w m'],
            [-5, 'r m w s s m w r'],
            [-5, 'r p m m r p d'],
            [-5, 'd p w w p d'],
            [-5, 'd w m m']
        ]
    },
    {
        id: 'castle',
        name: 'Castle',
        players: 4,
        rows: [
            [0, 'w p p d p p w'],
            [-1, 'w p s s s s p w'],
            [-1, 'r s d w d s r'],
            [-2, 'm s p m m p s m'],
            [-2, 's w03 m3 m m0 w03 s'],
            [-3, 'm s p m m p s m'],
            [-3, 'r s d w d s r'],
            [-4, 'w p s s s s p w'],
            [-4, 'w p p d p p w']
        ]
    },
    {
        id: 'midoceanic-ridge',
        name: 'Midoceanic Ridge',
        players: 4,
        rows: [
            [-2, 'w w p'],
            [-5, 'r p w r d w'],
            [-7, 'm m s p p d r w'],
            [-7, 'm m s s s p w'],
            [-8, 'r s s m m s p p'],
            [-8, 'p p s m m s s r'],
            [-8, 'w p s s s m m'],
            [-9, 'w r d p p s m m'],
            [-9, 'w d r w p r'],
            [-9, 'p w w']
        ]
    },
    {
        id: 'four-winds',
        name: 'Four Winds',
        players: 4,
        firstRow: -4,
        rows: [
            [8, 's'],
            [6, 'w r r'],
            [4, 'd r r r r'],
            [2, 'w w s p r r d'],
            [0, 's w w p s s d13 s d'],
            [0, 'w w w s m m s m m'],
            [0, 'w w s m m s m m m'],
            [0, 'd s p04 s s p m m s'],
            [0, 'd p p r s m w'],
            [0, 'p p p p d'],
            [0, 'p p w'],
            [0, 's']
        ],
        homes: { groups: [['1,0'], ['7,-3'], ['1,6'], ['7,3']] }
    },
    {
        id: 'rowing',
        name: 'Rowing',
        players: 4,
        rows: [
            [0, 'p p p p p p p p'],
            [0, 'r w r w r w r'],
            [-1, 's s s s s s s s'],
            [-1, 's m s m s m s'],
            [-2, 'd m d m m d m d'],
            [-2, 's m s m s m s'],
            [-3, 's s s s s s s s'],
            [-3, 'r w r w r w r'],
            [-4, 'p p p p p p p p']
        ],
        homes: { groups: [['2,0'], ['-2,8'], ['1,8'], ['5,0']] }
    },
    {
        id: 'the-valley',
        name: 'The Valley',
        players: 4,
        firstRow: -1,
        rows: [
            [1, 'm0 w13 s w r w m'],
            [0, 'm d r14 s p03 p03 w03 m3'],
            [0, 'm w p14 w d r m'],
            [-1, 'm r p01 p34 s w d m'],
            [-1, 'm m r04 s s m m'],
            [-2, 'm d w s w14 r s m'],
            [-2, 'm p r p w14 p m'],
            [-3, 'm r w s s p04 w23 m'],
            [-3, 'm r w p d r05 m3']
        ]
    },
    {
        id: 'meeting-place',
        name: 'Meeting Place',
        players: 4,
        requires: [Module.Trade, Module.FundamentalResearch],
        rows: [
            [0, 'r m m r d d m d'],
            [0, 'd m0 p013 p23 m1 r m'],
            [-1, 'd w01 r03 w34/15 w p024 p23 m'],
            [-1, 'r p14 s s p25 w25 r'],
            [-2, 'w c s c s w35 c w'],
            [-2, 'r12 p25 s s p134 r d'],
            [-3, 'd05 w45/13 w w w w04 p23 w'],
            [-3, 'p m4 m m m m5 m']
        ]
    },
    {
        id: 'atlantis-for-four',
        name: 'Atlantis for Four',
        players: 4,
        rows: [
            [0, 'w s s s s s w'],
            [-1, 's p w p p w p s'],
            [-1, 'p r m m m r p'],
            [-2, 'p w m d d m w p'],
            [-2, 'p m d d d m p'],
            [-3, 'p w m d d m w p'],
            [-3, 'p r m m m r p'],
            [-4, 's p w p p w p s'],
            [-4, 'w s s s s s w']
        ],
        irrigation: PASTURES_SINK
    },
    {
        id: 'mississippi-for-four',
        name: 'Mississippi for Four',
        players: 4,
        requires: [Module.Planes],
        rows: [
            [0, 'p r r d m m m'],
            [-1, 'p w02 p13 d d02 p03 m03 m3'],
            [-1, 'w15 w p024 p35 m m m'],
            [-2, 'p01 p34 r15 d m s d m'],
            [-2, 'w14 w p14 d d d'],
            [-3, 's s w w14 d r d12'],
            [-3, 'w s m3 w24 w12 r25 p14'],
            [-4, 'w p p p25 w25 p45 r s'],
            [-4, 'r r r05 p35 . m0 s']
        ],
        homes: { groups: [['1,1'], ['0,4'], ['-3,7'], ['1,7']] }
    }
]
