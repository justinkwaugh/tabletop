import { DefaultColorizer } from '@tabletop/frontend-components'

export class AmazonsGameColorizer extends DefaultColorizer {
    // The players are the white and black amazons, whatever colour they prefer.
    override allowPreferredPlayerColors(): boolean {
        return false
    }
}
