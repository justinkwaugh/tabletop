import { DefaultColorizer } from '@tabletop/frontend-components'

export class KingsValleyGameColorizer extends DefaultColorizer {
    // The players are the light and dark pieces, whatever colour they prefer.
    override allowPreferredPlayerColors(): boolean {
        return false
    }
}
