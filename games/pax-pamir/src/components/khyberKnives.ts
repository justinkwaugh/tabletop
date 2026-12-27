import type { CardDefinition } from './cards.js'
import { Empire } from './empires.js'
import { Impact, Mode, SpecialAction } from './modes.js'
import { Region } from './regions.js'

// The cards of the Khyber Knives expansion. They print the numbers 94 to 147, which the Loyalty and
// Topple cards have already, so here each is known by a hundred more than it prints.

export const KHYBER_KNIVES_CARDS: readonly CardDefinition[] = [
    {
        id: 209,
        name: 'Zorawar Singh Kahluria',
        region: Region.Punjab,
        mode: Mode.Military,
        rank: 2,
        impacts: [],
        actions: [SpecialAction.Campaign, SpecialAction.Travel]
    },
    {
        id: 212,
        name: 'Joseph Wolff',
        region: Region.Persia,
        mode: Mode.Intelligence,
        rank: 2,
        patriot: Empire.British,
        prize: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Travel, SpecialAction.Gift]
    },
    {
        id: 227,
        name: 'Hazara Chiefs',
        region: Region.Herat,
        mode: Mode.Political,
        rank: 2,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Tax]
    },
    {
        id: 236,
        name: 'Andar Chiefs',
        region: Region.Kandahar,
        mode: Mode.Political,
        rank: 2,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Campaign]
    },
    {
        id: 242,
        name: 'Sir John Keane',
        region: Region.Kandahar,
        mode: Mode.Military,
        rank: 1,
        patriot: Empire.British,
        prize: Empire.Russian,
        impacts: [],
        actions: [SpecialAction.Campaign]
    },
    {
        id: 243,
        name: 'Harry Flashman',
        region: Region.Punjab,
        mode: Mode.Intelligence,
        rank: 2,
        impacts: [],
        actions: [SpecialAction.Travel, SpecialAction.CounterEspionage]
    },
    {
        id: 246,
        name: 'Maqpon Dynasty',
        region: Region.Punjab,
        mode: Mode.Political,
        rank: 2,
        impacts: [Impact.Leveraged],
        actions: []
    }
]

export enum Headline {
    SplendidIsolation = 194,
    RussoTurkishWar = 195,
    LadySaleCaptured = 196,
    WomenOfKabul = 197,
    PashtunwaliResurgent = 198,
    ChishtiOrderResurgent = 199,
    NaqshbandiResurgent = 200,
    OutrageInKabul = 201,
    SlaveryAbolitionAct = 202,
    ConfidenceFailure = 203,
    PersianImperialism = 204,
    FamineInIndia = 205,
    BenignNeglect = 206,
    TranscaspianIsolationism = 207,
    PersianIsolationism = 208,
    RiotsInKabul = 210,
    BadWeather = 211,
    EuropeFrustrated = 213,
    IncreasingOverhead = 214,
    BritainRecoils = 215
}

export const HEADLINE_NAMES: Record<Headline, string> = {
    [Headline.SplendidIsolation]: 'Splendid Isolation',
    [Headline.RussoTurkishWar]: 'Russo-Turkish War',
    [Headline.LadySaleCaptured]: 'Lady Sale Captured',
    [Headline.WomenOfKabul]: 'Women of Kabul',
    [Headline.PashtunwaliResurgent]: 'Pashtunwali Resurgent',
    [Headline.ChishtiOrderResurgent]: 'Chishti Order Resurgent',
    [Headline.NaqshbandiResurgent]: 'Naqshbandi Resurgent',
    [Headline.OutrageInKabul]: 'Outrage in Kabul',
    [Headline.SlaveryAbolitionAct]: 'Slavery Abolition Act of 1833',
    [Headline.ConfidenceFailure]: 'Confidence Failure',
    [Headline.PersianImperialism]: 'Persian Imperialism',
    [Headline.FamineInIndia]: 'Famine in India',
    [Headline.BenignNeglect]: 'Benign Neglect',
    [Headline.TranscaspianIsolationism]: 'Transcaspian Isolationism',
    [Headline.PersianIsolationism]: 'Persian Isolationism',
    [Headline.RiotsInKabul]: 'Riots in Kabul',
    [Headline.BadWeather]: 'Bad Weather',
    [Headline.EuropeFrustrated]: 'Europe Frustrated',
    [Headline.IncreasingOverhead]: 'Increasing Overhead',
    [Headline.BritainRecoils]: 'Britain Recoils'
}

