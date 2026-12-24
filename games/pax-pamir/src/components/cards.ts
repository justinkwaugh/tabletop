import { assertExists } from '@tabletop/common'
import { Empire } from './empires.js'
import {
    CAPABILITY_CARDS,
    HEADLINE_NAMES,
    KHYBER_KNIVES_CARDS,
    asCapability,
    asHeadline
} from './khyberKnives.js'
import { Impact, Mode, SpecialAction } from './modes.js'
import { Region } from './regions.js'

// The most stars a card shows, or can act with.
export const HIGHEST_RANK = 3

// A card is known by the number printed on it.
export type CardDefinition = {
    id: number
    name: string
    region: Region
    mode: Mode
    rank: number
    patriot?: Empire
    prize?: Empire
    regime?: Mode
    impacts: readonly Impact[]
    actions: readonly SpecialAction[]
}

export const CARDS: readonly CardDefinition[] = [
    {
        id: 1,
        name: 'Eldred Pottinger',
        region: Region.Punjab,
        mode: Mode.Intelligence,
        rank: 1,
        patriot: Empire.British,
        prize: Empire.Russian,
        impacts: [],
        actions: [SpecialAction.Assassinate, SpecialAction.Travel, SpecialAction.CounterEspionage]
    },
    {
        id: 2,
        name: 'Aga Mehdi',
        region: Region.Transcaspian,
        mode: Mode.Intelligence,
        rank: 1,
        impacts: [],
        actions: [SpecialAction.Assassinate, SpecialAction.Travel]
    },
    {
        id: 3,
        name: 'Claude Wade',
        region: Region.Persia,
        mode: Mode.Intelligence,
        rank: 2,
        impacts: [],
        actions: [SpecialAction.CounterEspionage, SpecialAction.Travel]
    },
    {
        id: 4,
        name: 'Ghaem Magham Farahani',
        region: Region.Persia,
        mode: Mode.Intelligence,
        rank: 3,
        impacts: [],
        actions: [SpecialAction.Assassinate, SpecialAction.Travel]
    },
    {
        id: 5,
        name: 'Prince Akbar Khan',
        region: Region.Kabul,
        mode: Mode.Intelligence,
        rank: 2,
        patriot: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Assassinate, SpecialAction.Travel, SpecialAction.Campaign]
    },
    {
        id: 6,
        name: 'William Hay Macnaghten',
        region: Region.Kandahar,
        mode: Mode.Intelligence,
        rank: 1,
        patriot: Empire.British,
        prize: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Bribe, SpecialAction.Travel, SpecialAction.Campaign]
    },
    {
        id: 7,
        name: 'Alexander Burnes',
        region: Region.Punjab,
        mode: Mode.Intelligence,
        rank: 1,
        prize: Empire.Afghan,
        regime: Mode.Economic,
        impacts: [],
        actions: [SpecialAction.Bribe, SpecialAction.Travel]
    },
    {
        id: 8,
        name: 'George Hayward',
        region: Region.Punjab,
        mode: Mode.Intelligence,
        rank: 2,
        patriot: Empire.British,
        regime: Mode.Political,
        impacts: [],
        actions: [SpecialAction.Travel, SpecialAction.CounterEspionage]
    },
    {
        id: 9,
        name: 'Count Ivan Simonitch',
        region: Region.Persia,
        mode: Mode.Intelligence,
        rank: 2,
        patriot: Empire.Russian,
        prize: Empire.British,
        impacts: [],
        actions: [SpecialAction.CounterEspionage, SpecialAction.Travel, SpecialAction.Campaign]
    },
    {
        id: 10,
        name: 'William Moorcroft',
        region: Region.Kandahar,
        mode: Mode.Intelligence,
        rank: 1,
        prize: Empire.Russian,
        impacts: [],
        actions: [SpecialAction.Assassinate, SpecialAction.Travel, SpecialAction.CounterEspionage]
    },
    {
        id: 11,
        name: 'Arthur Conolly',
        region: Region.Transcaspian,
        mode: Mode.Intelligence,
        rank: 1,
        impacts: [],
        actions: [SpecialAction.CounterEspionage, SpecialAction.Travel]
    },
    {
        id: 12,
        name: 'Alexander Griboyedov',
        region: Region.Persia,
        mode: Mode.Intelligence,
        rank: 2,
        patriot: Empire.Russian,
        prize: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Bribe, SpecialAction.Travel]
    },
    {
        id: 13,
        name: 'Jan Prosper Witkiewicz',
        region: Region.Transcaspian,
        mode: Mode.Intelligence,
        rank: 2,
        impacts: [],
        actions: [SpecialAction.Bribe, SpecialAction.Travel]
    },
    {
        id: 14,
        name: 'Mohan Lal',
        region: Region.Kabul,
        mode: Mode.Intelligence,
        rank: 3,
        regime: Mode.Military,
        impacts: [],
        actions: [SpecialAction.Travel, SpecialAction.CounterEspionage]
    },
    {
        id: 15,
        name: 'Henry Rawlinson',
        region: Region.Punjab,
        mode: Mode.Intelligence,
        rank: 1,
        patriot: Empire.British,
        prize: Empire.Russian,
        regime: Mode.Economic,
        impacts: [],
        actions: [SpecialAction.Travel]
    },
    {
        id: 16,
        name: 'Imperial Surveyors',
        region: Region.Transcaspian,
        mode: Mode.Intelligence,
        rank: 1,
        impacts: [],
        actions: [SpecialAction.CounterEspionage, SpecialAction.Travel]
    },
    {
        id: 17,
        name: 'Charles Stoddart',
        region: Region.Kabul,
        mode: Mode.Intelligence,
        rank: 2,
        prize: Empire.Afghan,
        regime: Mode.Military,
        impacts: [],
        actions: [SpecialAction.Travel]
    },
    {
        id: 18,
        name: 'Bandits',
        region: Region.Herat,
        mode: Mode.Intelligence,
        rank: 2,
        impacts: [Impact.Leveraged],
        actions: [SpecialAction.Travel, SpecialAction.Assassinate]
    },
    {
        id: 19,
        name: 'Jean-François Allard',
        region: Region.Persia,
        mode: Mode.Intelligence,
        rank: 1,
        prize: Empire.British,
        regime: Mode.Military,
        impacts: [],
        actions: [SpecialAction.Travel, SpecialAction.Bribe]
    },
    {
        id: 20,
        name: 'Bukharan Jews',
        region: Region.Transcaspian,
        mode: Mode.Intelligence,
        rank: 1,
        prize: Empire.British,
        regime: Mode.Economic,
        impacts: [Impact.Leveraged],
        actions: []
    },
    {
        id: 21,
        name: 'Henry Pottinger',
        region: Region.Punjab,
        mode: Mode.Intelligence,
        rank: 1,
        patriot: Empire.British,
        prize: Empire.Russian,
        regime: Mode.Economic,
        impacts: [],
        actions: [SpecialAction.Travel]
    },
    {
        id: 22,
        name: 'Charles Masson',
        region: Region.Kandahar,
        mode: Mode.Intelligence,
        rank: 2,
        impacts: [],
        actions: [SpecialAction.CounterEspionage, SpecialAction.Travel]
    },
    {
        id: 23,
        name: 'Jan-Fishan Khan',
        region: Region.Kabul,
        mode: Mode.Intelligence,
        rank: 2,
        regime: Mode.Military,
        impacts: [],
        actions: [SpecialAction.Travel, SpecialAction.Assassinate]
    },
    {
        id: 24,
        name: 'Hari Singh Nalwa',
        region: Region.Punjab,
        mode: Mode.Military,
        rank: 2,
        regime: Mode.Political,
        impacts: [],
        actions: [SpecialAction.Campaign, SpecialAction.Tax]
    },
    {
        id: 25,
        name: 'Pashtun Mercenary',
        region: Region.Kandahar,
        mode: Mode.Military,
        rank: 1,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign]
    },
    {
        id: 26,
        name: 'Bala Hissar',
        region: Region.Kabul,
        mode: Mode.Military,
        rank: 1,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign]
    },
    {
        id: 27,
        name: 'Tajik Warband',
        region: Region.Herat,
        mode: Mode.Military,
        rank: 2,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign]
    },
    {
        id: 28,
        name: 'Persian Army',
        region: Region.Persia,
        mode: Mode.Military,
        rank: 2,
        regime: Mode.Intelligence,
        impacts: [],
        actions: [SpecialAction.Campaign, SpecialAction.Tax]
    },
    {
        id: 29,
        name: 'The Ark of Bukhara',
        region: Region.Transcaspian,
        mode: Mode.Military,
        rank: 2,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign]
    },
    {
        id: 30,
        name: 'Nomadic Warlord',
        region: Region.Herat,
        mode: Mode.Military,
        rank: 2,
        patriot: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign, SpecialAction.Assassinate]
    },
    {
        id: 31,
        name: 'Cossacks',
        region: Region.Transcaspian,
        mode: Mode.Military,
        rank: 1,
        patriot: Empire.Russian,
        prize: Empire.British,
        impacts: [Impact.Informants],
        actions: [SpecialAction.Tax, SpecialAction.Campaign]
    },
    {
        id: 32,
        name: 'British Regulars',
        region: Region.Kandahar,
        mode: Mode.Military,
        rank: 2,
        patriot: Empire.British,
        prize: Empire.Russian,
        impacts: [],
        actions: [SpecialAction.Campaign]
    },
    {
        id: 33,
        name: 'Shah’s Guard',
        region: Region.Persia,
        mode: Mode.Military,
        rank: 1,
        impacts: [Impact.Informants],
        actions: [SpecialAction.Campaign, SpecialAction.Tax]
    },
    {
        id: 34,
        name: 'Jezail Sharpshooters',
        region: Region.Kandahar,
        mode: Mode.Military,
        rank: 2,
        patriot: Empire.Afghan,
        regime: Mode.Political,
        impacts: [],
        actions: [SpecialAction.Campaign, SpecialAction.Assassinate]
    },
    {
        id: 35,
        name: 'India Pattern Flintlock',
        region: Region.Punjab,
        mode: Mode.Military,
        rank: 1,
        regime: Mode.Intelligence,
        impacts: [],
        actions: [SpecialAction.Campaign, SpecialAction.Tax]
    },
    {
        id: 36,
        name: 'Mysorean Rockets',
        region: Region.Punjab,
        mode: Mode.Military,
        rank: 2,
        prize: Empire.British,
        regime: Mode.Economic,
        impacts: [],
        actions: [SpecialAction.Campaign, SpecialAction.Tax]
    },
    {
        id: 37,
        name: 'Citadel of Ghazni',
        region: Region.Kabul,
        mode: Mode.Military,
        rank: 1,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign]
    },
    {
        id: 38,
        name: 'Akali Sikhs',
        region: Region.Punjab,
        mode: Mode.Military,
        rank: 2,
        prize: Empire.British,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign]
    },
    {
        id: 39,
        name: 'Bengal Native Infantry',
        region: Region.Punjab,
        mode: Mode.Military,
        rank: 1,
        regime: Mode.Intelligence,
        impacts: [],
        actions: [SpecialAction.Campaign, SpecialAction.Tax]
    },
    {
        id: 40,
        name: 'Russian Regulars',
        region: Region.Persia,
        mode: Mode.Military,
        rank: 2,
        patriot: Empire.Russian,
        prize: Empire.Afghan,
        regime: Mode.Economic,
        impacts: [],
        actions: [SpecialAction.Campaign]
    },
    {
        id: 41,
        name: 'Count Perovsky',
        region: Region.Transcaspian,
        mode: Mode.Military,
        rank: 2,
        patriot: Empire.Russian,
        prize: Empire.British,
        impacts: [],
        actions: [SpecialAction.Campaign]
    },
    {
        id: 42,
        name: 'Cannon',
        region: Region.Transcaspian,
        mode: Mode.Military,
        rank: 3,
        prize: Empire.British,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign]
    },
    {
        id: 43,
        name: 'Army of the Indus',
        region: Region.Punjab,
        mode: Mode.Military,
        rank: 3,
        patriot: Empire.British,
        prize: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Campaign]
    },
    {
        id: 44,
        name: 'Paolo Avitabile',
        region: Region.Punjab,
        mode: Mode.Political,
        rank: 1,
        prize: Empire.Afghan,
        impacts: [Impact.Informants],
        actions: [SpecialAction.CounterEspionage, SpecialAction.Tax]
    },
    {
        id: 45,
        name: 'Barakzai Brothers',
        region: Region.Kandahar,
        mode: Mode.Political,
        rank: 1,
        prize: Empire.Afghan,
        regime: Mode.Economic,
        impacts: [],
        actions: [SpecialAction.Tax]
    },
    {
        id: 46,
        name: 'Josiah Harlan',
        region: Region.Punjab,
        mode: Mode.Political,
        rank: 1,
        patriot: Empire.Afghan,
        prize: Empire.British,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Travel, SpecialAction.Bribe]
    },
    {
        id: 47,
        name: 'Ishaqzai Chiefs',
        region: Region.Herat,
        mode: Mode.Political,
        rank: 1,
        regime: Mode.Economic,
        impacts: [],
        actions: [SpecialAction.Gift, SpecialAction.Tax]
    },
    {
        id: 48,
        name: 'Hajj Mirza Aghasi',
        region: Region.Persia,
        mode: Mode.Political,
        rank: 2,
        regime: Mode.Military,
        impacts: [],
        actions: [SpecialAction.Bribe, SpecialAction.Tax]
    },
    {
        id: 49,
        name: 'Mir Murad Beg',
        region: Region.Transcaspian,
        mode: Mode.Political,
        rank: 2,
        regime: Mode.Military,
        impacts: [Impact.Informants],
        actions: [SpecialAction.Tax]
    },
    {
        id: 50,
        name: 'Baluchi Chiefs',
        region: Region.Kandahar,
        mode: Mode.Political,
        rank: 1,
        prize: Empire.Russian,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Commerce, SpecialAction.Tax]
    },
    {
        id: 51,
        name: 'Allah Quli Bahadur',
        region: Region.Transcaspian,
        mode: Mode.Political,
        rank: 1,
        prize: Empire.British,
        impacts: [Impact.Garrison, Impact.Informants],
        actions: [SpecialAction.Tax]
    },
    {
        id: 52,
        name: 'Aminullah Khan Logari',
        region: Region.Kabul,
        mode: Mode.Political,
        rank: 1,
        patriot: Empire.Afghan,
        impacts: [Impact.Garrison, Impact.Informants],
        actions: [SpecialAction.Tax]
    },
    {
        id: 53,
        name: 'Mohammad Shah',
        region: Region.Persia,
        mode: Mode.Political,
        rank: 1,
        regime: Mode.Intelligence,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Tax]
    },
    {
        id: 54,
        name: 'Shah Shujah Durrani',
        region: Region.Kabul,
        mode: Mode.Political,
        rank: 2,
        prize: Empire.Afghan,
        impacts: [Impact.Informants],
        actions: [SpecialAction.Bribe, SpecialAction.Tax]
    },
    {
        id: 55,
        name: 'Haji Khan Kakar',
        region: Region.Kandahar,
        mode: Mode.Political,
        rank: 2,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Tax, SpecialAction.Gift]
    },
    {
        id: 56,
        name: 'Ranjit Singh',
        region: Region.Punjab,
        mode: Mode.Political,
        rank: 2,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Assassinate, SpecialAction.Tax]
    },
    {
        id: 57,
        name: 'Dost Mohammad',
        region: Region.Kabul,
        mode: Mode.Political,
        rank: 3,
        impacts: [Impact.Garrison, Impact.Informants],
        actions: [SpecialAction.Tax]
    },
    {
        id: 58,
        name: 'Yar Mohammad',
        region: Region.Herat,
        mode: Mode.Political,
        rank: 1,
        prize: Empire.Afghan,
        regime: Mode.Military,
        impacts: [],
        actions: [SpecialAction.Tax]
    },
    {
        id: 59,
        name: 'Zaman Shah Durrani',
        region: Region.Herat,
        mode: Mode.Political,
        rank: 2,
        prize: Empire.British,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Travel, SpecialAction.Bribe]
    },
    {
        id: 60,
        name: 'Abbas Mirza',
        region: Region.Persia,
        mode: Mode.Political,
        rank: 2,
        patriot: Empire.Afghan,
        regime: Mode.Intelligence,
        impacts: [],
        actions: [SpecialAction.Tax]
    },
    {
        id: 61,
        name: 'Fath-Ali Shah',
        region: Region.Persia,
        mode: Mode.Political,
        rank: 3,
        regime: Mode.Intelligence,
        impacts: [],
        actions: [SpecialAction.Tax]
    },
    {
        id: 62,
        name: 'Madali Khan',
        region: Region.Transcaspian,
        mode: Mode.Political,
        rank: 3,
        prize: Empire.British,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.CounterEspionage]
    },
    {
        id: 63,
        name: 'Nasrullah Khan',
        region: Region.Transcaspian,
        mode: Mode.Political,
        rank: 3,
        prize: Empire.British,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Assassinate]
    },
    {
        id: 64,
        name: 'Slave Market',
        region: Region.Persia,
        mode: Mode.Economic,
        rank: 1,
        prize: Empire.British,
        impacts: [Impact.Informants, Impact.Leveraged],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 65,
        name: 'Market',
        region: Region.Punjab,
        mode: Mode.Economic,
        rank: 1,
        impacts: [Impact.Informants, Impact.Leveraged],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 66,
        name: 'Kabul Bazaar',
        region: Region.Kabul,
        mode: Mode.Economic,
        rank: 2,
        regime: Mode.Political,
        impacts: [Impact.Informants],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 67,
        name: 'Slave Market',
        region: Region.Transcaspian,
        mode: Mode.Economic,
        rank: 1,
        prize: Empire.British,
        impacts: [Impact.Informants, Impact.Leveraged],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 68,
        name: 'Lapis Lazuli Mine',
        region: Region.Kabul,
        mode: Mode.Economic,
        rank: 2,
        patriot: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Commerce, SpecialAction.Gift]
    },
    {
        id: 69,
        name: 'Balkh Arsenic Mine',
        region: Region.Kabul,
        mode: Mode.Economic,
        rank: 1,
        prize: Empire.Afghan,
        regime: Mode.Military,
        impacts: [],
        actions: [SpecialAction.Gift]
    },
    {
        id: 70,
        name: 'Helmand River Gold',
        region: Region.Kandahar,
        mode: Mode.Economic,
        rank: 1,
        regime: Mode.Political,
        impacts: [],
        actions: [SpecialAction.Commerce, SpecialAction.Gift]
    },
    {
        id: 71,
        name: 'Wheat Fields',
        region: Region.Herat,
        mode: Mode.Economic,
        rank: 2,
        impacts: [],
        actions: [SpecialAction.Commerce, SpecialAction.Gift]
    },
    {
        id: 72,
        name: 'Opium Fields',
        region: Region.Herat,
        mode: Mode.Economic,
        rank: 2,
        regime: Mode.Military,
        impacts: [Impact.Informants],
        actions: [SpecialAction.Gift]
    },
    {
        id: 73,
        name: 'Anarkali Bazaar',
        region: Region.Punjab,
        mode: Mode.Economic,
        rank: 1,
        prize: Empire.Afghan,
        impacts: [Impact.Informants],
        actions: [SpecialAction.Gift]
    },
    {
        id: 74,
        name: 'Pomegranate Orchards',
        region: Region.Kandahar,
        mode: Mode.Economic,
        rank: 1,
        regime: Mode.Political,
        impacts: [],
        actions: [SpecialAction.Gift]
    },
    {
        id: 75,
        name: 'Nuristani Terrace Farms',
        region: Region.Kabul,
        mode: Mode.Economic,
        rank: 2,
        prize: Empire.Russian,
        impacts: [],
        actions: [SpecialAction.Commerce, SpecialAction.Gift]
    },
    {
        id: 76,
        name: 'Qanat System',
        region: Region.Herat,
        mode: Mode.Economic,
        rank: 1,
        regime: Mode.Political,
        impacts: [],
        actions: [SpecialAction.Gift]
    },
    {
        id: 77,
        name: 'Trans-Caspian Railway',
        region: Region.Transcaspian,
        mode: Mode.Economic,
        rank: 2,
        patriot: Empire.Russian,
        prize: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 78,
        name: 'Civic Improvements',
        region: Region.Persia,
        mode: Mode.Economic,
        rank: 3,
        regime: Mode.Intelligence,
        impacts: [Impact.Garrison],
        actions: []
    },
    {
        id: 79,
        name: 'Khyber Pass',
        region: Region.Punjab,
        mode: Mode.Economic,
        rank: 3,
        prize: Empire.Russian,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 80,
        name: 'City of Ghazni',
        region: Region.Kabul,
        mode: Mode.Economic,
        rank: 3,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Gift]
    },
    {
        id: 81,
        name: 'Minaret of Jam',
        region: Region.Herat,
        mode: Mode.Economic,
        rank: 2,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 82,
        name: 'Baluchi Smugglers',
        region: Region.Herat,
        mode: Mode.Economic,
        rank: 2,
        prize: Empire.Afghan,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Commerce, SpecialAction.Gift]
    },
    {
        id: 83,
        name: 'Bank',
        region: Region.Kandahar,
        mode: Mode.Economic,
        rank: 2,
        prize: Empire.Russian,
        regime: Mode.Intelligence,
        impacts: [Impact.Leveraged],
        actions: [SpecialAction.Gift]
    },
    {
        id: 84,
        name: 'Money Lenders',
        region: Region.Kabul,
        mode: Mode.Economic,
        rank: 2,
        impacts: [Impact.Leveraged],
        actions: [SpecialAction.Gift]
    },
    {
        id: 85,
        name: 'Karakul Sheep',
        region: Region.Herat,
        mode: Mode.Economic,
        rank: 2,
        patriot: Empire.Afghan,
        impacts: [],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 86,
        name: 'Bolan Pass',
        region: Region.Kandahar,
        mode: Mode.Economic,
        rank: 2,
        patriot: Empire.British,
        prize: Empire.Russian,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 87,
        name: 'Panjdeh Oasis',
        region: Region.Transcaspian,
        mode: Mode.Economic,
        rank: 2,
        patriot: Empire.Russian,
        prize: Empire.British,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Commerce, SpecialAction.Gift]
    },
    {
        id: 88,
        name: 'Farah Road',
        region: Region.Herat,
        mode: Mode.Economic,
        rank: 2,
        impacts: [Impact.Garrison],
        actions: [SpecialAction.Commerce, SpecialAction.Gift]
    },
    {
        id: 89,
        name: 'Seaforth Highlanders',
        region: Region.Punjab,
        mode: Mode.Military,
        rank: 1,
        patriot: Empire.British,
        prize: Empire.Afghan,
        regime: Mode.Political,
        impacts: [],
        actions: [SpecialAction.Campaign, SpecialAction.Tax]
    },
    {
        id: 90,
        name: 'Royal Guard',
        region: Region.Kabul,
        mode: Mode.Military,
        rank: 1,
        impacts: [],
        actions: [SpecialAction.Tax, SpecialAction.Campaign, SpecialAction.CounterEspionage]
    },
    {
        id: 91,
        name: 'Afghan Handicrafts',
        region: Region.Kabul,
        mode: Mode.Economic,
        rank: 1,
        impacts: [],
        actions: [SpecialAction.Commerce, SpecialAction.Gift]
    },
    {
        id: 92,
        name: 'Russo-Persian Trade',
        region: Region.Persia,
        mode: Mode.Economic,
        rank: 2,
        patriot: Empire.Russian,
        impacts: [Impact.Leveraged],
        actions: [SpecialAction.Commerce]
    },
    {
        id: 93,
        name: 'British-Persian Trade',
        region: Region.Persia,
        mode: Mode.Economic,
        rank: 2,
        impacts: [Impact.Leveraged],
        actions: [SpecialAction.Commerce]
    }
]

const CARDS_BY_ID = new Map([...CARDS, ...KHYBER_KNIVES_CARDS].map((card) => [card.id, card]))

// A card that is played to a tableau, which Topples, Headlines and Capabilities are not.
export function tableauDefinition(cardId: number): CardDefinition | undefined {
    return CARDS_BY_ID.get(cardId)
}

export function cardDefinition(cardId: number): CardDefinition {
    const card = tableauDefinition(cardId)
    assertExists(card, `No card ${cardId} is played to a tableau`)
    return card
}

export const TOPPLES: readonly number[] = [99, 100, 101, 102]

export function isTopple(cardId: number): boolean {
    return TOPPLES.includes(cardId)
}

export function hasImpact(cardId: number, impact: Impact): boolean {
    return cardDefinition(cardId).impacts.includes(impact)
}

export function cardName(cardId: number): string {
    if (isTopple(cardId)) return 'Topple'
    const headline = asHeadline(cardId)
    if (headline !== undefined) return HEADLINE_NAMES[headline]
    const capability = asCapability(cardId)
    if (capability !== undefined) return CAPABILITY_CARDS[capability].name
    return cardDefinition(cardId).name
}
