import { Ability, RailroadId } from '@tabletop/preussische-ostbahn'

export type RailroadStyle = {
    fill: string
    text: string
    initial: string
}

const PAPER = [0xf7, 0xf2, 0xe4]

export function homeTint(fill: string): string {
    const channels = [1, 3, 5].map((start) => parseInt(fill.slice(start, start + 2), 16))
    const mixed = channels.map((value, index) => Math.round(value * 0.45 + PAPER[index] * 0.55))
    return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

const BLACK = { fill: '#232323', text: '#f4efe0' }
const BROWN = { fill: '#6e3b1e', text: '#f4efe0' }
const ORANGE = { fill: '#e07a1f', text: '#26170a' }
const BLUE = { fill: '#2f6db5', text: '#f4efe0' }
const YELLOW = { fill: '#e8c51e', text: '#2b2418' }
const RED = { fill: '#c4302b', text: '#f4efe0' }
const PURPLE = { fill: '#5a3d8f', text: '#f4efe0' }
const GREEN = { fill: '#2e7d4a', text: '#f4efe0' }

export const RAILROAD_STYLES: Record<RailroadId, RailroadStyle> = {
    [RailroadId.Ostbahn]: { ...BLACK, initial: 'PO' },
    [RailroadId.Niederschlesische]: { ...BROWN, initial: 'NS' },
    [RailroadId.Saechsische]: { ...ORANGE, initial: 'SÄ' },
    [RailroadId.Bayerische]: { ...BLUE, initial: 'BY' },
    [RailroadId.MainWeser]: { ...YELLOW, initial: 'MW' },
    [RailroadId.Badische]: { ...RED, initial: 'BD' },
    [RailroadId.KolnMindener]: { ...PURPLE, initial: 'KM' },
    [RailroadId.BerlinHamburger]: { ...GREEN, initial: 'BH' },
    [RailroadId.Bordeaux]: { ...BLACK, initial: 'BX' },
    [RailroadId.Marseille]: { ...BROWN, initial: 'MA' },
    [RailroadId.StEtienne]: { ...YELLOW, initial: 'SE' },
    [RailroadId.Strasbourg]: { ...BLUE, initial: 'SB' },
    [RailroadId.Thionville]: { ...PURPLE, initial: 'TH' },
    [RailroadId.Lille]: { ...ORANGE, initial: 'LI' },
    [RailroadId.Rouen]: { ...GREEN, initial: 'RO' },
    [RailroadId.Rennes]: { ...RED, initial: 'RE' },
    [RailroadId.Naranja]: { ...ORANGE, initial: 'NA' },
    [RailroadId.Morado]: { ...PURPLE, initial: 'MO' },
    [RailroadId.Verde]: { ...GREEN, initial: 'VE' },
    [RailroadId.Amarillo]: { ...YELLOW, initial: 'AM' },
    [RailroadId.Rojo]: { ...RED, initial: 'RO' },
    [RailroadId.Azul]: { ...BLUE, initial: 'AZ' },
    [RailroadId.Marron]: { ...BROWN, initial: 'MA' },
    [RailroadId.Negro]: { ...BLACK, initial: 'NE' }
}

export const ABILITY_LABELS: Record<Ability, string> = {
    [Ability.FourTrack]: '4 Track',
    [Ability.NoCityPenalty]: 'No City Penalty',
    [Ability.TwoTrack]: '2 Track',
    [Ability.CheaperTrack]: '−1 Cost',
    [Ability.CheaperRoughTrack]: '−1 Hills & Mountains',
    [Ability.DearerTrack]: '+1 Cost',
    [Ability.DoubleCity]: 'Double City',
    [Ability.CityBonus]: '+1 per 3 Cities',
    [Ability.FreeRural]: 'Free Rural',
    [Ability.FiveDollarMax]: '$5 Max',
    [Ability.MustConnect]: 'Must Connect'
}
