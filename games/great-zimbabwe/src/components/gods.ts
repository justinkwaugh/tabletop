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
    // In this implementation's own words, not the card's.
    power: string
}

export const GODS: Record<GodId, GodDefinition> = {
    [GodId.Anansi]: {
        name: 'Anansi',
        epithet: 'The Trickster',
        requirement: 5,
        power: 'You pay 1 cattle for every ritual good, whatever its price.'
    },
    [GodId.Atete]: {
        name: 'Atete',
        epithet: 'Goddess of Fertility',
        requirement: 5,
        power: 'You may use each resource twice a round.'
    },
    [GodId.Dziva]: {
        name: 'Dziva',
        epithet: 'Who Changes Her Mind',
        requirement: 2,
        power: 'At the start of your turn you may raise or lower your prices.'
    },
    [GodId.Elegua]: {
        name: 'Elegua',
        epithet: 'God of Beginnings',
        requirement: 4,
        power: 'The common stock pays up to 3 cattle of your first gift each round.'
    },
    [GodId.Engai]: {
        name: 'Engai',
        epithet: 'Provider of Cattle',
        requirement: 5,
        power: 'You collect 2 more cattle with your income each round.'
    },
    [GodId.Eshu]: {
        name: 'Eshu',
        epithet: 'God of Connections',
        requirement: 4,
        power: 'On your turn everything is in range at 6 steps, not 3.'
    },
    [GodId.Gu]: {
        name: 'Gu',
        epithet: 'The Master Craftsman',
        requirement: 4,
        power: 'Each of your technology cards raises your VR by 1 only.'
    },
    [GodId.Obatala]: {
        name: 'Obatala',
        epithet: 'Creator of Mankind',
        requirement: 7,
        power: 'When you build a monument you may build two.'
    },
    [GodId.Qamata]: {
        name: 'Qamata',
        epithet: 'God of Trade',
        requirement: 2,
        power: 'Every hub fee, anyone’s, is paid to this card for you to collect.'
    },
    [GodId.Shadipinyi]: {
        name: 'Shadipinyi',
        epithet: 'God of Drunks',
        requirement: 4,
        power: 'A plaque of yours leads the queue of gifts and collects cattle for you.'
    },
    [GodId.TsuiGoab]: {
        name: 'Tsui-Goab',
        epithet: 'The Shape-Shifter',
        requirement: 3,
        power: 'Your rituals may use the same kind of good more than once.'
    },
    [GodId.Xango]: {
        name: 'Xango',
        epithet: 'Lord of Drummers',
        requirement: -2,
        power: 'No power, but a lower VR, and you win a tied finish.'
    },
    [GodId.AgwuNsi]: {
        name: 'Agwu Nsi',
        epithet: 'God of Divination',
        requirement: 5,
        power: 'In your rituals a craftsman may work any kind of resource.'
    },
    [GodId.Aja]: {
        name: 'Aja',
        epithet: 'Goddess of the Forest',
        requirement: 3,
        power: 'Once a round a gift of yours may go to this card, to come back with your revenues.'
    },
    [GodId.AjeShaluga]: {
        name: 'Aje-Shaluga',
        epithet: 'Goddess of Wealth',
        requirement: 4,
        power: 'Your own secondary craftsmen get their primary good without its price.'
    },
    [GodId.Alajire]: {
        name: 'Alajire',
        epithet: 'God of Suffering',
        requirement: 2,
        power: 'Every other player’s VR goes up by 5, to 40 at most.'
    },
    [GodId.Anyanwu]: {
        name: 'Anyanwu',
        epithet: 'God of the Sun',
        requirement: 6,
        power: 'When you take this card, one of your monuments rises to level 3.'
    },
    [GodId.Ekwensu]: {
        name: 'Ekwensu',
        epithet: 'God of Trade',
        requirement: 0,
        power: 'A plaque of 12 cattle that the other players may spend on your craftsmen.'
    },
    [GodId.Ogun]: {
        name: 'Ogun',
        epithet: 'God of Iron',
        requirement: 3,
        power: 'You take the Blacksmith technology and may place Blacksmiths.'
    },
    [GodId.Ovia]: {
        name: 'Ovia',
        epithet: 'Goddess of Harmony',
        requirement: 4,
        power: 'The first cattle you pay each craftsman goes to this card for you to collect.'
    },
    [GodId.Oya]: {
        name: 'Oya',
        epithet: 'Goddess of Rebirth',
        requirement: 6,
        power: 'After raising monuments you may build a new one.'
    },
    [GodId.Simbi]: {
        name: 'Simbi',
        epithet: 'Who Flows Like Water',
        requirement: 2,
        power: 'On your turn craftsmen and resources that touch along a side are a single step.'
    },
    [GodId.Tiurakh]: {
        name: 'Tiurakh',
        epithet: 'God of Property',
        requirement: 7,
        power: 'A monument of level 2 or more takes one ritual good fewer to raise.'
    },
    [GodId.Yemoja]: {
        name: 'Yemoja',
        epithet: 'Mother of Humanity',
        requirement: 4,
        power: 'You may raise other players’ monuments, and score the levels you add.'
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
