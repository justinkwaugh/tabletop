// The labels of the choices a power offers on its target, the same words for the same deed in
// every title: short, the target the prompt has named called "it".
export const CHOOSE = {
    addPyramid: (size: string, color?: string) =>
        `Add a ${size}${color ? ` ${color}` : ''} pyramid`,
    layTopCard: 'Lay the top card',
    lay: (card?: string) => `Lay ${card ?? 'a card'}`,
    move: (distance: number) => `Move ${distance}`,
    moveHere: 'Move here',
    growTo: (size: string) => `Grow to ${size}`,
    destroy: (self = false) => `Destroy ${self ? 'itself' : 'it'}`,
    shrinkTo: (size: string, self = false) => `Shrink ${self ? 'itself ' : ''}to ${size}`,
    destroyTerritory: (name: string) => `Destroy ${name}`,
    turnIt: 'Turn it',
    // With one of the player's own, of its size or, where it says, another.
    replace: (size?: string) => (size ? `Replace it with your ${size}` : 'Replace it with yours'),
    sendPyramid: 'Send the pyramid',
    send: (name: string) => `Send ${name}`,
    tradeHands: (withName?: string) =>
        withName === undefined ? 'Trade hands' : `Trade hands with ${withName}`,
    take: (cards: readonly string[]) => `Take ${cards.join(', ')}`,
    use: (card?: string) => (card ? `Use ${card}` : 'Copy')
}
