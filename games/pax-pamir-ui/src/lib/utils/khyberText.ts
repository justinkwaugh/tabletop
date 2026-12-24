import {
    CAPABILITY_CARDS,
    Capability,
    CapabilityKind,
    Headline,
    MODES,
    StandingOrder,
    type Mode
} from '@tabletop/pax-pamir'

// What the cards of Khyber Knives do, in the words of the table.

const RESURGENT = {
    gist: 'Half of all rupees held back',
    text: 'Everyone puts half their rupees, rounded down, on this card. After the next Topple that is bought they are shared out evenly, and any left over leave the game.'
}
const LOSING_BRITAIN = {
    gist: 'Britain −4, Afghans +1',
    text: 'The British lose four cylinders, from their reserve first and then from the map, where the buyer chooses. If nobody bought this, the player with the most influence in Britain does. The Afghan reserve gains one.'
}

// `gist` fits on a tile; `text` says all of it.
export const HEADLINE_TEXTS: Record<Headline, { gist: string; text: string }> = {
    [Headline.SplendidIsolation]: LOSING_BRITAIN,
    [Headline.BritainRecoils]: LOSING_BRITAIN,
    [Headline.RussoTurkishWar]: {
        gist: 'Russia −2, Afghans +1',
        text: 'The Russians lose two cylinders, from their reserve first and then from the map, where the buyer chooses. If nobody bought this, the player with the most influence in Russia does. The Afghan reserve gains one.'
    },
    [Headline.LadySaleCaptured]: {
        gist: 'Britain +2, Afghans +1',
        text: 'The British reserve gains two cylinders and the Afghan reserve one.'
    },
    [Headline.WomenOfKabul]: {
        gist: 'Afghans +2, spies ousted',
        text: 'The Afghan reserve gains two cylinders. Players loyal to Britain lose all their spies on cards of Kabul.'
    },
    [Headline.PashtunwaliResurgent]: RESURGENT,
    [Headline.ChishtiOrderResurgent]: RESURGENT,
    [Headline.NaqshbandiResurgent]: RESURGENT,
    [Headline.OutrageInKabul]: {
        gist: 'Afghans +2, and rupees',
        text: 'The Afghan reserve gains two cylinders, and every player loyal to the Afghans gains two rupees.'
    },
    [Headline.SlaveryAbolitionAct]: {
        gist: 'Britain +2, and rupees',
        text: 'The British reserve gains two cylinders, and every player loyal to Britain gains two rupees.'
    },
    [Headline.ConfidenceFailure]: {
        gist: 'Half of every hand goes',
        text: 'Everyone discards half their hand, rounded down, choosing the cards themselves.'
    },
    [Headline.PersianImperialism]: {
        gist: 'Russia +2, armies in Persia',
        text: 'The Russian reserve gains two cylinders. Then the ruler of Persia may put up to three armies of their empire there. It ends Persian Isolationism.'
    },
    [Headline.FamineInIndia]: {
        gist: 'No taxes in Punjab',
        text: 'The regime becomes Military Struggle. Until the next Topple that is bought, nobody can tax in Punjab or use its Wazir.'
    },
    [Headline.BenignNeglect]: {
        gist: 'A rupee each, and a boom',
        text: 'Everyone gains a rupee, and the regime becomes Economic Boom.'
    },
    [Headline.TranscaspianIsolationism]: {
        gist: 'Transcaspian is closed',
        text: 'Every army and tribe in Transcaspian is removed. Until the next Topple that is bought, no card of Transcaspian can be played. Those in tableaus still act.'
    },
    [Headline.PersianIsolationism]: {
        gist: 'Persia is closed',
        text: 'Every army and tribe in Persia is removed. Until the next Topple that is bought, no card of Persia can be played. Those in tableaus still act.'
    },
    [Headline.RiotsInKabul]: {
        gist: 'Kabul loses four units',
        text: 'The ruler of Kabul removes four units of their choice in Kabul or on its roads. If nobody rules there, nothing happens.'
    },
    [Headline.BadWeather]: {
        gist: 'No campaigns for a while',
        text: 'Nobody can campaign until three more Headlines have been bought or have slipped off the market.'
    },
    [Headline.EuropeFrustrated]: {
        gist: 'Two lose a Patriot or gift',
        text: 'The player with the most influence in Russia and the one with the most in Britain each lose a Patriot or a gift, if they have one.'
    },
    [Headline.IncreasingOverhead]: {
        gist: 'Capabilities cost a rupee',
        text: 'Everyone pays the market a rupee for each of their capabilities, active or not, and discards those they do not pay for.'
    }
}

export const KIND_NAMES: Record<CapabilityKind, string> = {
    [CapabilityKind.Persistent]: 'Persistent',
    [CapabilityKind.Action]: 'Action',
    [CapabilityKind.Interrupt]: 'Interrupt',
    [CapabilityKind.Topple]: 'Topple'
}

// When a capability of each kind works.
export const KIND_USE: Record<CapabilityKind, string> = {
    [CapabilityKind.Persistent]: 'Once active, it works all the time.',
    [CapabilityKind.Action]: 'Once active, using it takes one of your two actions.',
    [CapabilityKind.Interrupt]:
        'Once active, it can be used in another player’s turn. The game asks you only if you tell it to.',
    [CapabilityKind.Topple]: 'Once active, it counts whenever a Topple is bought.'
}

export const KIND_COLORS: Record<CapabilityKind, string> = {
    [CapabilityKind.Persistent]: '#2b2619',
    [CapabilityKind.Action]: '#2a7a5b',
    [CapabilityKind.Interrupt]: '#9c4a8d',
    [CapabilityKind.Topple]: '#23504a'
}

