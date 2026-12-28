import { Module } from '../components/modules.js'
import { Terrain } from '../components/terrain.js'
import type { Scenario } from './scenario.js'

export const FIVE_PLAYER_MAPS: readonly Scenario[] = [
    {
        id: 'rings',
        name: 'Rings',
        players: 5,
        firstRow: -3,
        rows: [
            [6, 'r w'],
            [4, 'm r p w'],
            [2, 'm s s s s w'],
            [0, 'r r s d p m s m'],
            [-1, 'w p s p m p s s r'],
            [-1, 'w s m p p m s p r'],
            [-1, 'w s s m s s w w w'],
            [-1, 'm s s s p r m'],
            [-1, 'r p w r w w'],
            [-1, 'r w m w'],
            [-1, 'w']
        ],
        homes: { groups: [['0,1'], ['6,-2'], ['0,5'], ['3,4'], ['6,2']] }
    },
    {
        id: 'disneyland',
        name: 'Disneyland',
        players: 5,
        requires: [Module.Planes, Module.Bombs],
        rows: [
            [0, 'm w s s s w m'],
            [-1, 'm w s p p s w m'],
            [-1, 's s r p r s s'],
            [-2, 's p r w w r p s'],
            [-2, 'p p w d w p p'],
            [-3, 'w r w s s w r w'],
            [-3, 'r d d s d d r'],
            [-4, 'p p w s s w p p'],
            [-4, 'p r m m m r p']
        ],
        homes: { groups: [['2,2'], ['-1,4'], ['-3,7'], ['3,4'], ['2,7']] },
        rails: [
            '1,0:0',
            '2,0:1',
            '2,1:0',
            '4,0:2',
            '4,0:0',
            '5,0:1',
            '5,1:1',
            '5,2:1',
            '5,3:2',
            '4,4:1',
            '4,5:2',
            '2,6:0',
            '2,6:2',
            '0,7:0',
            '-1,7:0',
            '-2,7:0',
            '-2,6:1',
            '-3,6:0',
            '-3,5:1',
            '-2,4:2',
            '-2,3:1',
            '-1,2:2',
            '0,1:2',
            '1,0:2'
        ]
    },
    {
        id: 'differences',
        name: 'Differences',
        players: 5,
        requires: [Module.Planes, Module.Bombs],
        rows: [
            [0, 'm0 w23 r m w w r s'],
            [0, 'w25 p s s p12 p w'],
            [-1, 'r05 p03 s p01 d35 s s w'],
            [-1, 's s p12 m4 w m m'],
            [-2, 's s d45 m4 m s m r'],
            [-2, 'p d d w w m p'],
            [-3, 'w p d s s s w m'],
            [-3, 'p r d p r r s'],
            [-4, 'm w p r w r w m']
        ]
    },
    {
        id: 'rings-etcetera',
        name: 'Rings (&Cetera)',
        players: 5,
        requires: [
            Module.Electricity,
            Module.Management,
            Module.Art,
            Module.Trade,
            Module.FundamentalResearch,
            Module.Planes,
            Module.Bombs
        ],
        rows: [
            [0, 'm r w w . w'],
            [-2, 'w r p s s r r'],
            [-3, 'w s s s m s p'],
            [-3, 'r s m p p s m'],
            [-4, 'm p s p m m s w'],
            [-4, 'r s m p p s m'],
            [-5, 'w s s s m s p'],
            [-5, 'w r p s s r r'],
            [-4, 'm r w w . w']
        ],
        homes: { groups: [['0,0'], ['5,0'], ['-4,4'], ['-4,8'], ['1,8']] }
    },
    {
        id: 'rondvaart',
        name: 'Rondvaart',
        players: 5,
        requires: [Module.Art, Module.FundamentalResearch],
        rows: [
            [0, 's s s s s s s s'],
            [-1, 's w w r p25 d m w s'],
            [-2, 's r p02 m3 p15 r m r p s'],
            [-2, 's w25 r w m4 w m r s'],
            [-3, 's r25 m w w p p d r s'],
            [-3, 's w p r r s m1 p12 s'],
            [-4, 's r p m r s m w45 r24 s'],
            [-4, 's d m m s p01 w03 p35 s'],
            [-4, 's s s s s s s s']
        ],
        homes: { groups: [['0,2'], ['6,2'], ['2,4'], ['-2,6'], ['3,7']] }
    },
    {
        id: 'conflicts',
        name: 'Conflicts',
        players: 5,
        requires: [Module.Electricity, Module.Management, Module.FundamentalResearch],
        rows: [
            [0, 's m'],
            [-3, 'o o o r p'],
            [-5, 'o w s s m w o'],
            [-6, 'p w o s o o w o'],
            [-7, 'm r m o o s m r m'],
            [-7, 'o w o s o o w p d'],
            [-8, 'd o w m o m w o d'],
            [-8, 'd p r w w r o d'],
            [-8, 'd m o o p m d']
        ],
        homes: { onOrNextTo: Terrain.Pasture }
    }
]
