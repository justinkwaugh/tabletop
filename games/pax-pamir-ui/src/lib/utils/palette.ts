import { Color } from '@tabletop/common'
import { Empire, Mode, Region } from '@tabletop/pax-pamir'
import { PaxSeatPalette } from '../definitions/seatPalette.js'

// A wooden piece in three flat tones: its lit top, its face and its shaded side.
export type PieceTones = { top: string; face: string; side: string; ink: string }

const SEAT_TONES: Partial<Record<Color, Omit<PieceTones, 'ink'>>> = {
    [Color.White]: { top: '#fbf6ea', face: '#e6ddcc', side: '#bfb39c' },
    [Color.Black]: { top: '#5a5054', face: '#393136', side: '#1d181b' },
    [Color.Orange]: { top: '#ec9450', face: '#d9742a', side: '#a4521a' },
    [Color.Yellow]: { top: '#f3d666', face: '#e3be3a', side: '#a98a1c' },
    [Color.Purple]: { top: '#9c72bd', face: '#7a4d9e', side: '#543170' }
}

export function seatTones(color: Color): PieceTones {
    const tones = SEAT_TONES[color] ?? { top: '#b3a29a', face: '#8f7d76', side: '#64544e' }
    return { ...tones, ink: PaxSeatPalette[color]?.text ?? '#f1e6d3' }
}

export const EMPIRE_TONES: Record<Empire, PieceTones> = {
    [Empire.British]: { top: '#e8605a', face: '#cf2b2c', side: '#951b1f', ink: '#ffffff' },
    [Empire.Russian]: { top: '#4a94cf', face: '#0f6cb3', side: '#0a4877', ink: '#ffffff' },
    [Empire.Afghan]: { top: '#4bae72', face: '#1c8a48', side: '#105a2e', ink: '#ffffff' }
}

export const EMPIRE_COLORS: Record<Empire, string> = {
    [Empire.British]: '#cf2b2c',
    [Empire.Russian]: '#0f6cb3',
    [Empire.Afghan]: '#1c8a48'
}

export const MODE_COLORS: Record<Mode, string> = {
    [Mode.Military]: '#8f1b1f',
    [Mode.Intelligence]: '#3a8fc2',
    [Mode.Political]: '#67429a',
    [Mode.Economic]: '#d59b1c'
}

export const REGION_COLORS: Record<Region, string> = {
    [Region.Transcaspian]: '#a8dcec',
    [Region.Kabul]: '#f8efae',
    [Region.Punjab]: '#efbcc6',
    [Region.Persia]: '#c3c4dc',
    [Region.Herat]: '#e8d8ec',
    [Region.Kandahar]: '#f7cd8f'
}