export const HEADLINES: readonly Headline[] = Object.values(Headline).filter(
    (value) => typeof value === 'number'
)

export function asHeadline(cardId: number): Headline | undefined {
    return HEADLINES.find((headline) => headline === cardId)
}

// The regions a Headline closes to new cards for as long as it is in force.
export const ISOLATED_BY: ReadonlyMap<Headline, Region> = new Map([
    [Headline.TranscaspianIsolationism, Region.Transcaspian],
    [Headline.PersianIsolationism, Region.Persia]
])

// The Headlines that keep everybody's rupees until the next Topple.
export const RESURGENTS: readonly Headline[] = [
    Headline.PashtunwaliResurgent,
    Headline.ChishtiOrderResurgent,
    Headline.NaqshbandiResurgent
]

// Headlines bought or gone from the market before the weather clears.
export const BAD_WEATHER_HEADLINES = 3

export enum Capability {
    SistaniPirates = 216,
    Propaganda = 217,
    Conscription = 218,
    GhilzaiOutreach = 219,
    Hiding = 220,
    SpyRecruiter = 221,
    Dungeon = 222,
    TerrorTactics = 223,
    CriticalIntelligence = 224,
    LegendaryVictory = 225,
    DynastyBuilding = 226,
    KohINoor = 228,
    Trustworthy = 229,
    LogisticalInnovations = 230,
    SupplyRaid = 231,
    ManOnTheInside = 232,
    KhyberPirates = 233,
    IntelligenceInfrastructure = 234,
    SafeHouse = 235,
    StrangeBedfellows = 237,
    CharismaticCourtiers = 238,
    ClaimOfAncientLineage = 239,
    Harem = 240,
    ReputationForCruelty = 241,
    Jihad = 244,
    GuerrillaWarfare = 245,
    PoliticalMachine = 247
}

export enum CapabilityKind {
    Persistent = 'persistent',
    Action = 'action',
    Interrupt = 'interrupt',
    Topple = 'topple'
}

export type Stars = Partial<Record<Mode, number>>

export type CapabilityDefinition = {
    name: string
    kind: CapabilityKind
    // The stars its owner needs to wake it; the others wake by something that happens.
    stars?: Stars
}

const { Military, Intelligence, Political, Economic } = Mode

