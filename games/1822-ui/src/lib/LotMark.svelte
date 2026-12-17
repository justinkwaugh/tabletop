<script lang="ts">
    import { CompanyToken } from '@tabletop/18xx-ui'
    import { lot1822 } from './lots.js'
    import type { Session1822 } from './session.svelte.js'

    let { session, lotId }: { session: Session1822; lotId: string } = $props()
    const lot = $derived(lot1822(lotId, session.presentation.money))
</script>

{#if lot.kind === 'private'}<span class="private">{lot.id}</span>{:else}<CompanyToken
        appearance={session.mapView.stations[lot.markId]}
        size={24}
    />{/if}

<style>
    .private {
        display: grid;
        place-items: center;
        min-width: 24px;
        height: 24px;
        padding: 0 2px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 4px;
        background: var(--rail-surface, #faf7f1);
        color: var(--rail-text, #443c34);
        font-size: 10px;
        font-weight: 700;
    }
</style>
