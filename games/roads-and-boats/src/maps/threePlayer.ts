import { Module } from '../components/modules.js'
import { Terrain } from '../components/terrain.js'
import { PASTURES_SINK, type Scenario } from './scenario.js'

export const THREE_PLAYER_MAPS: readonly Scenario[] = [
    {
        id: 'the-triangle',
        name: 'The Triangle',
        players: 3,
        firstRow: -1,
        rows: [
            [1, 'p w r p'],
            [0, 's s s s s'],
            [-1, 'p25 m r w p02 w13'],
            [-2, 'w15 r p p p25 r p14'],
            [-3, 's p04 p03 m3 m5 p m s'],
            [-4, 'p s w p m1 p r s p'],
            [-4, 'r s r p p14 w s w'],
            [-4, 'w s m r p24 s r'],
            [-4, 'p s p03 w35 s p']
        ],
        homes: { groups: [['0,6'], ['3,1'], ['-2,3']] }
    },
    {
        id: 'three-geese-aswimming',
        name: 'Three Geese Aswimming',
        players: 3,
        firstRow: -1,
        rows: [
            [1, 'd'],
            [-1, 'm s r w'],
            [-2, 'w w s p r'],
            [-3, 's p s s s s'],
            [-4, 'r s s m s p w'],
            [-5, 'w p s m m s w m'],
            [-5, 'r s s s s s s'],
            [-6, 'd s w p s p r d'],
            [-5, 'm w s r w']
        ],
        homes: { groups: [['1,1'], ['-4,4'], ['-1,6']] }
    },
    {
        id: 'across-the-sand-deserts',
        name: 'Across the Sand, Deserts',
        players: 3,
        rows: [
            [0, 'm r m w w m r m'],
            [0, 's s s s s s s'],
            [-1, 'w d d m m d d'],
            [-1, 's s d r d s s'],
            [-2, 'p p s d d s p p'],
            [-2, 'w s p w p s w'],
            [-3, 'r w s r r s w r'],
            [-3, 'w s d d d s w'],
            [-4, 'p w w r r w w p']
        ],
        homes: { notOnRow: 0 }
    },
    {
        id: 'across-the-sand-pastures',
        name: 'Across the Sand, Pastures',
        players: 3,
        rows: [
            [0, 'm r m w w m r m'],
            [0, 's s s s s s s'],
            [-1, 'w d d m m d d'],
            [-1, 's s d r d s s'],
            [-2, 'p p s p p s p p'],
            [-2, 'w s p w p s w'],
            [-3, 'r w s r r s w r'],
            [-3, 'w s d d d s w'],
            [-4, 'p w w r r w w p']
        ],
        homes: { notOnRow: 0 }
    },
    {
        id: 'mississippi',
        name: 'Mississippi',
        players: 3,
        rows: [
            [0, 'p r r d m m m'],
            [-1, 'w p p12 p d p02 p03 m3'],
            [-1, 'p01 w35 p024 p03 d35 m m'],
            [-1, 'p24 r15 d m s d'],
            [-2, 'w25 w p14 d d d'],
            [-3, 'w15 s w p14 d r r12'],
            [-3, 's s m2 w24 w12 r25 p14'],
            [-4, 'p d s w25 w25 p45 p s'],
            [-4, 'm d d05 p35 m0 p03 s']
        ],
        homes: { groups: [['0,4', '1,0'], ['1,1'], ['1,7']] }
    },
    {
        id: 'egypt',
        name: 'Egypt',
        players: 3,
        rows: [
            [0, 'm1 m m m'],
            [-1, 'm d04 p23 d d p w'],
            [-1, 'm p05 p23 d w w s'],
            [-1, 'm p15 d d r p s'],
            [-2, 'm d p04 p13 d d s'],
            [-2, 'd d d p024 r13 d s'],
            [-3, 'r w d w15 p s s'],
            [-4, 'p w p d w14 s w w'],
            [-4, 'w s s s s w m']
        ]
    },
    {
        id: 'great-lakes',
        name: 'Great Lakes',
        players: 3,
        rows: [
            [0, 'd d m d m d d'],
            [-1, 'm s s m m s s m'],
            [-1, 'm1 m s r s m m2'],
            [-1, 'p14 w s s w p25'],
            [-2, 'w p14 s r s p25 w'],
            [-3, 'w s s w w s s w'],
            [-3, 'w s w r w s w'],
            [-4, 'r p s w w s p r'],
            [-4, 'w r d p d r w']
        ]
    },
    {
        id: 'worlds-apart',
        name: 'Worlds Apart',
        players: 3,
        firstRow: -2,
        rows: [
            [4, 'r m'],
            [2, 'd m p w'],
            [0, 'd . d w m p'],
            [-2, 'r m d . p p p'],
            [-3, 'm p w p'],
            [-3, 'w m p . p d d'],
            [-3, 'p p . p w m'],
            [-1, 'p m p r'],
            [-1, 'p w m']
        ]
    },
    {
        id: 'lago-titicaca',
        name: 'Lago Titicaca',
        players: 3,
        requires: [Module.FundamentalResearch, Module.Planes, Module.Bombs],
        rows: [
            [0, 'r s s s s s r'],
            [0, 's w w w w s s'],
            [-1, 's r p m s w w s'],
            [-1, 's m m s m p r15'],
            [-1, 's m m m m m s'],
            [-2, 'r s w w p s s'],
            [-2, 'w s r p s r'],
            [-1, 's s s w']
        ]
    },
    {
        id: 'inland-navigation',
        name: 'Inland Navigation',
        players: 3,
        firstRow: -4,
        rows: [
            [-1, 'w w p . r m w'],
            [-2, 'p s p03 s s r s p'],
            [-3, 'p s s p s w14 s s p'],
            [-4, 'w s s s w15 m s s s w'],
            [-4, 'm r w25 m p024 w13 p p25 w'],
            [-4, 'r s s w35 m s s p'],
            [-3, 's p s p03 s'],
            [-4, 'p p14 s s r r'],
            [-4, 'w s s s m'],
            [-4, 'w p p w']
        ],
        homes: { groups: [['-2,-3'], ['5,-2'], ['-3,5']] }
    },
    {
        id: 'sticks-stones',
        name: 'Sticks & Stones',
        players: 3,
        firstRow: -4,
        rows: [
            [-1, 'm . . r . w'],
            [-1, 's w p s r w'],
            [-2, 'w s s p s s s w'],
            [-2, 's m s s r m s s m'],
            [-3, 'w s r p p s s w'],
            [-4, 'w r s s p s p p'],
            [-3, 's p s r s s r'],
            [-4, 'r p s m s r'],
            [-3, 'w s s w w'],
            [-3, 's w'],
            [-4, 'm']
        ],
        homes: { groups: [['1,-3'], ['3,1'], ['-3,3']] }
    },
    {
        id: 'entangled',
        name: 'Entangled',
        players: 3,
        requires: [Module.Planes, Module.Bombs],
        rows: [
            [0, 'm m r s s m d m'],
            [0, 'w w s m p s w'],
            [-1, 'd s s s r w s d'],
            [-1, 'm w p d p s r'],
            [-2, 's p r d d s s r'],
            [-2, 's m s p r m s'],
            [-3, 'r s s s w p s m'],
            [-3, 's d d s s m s'],
            [-4, 'r w w m r d m w']
        ]
    },
    {
        id: 'finland',
        name: 'Finland',
        players: 3,
        requires: [Module.Planes],
        rows: [
            [0, 'm2 m s m s m m1'],
            [-1, 'p15 s m m1 m m s p24'],
            [-1, 'w14 m s p14 s m w25'],
            [-1, 's w w02 w34 w s'],
            [-2, 'w w s d s w w'],
            [-3, 'w24 s d w w d s w15'],
            [-3, 'p s d w d s p'],
            [-4, 'r p s p p s p r'],
            [-4, 'w w w r w w w']
        ],
        homes: { onlyOn: [Terrain.Pasture, Terrain.Rock] }
    },
    {
        id: 'atlantis',
        name: 'Atlantis',
        players: 3,
        rows: [
            [1, 's s s'],
            [0, 'w p25 w p p'],
            [-1, 'w p25 r m m p12 w'],
            [-1, 'p05 m3 d d m5 p14 w'],
            [-2, 'p m d d d r p14 s'],
            [-2, 'p m d d m w s'],
            [-3, 's w r m1 m p s'],
            [-3, 's p03 p03 p34 p'],
            [-3, 's w w']
        ],
        irrigation: PASTURES_SINK
    },
    {
        id: 'aral',
        name: 'Aral',
        players: 3,
        rows: [
            [3, 'm m'],
            [2, 'm s m'],
            [0, 'p m s s m p'],
            [0, 'd s m s d'],
            [-2, 'd s s s s s s d'],
            [-2, 'w d d s d d w'],
            [-3, 'r p r p25 p14 r p r'],
            [-3, 'w p02 w35 p r04 p13 w'],
            [-4, 'm0 w35 m r w w w04 m3']
        ],
        homes: { groups: [['-2,6'], ['0,7'], ['3,6']] },
        irrigation: {
            into: { [Terrain.Desert]: Terrain.Pasture, [Terrain.Sea]: Terrain.Desert },
            except: ['1,5']
        }
    }
]
