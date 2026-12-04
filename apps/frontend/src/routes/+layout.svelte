<script lang="ts">
    import OverlayScrollbars from '$lib/components/OverlayScrollbars.svelte'
    import RunOnceMounted from '$lib/components/RunOnceMounted.svelte'
    import { setAppContext } from '@tabletop/frontend-components'
    import { Toaster } from 'svelte-sonner'
    import { getAppContext } from '$lib/stores/appContext.svelte'

    let { children } = $props()
    const appContext = getAppContext()
    setAppContext(appContext)

    const { authorizationService, userPreferencesEditor } = appContext
    const overlayScrollbarsEnabled = $derived(
        authorizationService.hasBetaAccess &&
            userPreferencesEditor.values.overlayScrollbars === true
    )
</script>

<Toaster position="top-center" richColors closeButton />
{@render children()}
{#if overlayScrollbarsEnabled}
    <OverlayScrollbars />
{/if}
<RunOnceMounted />
