import { Module } from '../components/modules.js'
import type { Scenario } from './scenario.js'

export const SIX_PLAYER_MAPS: readonly Scenario[] = [
    {
        id: 'jejobrapjath',
        name: 'Jejobrapjath',
        players: 6,
        suggests: [Module.Trade],
        rows: [
            [0, 'd s d p m p12 d p w'],
            [0, 's w r d p25 m4 m s'],
            [-1, 'p w w s p15 r w p s'],
            [-1, 'p d s d w14 p d w'],
            [-2, 'm w p s m s s w w'],
            [-2, 'm2 r w25 m m d s r'],
            [-3, 'p05 p03 p35 d s w03 p13 d p'],
            [-3, 'm d s s p r p14 m'],
            [-4, 'w p r w d w m0 p34 d'],
            [-4, 's s w w p m d w']
        ],
        homes: { groups: [['1,2'], ['0,4'], ['4,3'], ['5,4'], ['1,7'], ['-1,8']] }
    },
    {
        id: 'joraltagui',
        name: 'Joraltagui',
        players: 6,
        suggests: [Module.Electricity, Module.Management, Module.Trade],
        rows: [
            [0, 'p s s m w p p s p'],
            [0, 'w w s s r m2 w m'],
            [-1, 'm r s r p02 p135 r r s'],
            [-1, 'w m m w25 r w24 p w'],
            [-2, 'm p s s m m5 p r m'],
            [-2, 's w r s w r p s'],
            [-3, 'r w s s s p s s r'],
            [-3, 'm m s r m1 s m s'],
            [-4, 'p p s s w01 p34 r s m'],
            [-4, 'r w s r p04 p03 s s'],
            [-5, 'w p s p w p s w m']
        ],
        homes: { groups: [['3,4'], ['3,2'], ['5,3'], ['-3,8'], ['0,9'], ['0,3']] }
    },
    {
        id: 'beehive',
        name: 'Beehive',
        players: 6,
        suggests: [
            Module.Electricity,
            Module.Management,
            Module.Art,
            Module.Trade,
            Module.FundamentalResearch,
            Module.Planes,
            Module.Bombs
        ],
        rows: [
            [0, 'd m p p r d'],
            [-1, 'r s w r p s r'],
            [-2, 'm w s p w s w m'],
            [-2, 'r p s p s p r'],
            [-3, 'p p w s s w p p'],
            [-3, 'w s s m s s w'],
            [-4, 'd s m m m m s d'],
            [-4, 'w s s m s s w'],
            [-5, 'p p w s s w p p'],
            [-5, 'r p s p s p r'],
            [-6, 'm w s w p s w m'],
            [-6, 'r s p r w s r'],
            [-6, 'd r p p m d']
        ]
    },
    {
        id: 'fortress',
        name: 'Fortress',
        players: 6,
        requires: [Module.Trade],
        rows: [
            [0, 'p r p m s s s m p r p'],
            [0, 'p w w m0 s s m3 w w p'],
            [-1, 'r d r m o o o m r d r'],
            [-1, 'w p m o c c o m p w'],
            [-2, 'r p m o c o c o m p r'],
            [-2, 'w p m o c c o m p w'],
            [-3, 'r d r m o o o m r d r'],
            [-3, 'p w w m0 s s m3 w w p'],
            [-4, 'p r p m s s s m p r p']
        ],
        homes: { groups: [['2,0'], ['8,0'], ['-1,4'], ['7,4'], ['-2,8'], ['4,8']] }
    }
]
