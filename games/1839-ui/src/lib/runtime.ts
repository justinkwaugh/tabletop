import './styles.css'
import { Definition } from '@tabletop/1839'
import type { HydratedState1839, State1839 } from '@tabletop/1839'
import {
    DefaultColorizer,
    mountDynamicComponent,
    type GameUIRuntime
} from '@tabletop/frontend-components'
import { Session1839 } from './session.svelte.js'
import Table from './Table.svelte'

export const UiRuntime: GameUIRuntime<State1839, HydratedState1839> = {
    ...Definition.runtime,
    gameUI: { component: Table, load: async () => Table, mount: mountDynamicComponent },
    sessionClass: Session1839,
    colorizer: new DefaultColorizer()
}