export const CAPABILITY_CARDS: Record<Capability, CapabilityDefinition> = {
    [Capability.SistaniPirates]: {
        name: 'Sistani Pirates',
        kind: CapabilityKind.Persistent,
        stars: { [Intelligence]: 2, [Military]: 1 }
    },
    [Capability.Propaganda]: {
        name: 'Propaganda',
        kind: CapabilityKind.Persistent,
        stars: { [Economic]: 3 }
    },
    [Capability.Conscription]: {
        name: 'Conscription',
        kind: CapabilityKind.Action,
        stars: { [Political]: 2, [Military]: 2 }
    },
    [Capability.GhilzaiOutreach]: {
        name: 'Ghilzai Outreach',
        kind: CapabilityKind.Action,
        stars: { [Economic]: 3 }
    },
    [Capability.Hiding]: {
        name: 'Hiding',
        kind: CapabilityKind.Action,
        stars: { [Intelligence]: 2, [Economic]: 1 }
    },
    [Capability.SpyRecruiter]: {
        name: 'Spy Recruiter',
        kind: CapabilityKind.Action,
        stars: { [Intelligence]: 1, [Economic]: 2 }
    },
    [Capability.Dungeon]: { name: 'Dungeon', kind: CapabilityKind.Action },
    [Capability.TerrorTactics]: {
        name: 'Terror Tactics',
        kind: CapabilityKind.Action,
        stars: { [Military]: 3 }
    },
    [Capability.CriticalIntelligence]: {
        name: 'Critical Intelligence',
        kind: CapabilityKind.Topple
    },
    [Capability.LegendaryVictory]: { name: 'Legendary Victory', kind: CapabilityKind.Topple },
    [Capability.DynastyBuilding]: {
        name: 'Dynasty Building',
        kind: CapabilityKind.Topple,
        stars: { [Political]: 2, [Economic]: 2 }
    },
    [Capability.KohINoor]: { name: 'Koh-i-Noor', kind: CapabilityKind.Topple },
    [Capability.Trustworthy]: { name: 'Trustworthy', kind: CapabilityKind.Topple },
    [Capability.LogisticalInnovations]: {
        name: 'Logistical Innovations',
        kind: CapabilityKind.Topple,
        stars: { [Economic]: 1, [Military]: 1, [Political]: 1, [Intelligence]: 1 }
    },
    [Capability.SupplyRaid]: {
        name: 'Supply Raid',
        kind: CapabilityKind.Interrupt,
        stars: { [Intelligence]: 3 }
    },
    [Capability.ManOnTheInside]: {
        name: 'Man on the Inside',
        kind: CapabilityKind.Interrupt,
        stars: { [Intelligence]: 3 }
    },
    [Capability.KhyberPirates]: {
        name: 'Khyber Pirates',
        kind: CapabilityKind.Persistent,
        stars: { [Military]: 3 }
    },
    [Capability.IntelligenceInfrastructure]: {
        name: 'Intelligence Infrastructure',
        kind: CapabilityKind.Persistent,
        stars: { [Economic]: 2, [Intelligence]: 2 }
    },
    [Capability.SafeHouse]: {
        name: 'Safe House',
        kind: CapabilityKind.Persistent,
        stars: { [Intelligence]: 4 }
    },
    [Capability.StrangeBedfellows]: {
        name: 'Strange Bedfellows',
        kind: CapabilityKind.Persistent
    },
    [Capability.CharismaticCourtiers]: {
        name: 'Charismatic Courtiers',
        kind: CapabilityKind.Persistent,
        stars: { [Economic]: 3 }
    },
    [Capability.ClaimOfAncientLineage]: {
        name: 'Claim of Ancient Lineage',
        kind: CapabilityKind.Persistent,
        stars: { [Political]: 3 }
    },
    [Capability.Harem]: {
        name: 'Harem',
        kind: CapabilityKind.Persistent,
        stars: { [Economic]: 4 }
    },
    [Capability.ReputationForCruelty]: {
        name: 'Reputation for Cruelty',
        kind: CapabilityKind.Persistent,
        stars: { [Military]: 3 }
    },
    [Capability.Jihad]: {
        name: 'Jihad',
        kind: CapabilityKind.Persistent,
        stars: { [Political]: 3 }
    },
    [Capability.GuerrillaWarfare]: {
        name: 'Guerrilla Warfare',
        kind: CapabilityKind.Persistent,
        stars: { [Political]: 2, [Economic]: 1 }
    },
    [Capability.PoliticalMachine]: {
        name: 'Political Machine',
        kind: CapabilityKind.Persistent,
        stars: { [Economic]: 1, [Military]: 1, [Political]: 1, [Intelligence]: 1 }
    }
}

export const CAPABILITIES: readonly Capability[] = Object.values(Capability).filter(
    (value) => typeof value === 'number'
)

export function asCapability(cardId: number): Capability | undefined {
    return CAPABILITIES.find((capability) => capability === cardId)
}

// The regions whose Commerce each band of pirates preys on.
export const PIRATE_WATERS: ReadonlyMap<Capability, readonly Region[]> = new Map([
    [Capability.SistaniPirates, [Region.Persia, Region.Herat]],
    [Capability.KhyberPirates, [Region.Kabul, Region.Punjab]]
])

export const BEDFELLOWS_REGIONS_NEEDED = 4
export const LEGENDARY_VICTORY_UNITS = 4

// Rule J2.3, and the most the expansion's cylinders allow (J1.2).
export const STARTING_POOLS: Record<Empire, number> = {
    [Empire.British]: 10,
    [Empire.Russian]: 8,
    [Empire.Afghan]: 6
}
export const LARGEST_POOLS: Record<Empire, number> = {
    [Empire.British]: 14,
    [Empire.Russian]: 12,
    [Empire.Afghan]: 12
}

export const KHYBER_KNIVES_DECK: readonly number[] = [
    ...KHYBER_KNIVES_CARDS.map((card) => card.id),
    ...HEADLINES,
    ...CAPABILITIES
]
