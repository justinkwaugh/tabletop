import { GameKind, isSolo, type Contract, type HandResult } from '@tabletop/doppelkopf'
import type { Names } from './actionDescription.js'

const KindNames: Readonly<Record<GameKind, string>> = {
    [GameKind.Normal]: 'Normal',
    [GameKind.Hochzeit]: 'Hochzeit',
    [GameKind.Armut]: 'Armut',
    [GameKind.NeuGeben]: 'Misdeal (Five 9’s)',
    [GameKind.Queens]: 'Queen solo',
    [GameKind.Jacks]: 'Jack solo',
    [GameKind.Clubs]: '♣ solo',
    [GameKind.Spades]: '♠ solo',
    [GameKind.Hearts]: '♥ solo',
    [GameKind.Diamonds]: '♦ solo',
    [GameKind.Fleischlos]: 'Fleischlos'
}

export function kindName(kind: GameKind): string {
    return KindNames[kind]
}

// The game and whose it is, for the table: "Queen solo · Anna". A normal game needs no telling.
export function contractText(contract: Contract | undefined, names: Names): string | undefined {
    if (contract?.playerId === undefined) {
        return undefined
    }
    const players = [contract.playerId, contract.partnerId].flatMap((playerId) =>
        playerId === undefined ? [] : [names.name(playerId)]
    )
    return `${kindName(contract.kind)} · ${players.join(' & ')}`
}

// What became known as the reservations were resolved: "Anna plays a compulsory Queen solo".
export function contractDescription(contract: Contract, names: Names): string {
    const { kind, playerId, compulsory } = contract
    const who = playerId === undefined ? 'Nobody' : names.name(playerId)
    if (kind === GameKind.NeuGeben) {
        return `${who} calls a Misdeal (Five 9’s): the hand is dealt again`
    }
    if (!isSolo(kind)) {
        return `${who} has ${articled(kind)}`
    }
    return compulsory
        ? `${who} plays a compulsory ${kindName(kind)}`
        : `${who} plays ${articled(kind)}`
}

// "a Queen solo", "Fleischlos".
export function articled(kind: GameKind): string {
    if (kind === GameKind.Fleischlos) {
        return kindName(kind)
    }
    return kind === GameKind.Armut ? `an ${kindName(kind)}` : `a ${kindName(kind)}`
}

// The kind of game a finished hand was, unless it was a plain normal game.
export function gameName({ contract, solo }: HandResult): string | undefined {
    if (contract.kind === GameKind.Normal) {
        return solo ? 'silent Hochzeit' : undefined
    }
    const name = kindName(contract.kind)
    return contract.kind === GameKind.Hochzeit && solo ? `${name}, alone` : name
}
