import { storeSulfurOffer } from '@tabletop/feudum'
import type { TurnContext } from './cardModes.js'

/** R-4.10.2 One way to share out the sulfur a seat has gained. */
export interface SulfurSplit {
    readonly toSupply: number
    readonly toBarrel: number
    readonly label: string
}

/** R-4.10.2, R-4.10-H2 */
export function sulfurSplitsOf({
    state,
    playerId
}: TurnContext): readonly SulfurSplit[] | undefined {
    const offer = storeSulfurOffer(state, playerId)
    return (
        offer &&
        Array.from({ length: offer.mostToBarrel + 1 }, (_, toBarrel) => {
            const toSupply = offer.gained - toBarrel
            return {
                toSupply,
                toBarrel,
                label: [
                    ...(toSupply > 0 ? [`${toSupply} sulfur to your supply`] : []),
                    ...(toBarrel > 0 ? [`${toBarrel} sulfur into your barrel`] : [])
                ].join(' · ')
            }
        })
    )
}