// What a capability is to do by itself, asked of its owner.
export const ORDER_QUESTIONS: ReadonlyMap<Capability, string> = new Map([
    [Capability.SupplyRaid, 'When another player campaigns'],
    [Capability.ManOnTheInside, 'When another player uses one of those actions'],
    [Capability.KohINoor, 'When a Topple is bought']
])

export const ORDER_NAMES: Record<StandingOrder, string> = {
    [StandingOrder.None]: 'Do nothing',
    [StandingOrder.Mine]: 'Ask me if it touches my cards or units',
    [StandingOrder.Always]: 'Always ask me',
    [StandingOrder.Pay]: 'Pay the 2 rupees just before, if I can'
}

// The same on the slip of a capability that asks.
export const ORDER_MARKS: Record<StandingOrder, string> = {
    [StandingOrder.None]: 'Ask me?',
    [StandingOrder.Mine]: 'Asks if mine',
    [StandingOrder.Always]: 'Always asks',
    [StandingOrder.Pay]: 'At a Topple'
}

export const CAPABILITY_TEXTS: Record<Capability, string> = {
    [Capability.SistaniPirates]:
        'When another player uses Commerce with a card of Persia or Herat, you take a rupee from them.',
    [Capability.KhyberPirates]:
        'When another player uses Commerce with a card of Kabul or Punjab, you take a rupee from them.',
    [Capability.Propaganda]: 'Nobody can bribe the cards in your tableau.',
    [Capability.Conscription]:
        'For an action, turn one of your tribes into two armies of your empire in the same region.',
    [Capability.GhilzaiOutreach]:
        'For an action and two rupees, put one of your tribes in Herat or Kandahar.',
    [Capability.Hiding]:
        'For an action and two rupees for each of its stars, take a card from your tableau back into your hand, however full that is. The spies on it go home.',
    [Capability.SpyRecruiter]:
        'For an action and two rupees, put one of your spies on any card in your tableau.',
    [Capability.Dungeon]:
        'For an action, imprison another player’s spy on one of your cards. Its owner cannot use the cube until you let it go. You can do that at any time in your turn, onto any card in your tableau.',
    [Capability.TerrorTactics]:
        'For an action, take one of your spies home and remove two rupees from the game, from other players or market cards.',
    [Capability.CriticalIntelligence]: 'At a Topple, your spies count twice for supremacy.',
    [Capability.LegendaryVictory]: 'At a Topple, your empire’s armies count twice for supremacy.',
    [Capability.DynastyBuilding]: 'At a Topple, your tribes count twice for supremacy.',
    [Capability.KohINoor]: 'Each of your gifts is worth two influence.',
    [Capability.Trustworthy]:
        'Each of your Patriots is worth two influence. You lose this card when you change loyalty.',
    [Capability.LogisticalInnovations]:
        'A failed Topple takes none of your tribes, nor any armies and roads of your empire.',
    [Capability.SupplyRaid]:
        'Pay two rupees to cancel another player’s Campaign. They have still used the action and paid for their baggage.',
    [Capability.ManOnTheInside]:
        'Take one of your spies home to cancel another player’s Travel, Counter-Espionage, Bribe or Assassinate. They have still used the action and paid for it.',
    [Capability.IntelligenceInfrastructure]:
        'When you use Travel, each star moves a spy one or two cards.',
    [Capability.SafeHouse]:
        'When you assassinate a card, the spy that did it goes to any card in your tableau.',
    [Capability.StrangeBedfellows]:
        'When you use Travel, your spies can go from a card to any other of the same region as if it were next to it.',
    [Capability.CharismaticCourtiers]: 'You pay nothing for other players’ tribes to play a card.',
    [Capability.ClaimOfAncientLineage]:
        'If you start a turn without rupees, take two from other players or market cards.',
    [Capability.Harem]: 'Your hand has no limit.',
    [Capability.ReputationForCruelty]:
        'Discarding costs you no action, and every two discards in a turn earn you a rupee from anyone.',
    [Capability.Jihad]:
        'Your tribes march and fight in your campaigns as armies do, and defend as armies do.',
    [Capability.GuerrillaWarfare]:
        'When you campaign with one star, you lose nothing for an army you eliminate.',
    [Capability.PoliticalMachine]: 'Your tableau has no limit.'
}

// What makes a capability active that is not a matter of stars.
export const CONDITIONS: Partial<Record<Capability, { short: string; text: string }>> = {
    [Capability.Dungeon]: { short: 'Rule a region', text: 'you rule a region' },
    [Capability.CriticalIntelligence]: { short: 'Change loyalty', text: 'you change loyalty' },
    [Capability.LegendaryVictory]: {
        short: 'Eliminate four units',
        text: 'your campaigns have eliminated four units in one turn'
    },
    [Capability.KohINoor]: {
        short: 'Pay two rupees',
        text: 'you pay two rupees to the market, in your turn and for no action'
    },
    [Capability.Trustworthy]: {
        short: 'Your first loyalty',
        text: 'you still have the Loyalty card you started with'
    },
    [Capability.StrangeBedfellows]: {
        short: 'Cards of 4 regions',
        text: 'your tableau has cards of four regions'
    }
}

// The stars a capability needs, one entry for each.
export function starsNeeded(capability: Capability): Mode[] {
    const { stars } = CAPABILITY_CARDS[capability]
    return MODES.flatMap((mode) => Array.from({ length: stars?.[mode] ?? 0 }, () => mode))
}
