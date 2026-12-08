import { MediaQuery } from 'svelte/reactivity'

// From this width the railroads leave the ledger table under the map for the platform's end
// column, which takes 328 px from the game column. Measured at 900 px tall in the five-seat build:
// beside the pane the map fits whole from 1600 px, where the game column is 936 px, as wide as
// it is at 1280 px without the pane (`tests/pane.spec.ts`); below that the frame would cover and
// cut the map's ends off, so the ledger table stays.
export const RAILROADS_PANE_WIDTH = 1600

// The railroads take a pane of their own on wide screens (the end column) and on phones (the pane
// a swipe past the game column); between the two, the ledger table stays under the map.
export const railroadsPane = new MediaQuery(
    `(width < 40rem), (min-width: ${RAILROADS_PANE_WIDTH}px)`
)

// The auction draws its share certificate from the width a phone does not reach, as its row has
// the room beside the stepper and the tokens.
export const certificateShown = new MediaQuery('(min-width: 640px)')
