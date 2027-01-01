<script lang="ts">
    import type { ActionPanelView } from '$lib/model/actionPanel.js'

    /**
     * Always there, so each change of it is read out once, and outside the action area, which is
     * inert, and so unheard, while a change plays.
     */
    let { view }: { view: ActionPanelView } = $props()

    let words = $derived(
        view.blocks
            .flatMap((block) =>
                block.kind === 'line' && block.role === 'spoken' ? [block.text] : []
            )
            .join(' ')
    )
</script>

<p class="sr-only" aria-live="polite" data-spoken-line>{words}</p>
