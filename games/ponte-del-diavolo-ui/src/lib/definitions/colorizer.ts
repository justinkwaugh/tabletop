import { DefaultColorizer } from '@tabletop/frontend-components'

export class PonteGameColorizer extends DefaultColorizer {
    // The players are the light and dark tiles, whatever colour they prefer.
    override allowPreferredPlayerColors(): boolean {
        return false
    }
}
