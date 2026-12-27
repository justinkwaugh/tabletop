<script lang="ts">
    import { m } from '$lib/paraglide/messages'

    let {
        loading,
        failed,
        onretry,
        class: className = 'mt-1 text-xs'
    }: {
        loading: boolean
        failed: boolean
        onretry: () => void
        class?: string
    } = $props()
</script>

{#if loading}
    <p class="{className} text-gray-500 dark:text-gray-400" role="status">
        {m.library_loading()}
    </p>
{:else if failed}
    <div class="{className} flex items-center gap-2 text-red-600 dark:text-red-400" role="alert">
        <span>{m.games_page_load_failed()}</span>
        <button type="button" class="underline hover:no-underline" onclick={onretry}>
            {m.try_again()}
        </button>
    </div>
{/if}
