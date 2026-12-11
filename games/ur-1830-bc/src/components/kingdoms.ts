export enum KingdomId {
    Akkad = 'akkad',
    Babylon = 'babylon',
    Elam = 'elam',
    Persia = 'persia',
    Sumer = 'sumer',
    Urartu = 'urartu'
}

export type KingdomDefinition = {
    id: KingdomId
    name: string
    // Development order: the number printed by the state's name breaks ties, lowest first.
    number: number
}

export const KINGDOMS: Record<KingdomId, KingdomDefinition> = {
    [KingdomId.Elam]: { id: KingdomId.Elam, name: 'Elam', number: 1 },
    [KingdomId.Sumer]: { id: KingdomId.Sumer, name: 'Sumer', number: 2 },
    [KingdomId.Akkad]: { id: KingdomId.Akkad, name: 'Akkad', number: 3 },
    [KingdomId.Babylon]: { id: KingdomId.Babylon, name: 'Babylon', number: 4 },
    [KingdomId.Persia]: { id: KingdomId.Persia, name: 'Persia', number: 5 },
    [KingdomId.Urartu]: { id: KingdomId.Urartu, name: 'Urartu', number: 6 }
}

export const KINGDOM_IDS: KingdomId[] = Object.values(KINGDOMS)
    .toSorted((a, b) => a.number - b.number)
    .map((kingdom) => kingdom.id)

// Emerging and active states: a state becomes active once six of its lands carry a marker.
export const LANDS_TO_ACTIVATE = 6
