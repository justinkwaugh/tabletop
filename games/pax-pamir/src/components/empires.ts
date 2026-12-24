export enum Empire {
    British = 'british',
    Russian = 'russian',
    Afghan = 'afghan'
}

export const EMPIRES: readonly Empire[] = Object.values(Empire)

export const CYLINDERS_PER_EMPIRE = 10

export const EMPIRE_NAMES: Record<Empire, string> = {
    [Empire.British]: 'Britain',
    [Empire.Russian]: 'Russia',
    [Empire.Afghan]: 'Afghanistan'
}

export const EMPIRE_ADJECTIVES: Record<Empire, string> = {
    [Empire.British]: 'British',
    [Empire.Russian]: 'Russian',
    [Empire.Afghan]: 'Afghan'
}
