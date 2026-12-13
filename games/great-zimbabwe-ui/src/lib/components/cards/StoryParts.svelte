<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PlayerForm, type StoryPart } from '$lib/utils/describe.js'
    import Cattle from '../Cattle.svelte'
    import Holder from '../players/Holder.svelte'
    import StoryPicture from './StoryPicture.svelte'

    let { parts, opening = false }: { parts: readonly StoryPart[]; opening?: boolean } = $props()

    const session = getGameSession()

    function capital(text: string): string {
        return text.charAt(0).toUpperCase() + text.slice(1)
    }
</script>

{#each parts as part, index (index)}
    {#if part.kind === 'text'}
        {@const said = opening && index === 0 ? capital(part.text) : part.text}
        {#if part.strong}<b>{said}</b>{:else}{said}{/if}
    {:else if part.kind === 'cattle'}
        <span class="cattle"><Cattle count={part.count} /></span>
    {:else if part.kind === 'picture'}
        <StoryPicture picture={part.picture} squarePx={10} cardHeightPx={22} />
    {:else if part.kind === 'requirement'}
        <span class="vr">VR {part.from} → {part.to}</span>
    {:else if part.form === PlayerForm.Plaque}
        <span class="plaque" title={session.nameOf(part.playerId)}
            ><Holder playerId={part.playerId} size={18} named={false} /></span
        >
    {:else}
        <b>{session.nameOf(part.playerId)}{part.form === PlayerForm.Possessive ? '’s' : ''}</b>
    {/if}
    {' '}
{/each}

<style>
    .cattle {
        font-weight: 700;
        white-space: nowrap;
    }
    .vr {
        display: inline-block;
        padding: 0 5px;
        border-radius: 4px;
        background: var(--gz-oxblood);
        color: var(--gz-bone);
        font-size: 11.5px;
        font-weight: 700;
        line-height: 17px;
        white-space: nowrap;
        vertical-align: 1px;
    }
</style>
