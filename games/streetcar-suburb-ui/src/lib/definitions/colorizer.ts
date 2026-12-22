import { DefaultColorizer } from '@tabletop/frontend-components'

export class StreetcarGameColorizer extends DefaultColorizer {
    // The players are the red and purple lines, whatever colour they prefer.
    override allowPreferredPlayerColors(): boolean {
        return false
    }
}
