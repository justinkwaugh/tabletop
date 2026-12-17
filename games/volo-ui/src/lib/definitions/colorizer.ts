import { DefaultColorizer } from '@tabletop/frontend-components'

// Player colours are the birds' own colours, so a player's preferred colour never replaces them.
export class VoloGameColorizer extends DefaultColorizer {
    override allowPreferredPlayerColors(): boolean {
        return false
    }
}
