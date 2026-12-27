<script lang="ts">
    import type { GameUiDefinition } from '@tabletop/frontend-components'
    import type { GameState, HydratedGameState } from '@tabletop/common'
    import { UiDefinition } from '../lib/index.js'
    import { Harness } from '@tabletop/frontend-components'
    import '../app.css'
    const definition = UiDefinition as unknown as GameUiDefinition<GameState, HydratedGameState>
</script>

<svelte:head><title>Coiffeur Jass</title></svelte:head>
<Harness {definition} />
