import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

const Char = '#17110e'
const Bone = '#f0e4cd'

// The five empires' colours as their plaques are printed.
export const ZimbabweSeatPalette: PlayerColorPalette = {
    [Color.Red]: { fill: '#c5392e', text: Bone, contrast: Bone },
    [Color.Yellow]: { fill: '#e4b61f', text: Char, contrast: Char },
    [Color.Green]: { fill: '#2f9550', text: Bone, contrast: Bone },
    [Color.White]: { fill: '#ede5d3', text: Char, contrast: Char },
    [Color.Black]: { fill: '#241e1b', text: Bone, contrast: Bone }
}
