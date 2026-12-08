<script lang="ts">
    import OverlayScrollbars from '$lib/components/OverlayScrollbars.svelte'
    import RunOnceMounted from '$lib/components/RunOnceMounted.svelte'
    import { setAppContext } from '@tabletop/frontend-components'
    import { wantsOverlayScrollbars } from '@tabletop/common'
    import { Toaster } from 'svelte-sonner'
    import { getAppContext } from '$lib/stores/appContext.svelte'

    let { children } = $props()
    const appContext = getAppContext()
    setAppContext(appContext)

    const { userPreferencesEditor } = appContext
    const overlayScrollbarsEnabled = $derived(wantsOverlayScrollbars(userPreferencesEditor.values))
</script>

<Toaster position="top-center" richColors closeButton />
{@render children()}
{#if overlayScrollbarsEnabled}
    <OverlayScrollbars />
{/if}
<RunOnceMounted />
