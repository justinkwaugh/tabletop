import { MINIMAL_STYLE, type MinimalStyle } from './emblems.js'

export type FacePreferences = { readonly colourWash: boolean; readonly darkFaces: boolean }

// How the minimal faces are drawn in play: the settled style, washed in the suits' colours and
// dark where the player picks it.
class MinimalLook implements MinimalStyle {
    // The table's session, once it is drawn.
    preferences: FacePreferences = $state.raw({
        colourWash: MINIMAL_STYLE.colour === 'wash',
        darkFaces: MINIMAL_STYLE.negative
    })
    colour: MinimalStyle['colour'] = $derived(this.preferences.colourWash ? 'wash' : 'mono')
    readonly wash = MINIMAL_STYLE.wash
    negative: boolean = $derived(this.preferences.darkFaces)
    readonly dodge = MINIMAL_STYLE.dodge
}

export const minimalLook = new MinimalLook()
