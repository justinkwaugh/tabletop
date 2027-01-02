import { DefaultColorizer } from '@tabletop/frontend-components'

export class StreetcarGameColorizer extends DefaultColorizer {
    // The players are the red and purple lines, whatever colour they prefer.
    override allowPreferredPlayerColors(): boolean {
        return false
    }

    // Red and purple stay apart to colour-blind eyes. The site's colourblind palette would bring
    // red close to the orange of the last turn's marks, and would recolour the site's own parts
    // but not the lines.
    override supportsColorblindPalette(): boolean {
        return false
    }
}
