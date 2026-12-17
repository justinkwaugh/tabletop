export enum GodId {
    Anansi = 'anansi',
    Atete = 'atete',
    Dziva = 'dziva',
    Elegua = 'elegua',
    Engai = 'engai',
    Eshu = 'eshu',
    Gu = 'gu',
    Obatala = 'obatala',
    Qamata = 'qamata',
    Shadipinyi = 'shadipinyi',
    TsuiGoab = 'tsuiGoab',
    Xango = 'xango',
    AgwuNsi = 'agwuNsi',
    Aja = 'aja',
    AjeShaluga = 'ajeShaluga',
    Alajire = 'alajire',
    Anyanwu = 'anyanwu',
    Ekwensu = 'ekwensu',
    Ogun = 'ogun',
    Ovia = 'ovia',
    Oya = 'oya',
    Simbi = 'simbi',
    Tiurakh = 'tiurakh',
    Yemoja = 'yemoja'
}

export const BASE_GOD_IDS: readonly GodId[] = [
    GodId.Anansi,
    GodId.Atete,
    GodId.Dziva,
    GodId.Elegua,
    GodId.Engai,
    GodId.Eshu,
    GodId.Gu,
    GodId.Obatala,
    GodId.Qamata,
    GodId.Shadipinyi,
    GodId.TsuiGoab,
    GodId.Xango
]

export const SCHISM_GOD_IDS: readonly GodId[] = [
    GodId.AgwuNsi,
    GodId.Aja,
    GodId.AjeShaluga,
    GodId.Alajire,
    GodId.Anyanwu,
    GodId.Ekwensu,
    GodId.Ogun,
    GodId.Ovia,
    GodId.Oya,
    GodId.Simbi,
    GodId.Tiurakh,
    GodId.Yemoja
]

export const GOD_IDS: readonly GodId[] = [...BASE_GOD_IDS, ...SCHISM_GOD_IDS]

export type GodDefinition = {
    name: string
    epithet: string
    requirement: number
    // As printed on the card.
    power: string
}

export const GODS: Record<GodId, GodDefinition> = {
    [GodId.Anansi]: {
        name: 'Anansi',
        epithet: 'The Trickster',
        requirement: 5,
        power: 'Pay only 1 cattle per good bought'
    },
    [GodId.Atete]: {
        name: 'Atete',
        epithet: 'Goddess of Fertility',
        requirement: 5,
        power: 'May use each resource twice'
    },
    [GodId.Dziva]: {
        name: 'Dziva',
        epithet: 'Who Changes Her Mind',
        requirement: 2,
        power: 'At the beginning of your turn, you may raise/lower prices on your craftsman technology cards'
    },
    [GodId.Elegua]: {
        name: 'Elegua',
        epithet: 'God of Beginnings',
        requirement: 4,
        power: 'Each turn, pay up to 3 cattle of your first turn order bid from the common stock'
    },
    [GodId.Engai]: {
        name: 'Engai',
        epithet: 'Provider of Cattle',
        requirement: 5,
        power: 'Additional 2 cattle income each turn'
    },
    [GodId.Eshu]: {
        name: 'Eshu',
        epithet: 'God of Connections',
        requirement: 4,
        power: 'Transportation range is 6'
    },
    [GodId.Gu]: {
        name: 'Gu',
        epithet: 'The Master Craftsman',
        requirement: 4,
        power: 'Every craftsmen technology card costs 1 VR only'
    },
    [GodId.Obatala]: {
        name: 'Obatala',
        epithet: 'Creator of Mankind',
        requirement: 7,
        power: 'When building a new monument as your action, you may build two monuments instead of one'
    },
    [GodId.Qamata]: {
        name: 'Qamata',
        epithet: 'God of Trade',
        requirement: 2,
        power: 'Anyone using hubs of any colour for transport pays to this card'
    },
    [GodId.Shadipinyi]: {
        name: 'Shadipinyi',
        epithet: 'God of Drunks',
        requirement: 4,
        power: 'Take the first cattle in each round of the generosity of kings phase'
    },
    [GodId.TsuiGoab]: {
        name: 'Tsui-Goab',
        epithet: 'The Shape-Shifter',
        requirement: 3,
        power: 'You can upgrade monuments with any combination of goods'
    },
    [GodId.Xango]: {
        name: 'Xango',
        epithet: 'Lord of Drummers',
        requirement: -2,
        power: 'Easygoing, no special benefits'
    },
    [GodId.AgwuNsi]: {
        name: 'Agwu Nsi',
        epithet: 'God of Divination',
        requirement: 5,
        power: 'When raising monuments, craftsmen you use may consume any resource type'
    },
    [GodId.Aja]: {
        name: 'Aja',
        epithet: 'Goddess of the Forest',
        requirement: 3,
        power: 'Once per round, place your turn order bid on this card'
    },
    [GodId.AjeShaluga]: {
        name: 'Aje-Shaluga',
        epithet: 'Goddess of Wealth',
        requirement: 4,
        power: 'When using your own secondary craftsmen, you pay 0 cattle for the primary ritual good'
    },
    [GodId.Alajire]: {
        name: 'Alajire',
        epithet: 'God of Suffering',
        requirement: 2,
        power: 'All other players gain VR+5 (max 40)'
    },
    [GodId.Anyanwu]: {
        name: 'Anyanwu',
        epithet: 'God of the Sun',
        requirement: 6,
        power: 'Raise a monument to Level 3'
    },
    [GodId.Ekwensu]: {
        name: 'Ekwensu',
        epithet: 'God of Trade',
        requirement: 0,
        power: 'Other players may use up to 12 cattle from the bank to pay your craftsmen'
    },
    [GodId.Ogun]: {
        name: 'Ogun',
        epithet: 'God of Iron',
        requirement: 3,
        power: 'Take the Blacksmith technology card'
    },
    [GodId.Ovia]: {
        name: 'Ovia',
        epithet: 'Goddess of Harmony',
        requirement: 4,
        power: 'The first cattle you would pay to any craftsman is paid to this card instead'
    },
    [GodId.Oya]: {
        name: 'Oya',
        epithet: 'Goddess of Rebirth',
        requirement: 6,
        power: 'After raising monuments, place a monument'
    },
    [GodId.Simbi]: {
        name: 'Simbi',
        epithet: 'Who Flows Like Water',
        requirement: 2,
        power: 'You travel over orthogonally adjacent craftsmen and resources as one area'
    },
    [GodId.Tiurakh]: {
        name: 'Tiurakh',
        epithet: 'God of Property',
        requirement: 7,
        power: 'Monuments Level 2 or higher require 1 fewer ritual good to be raised'
    },
    [GodId.Yemoja]: {
        name: 'Yemoja',
        epithet: 'Mother of Humanity',
        requirement: 4,
        power: 'You may raise other players’ monuments and score points for the upgrade'
    }
}

export const GODS_IN_PLAY = 8

export const ELEGUA_GIFT = 3
export const ENGAI_INCOME = 2
export const ESHU_RANGE = 6
export const GU_TECHNOLOGY_REQUIREMENT = 1
export const OBATALA_MONUMENTS = 2
export const ANANSI_PRICE = 1
export const ATETE_RESOURCE_USES = 2

export const ALAJIRE_REQUIREMENT = 5
export const ANYANWU_LEVEL = 3
export const EKWENSU_CATTLE = 12
export const TIURAKH_FROM_LEVEL = 2
