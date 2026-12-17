import { Color } from '@tabletop/common'

const BaseChains: Color[] = [Color.Green, Color.Red, Color.Purple, Color.Blue, Color.Black]
// The chain that comes with The Ketchup Mechanism, for a sixth player.
const SixthChain = Color.Orange

export const FoodChainColors: Color[] = [...BaseChains, SixthChain]

export function chainColorsFor(playerCount: number): Color[] {
    return playerCount > BaseChains.length ? [...FoodChainColors] : [...BaseChains]
}
