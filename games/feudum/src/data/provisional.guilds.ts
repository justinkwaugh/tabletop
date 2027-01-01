import type { ProvisionalEntry } from './provisional.js'

/** R-1.4-H3 */
export const ProvisionalGuilds = {
    rosaryCapacity: {
        componentId: 'guild.monk.rosary',
        value: "the rosary's capacity",
        placeholder: 'unlimited',
        settledBy: 'the printed board or a designer ruling',
        ruling: 'R-1.4-H3',
        dataBlockedIn: ['guildData.spec.ts']
    },
    chickenSpaces: {
        componentId: 'guild.farmer.chicken.*',
        value: 'the chicken spaces, and which takes the setup bead',
        placeholder: { spaces: 4, setupBeadSpace: 'guild.farmer.chicken.1' },
        settledBy: 'the printed board or a designer ruling',
        ruling: 'R-1.4-H3',
        dataBlockedIn: ['guildData.spec.ts', 'initializer.spec.ts']
    }
} as const satisfies Record<string, ProvisionalEntry>
