import { Color } from '@tabletop/common'
import { KingdomId, Terrain } from '@tabletop/ur-1830-bc'

// The inlays of the Standard of Ur: lapis, shell, red limestone and bitumen, over unbaked clay.
export const Ink = {
    // The printed board's surround: dark chocolate, its lettering in ochre.
    earth: '#3e2419',
    earthInk: '#d9a24e',
    bitumen: '#2b2420',
    lapis: '#24457e',
    lapisDeep: '#1a335f',
    shell: '#f1e8d4',
    carnelian: '#b2452c',
    gold: '#c8a03c',
    clay: '#d9bf94',
    clayDark: '#b99a6c',
    river: '#2f5d9e',
    riverBed: '#a9c4cc',
    canal: '#5fa3c8'
} as const

export const TerrainFill: Record<Terrain, string> = {
    [Terrain.Hills]: '#c99079',
    [Terrain.Forest]: '#86a05f',
    [Terrain.Savannah]: '#c4c983',
    [Terrain.Desert]: '#ead9ac',
    [Terrain.River]: '#a9c4cc'
}

// The marks drawn over each land type, a shade of its fill.
export const TerrainMark: Record<Terrain, string> = {
    [Terrain.Hills]: '#a96c57',
    [Terrain.Forest]: '#4f6e37',
    [Terrain.Savannah]: '#8f9a4f',
    [Terrain.Desert]: '#c8ae72',
    [Terrain.River]: '#8fb0ba'
}

// The board's state colours.
export const KingdomColor: Record<KingdomId, string> = {
    [KingdomId.Akkad]: '#8d8a84',
    [KingdomId.Babylon]: '#2f62b0',
    [KingdomId.Elam]: '#3e9450',
    [KingdomId.Persia]: '#1f1b19',
    [KingdomId.Sumer]: '#e0b42a',
    [KingdomId.Urartu]: '#bf3a2b'
}

// Ink on a state's colour.
export const KingdomInk: Record<KingdomId, string> = {
    [KingdomId.Akkad]: '#1f1b19',
    [KingdomId.Babylon]: '#f1e8d4',
    [KingdomId.Elam]: '#f1e8d4',
    [KingdomId.Persia]: '#f1e8d4',
    [KingdomId.Sumer]: '#1f1b19',
    [KingdomId.Urartu]: '#f1e8d4'
}

// The players' seals.
export const SealFill: Partial<Record<Color, string>> = {
    [Color.Yellow]: '#d9a647',
    [Color.Pink]: '#f1c3d6',
    [Color.Blue]: '#b8dbe6',
    [Color.Gray]: '#b3ad74',
    [Color.White]: '#efdcb8',
    [Color.Green]: '#c9de62'
}

export const SealInk: Partial<Record<Color, string>> = {
    [Color.Yellow]: '#2b2420',
    [Color.Pink]: '#2b2420',
    [Color.Blue]: '#2b2420',
    [Color.Gray]: '#2b2420',
    [Color.White]: '#2b2420',
    [Color.Green]: '#2b2420'
}

// A marker's printed edge, a shade darker than its card.
export const SealEdge: Partial<Record<Color, string>> = {
    [Color.Yellow]: '#9c7224',
    [Color.Pink]: '#b57f97',
    [Color.Blue]: '#6f9fb0',
    [Color.Gray]: '#7a7444',
    [Color.White]: '#ad9568',
    [Color.Green]: '#879c2c'
}
