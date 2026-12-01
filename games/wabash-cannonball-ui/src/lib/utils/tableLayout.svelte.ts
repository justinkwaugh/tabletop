import { MediaQuery } from 'svelte/reactivity'

// Where the platform shows the sidebar beside the game column (Tailwind's sm and up), the map
// takes the column's full width, the railroad cards sit in a row under it and the tracks beside
// the action area. On a phone the tracks sit under the map and the cards in the Players tab.
export const wideTable = new MediaQuery('(min-width: 40rem)')
