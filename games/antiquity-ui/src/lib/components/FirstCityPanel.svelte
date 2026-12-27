<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PanelFrame from './PanelFrame.svelte'

    const session = getGameSession()
    const { land } = session
</script>

{#snippet brief()}
    It covers seven hexes of a starting tile nobody has taken. Your men reach two hexes from it.
{/snippet}

<PanelFrame
    title={land.spot ? 'Found your first city here?' : 'Choose a place for your first city'}
    {brief}
>
    <div class="aq-prose">
        <p>
            A city covers seven hexes. The first lies wholly on a starting tile that nobody else has
            taken.
        </p>
        <p>
            Your men work the land up to two hexes from the city, so look for forest, for grass, and
            for water or mountains close by. You start with 6 wood.
        </p>
    </div>
</PanelFrame>
