import { MediaQuery } from 'svelte/reactivity'

// Where the platform shows the sidebar beside the game column (Tailwind's sm and up), the map
// takes the column's full width and the tracks sit over the map's frame. On a phone the tracks
// sit at the top of the pane at the end of the row, above the railroads.
export const wideTable = new MediaQuery('(min-width: 40rem)')

// From this width the railroad cards leave the row under the map for the platform's end column,
// which takes 328 px from the game column. Measured at 900 px tall: with the cards under the map a
// hex is drawn 48 px wide at any width; with the end column hexes pass that from about 1450 px,
// but below about 1575 px a four-seat auction's chips and the action rows wrap to a second line,
// which takes the map's height back. From 1600 px both rows keep one line and a hex is 56 px.
export const RAILROADS_PANE_WIDTH = 1600

// The railroads take a pane of their own on wide screens (the end column) and on phones (the pane
// a swipe to the end); between the two, their cards sit in a row under the map.
export const railroadsPane = new MediaQuery(
    `(width < 40rem), (min-width: ${RAILROADS_PANE_WIDTH}px)`
)
