import { MediaQuery } from 'svelte/reactivity'

// At 1280 px and wider the railroad ledgers sit in a pane right of the map.
export const railroadPaneOnRight = new MediaQuery('(min-width: 1280px)')
