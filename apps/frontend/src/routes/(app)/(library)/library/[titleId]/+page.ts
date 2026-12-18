import { error } from '@sveltejs/kit'
import { AuthorizationCategory } from '@tabletop/frontend-components'
import { getAppContext } from '$lib/stores/appContext.svelte'
import { availableCatalogEntries } from '$lib/utils/libraryTitles'
import { m } from '$lib/paraglide/messages'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ params, url }) => {
    const { authorizationService, catalogService, libraryService } = getAppContext()
    await authorizationService.initialize()

    if (!authorizationService.getSessionUser()) {
        await catalogService.whenReady()
        const entry = availableCatalogEntries(catalogService.entries).find(
            (title) => title.id === params.titleId
        )
        if (entry) return { view: 'visitor' as const, entry }
    }

    await authorizationService.authorizeRoute({
        category: AuthorizationCategory.ActiveUser,
        intendedUrl: url
    })
    await libraryService.whenReady()
    const user = authorizationService.getSessionUser()
    const title =
        user && libraryService.getTitles(user).find((title) => title.info.id === params.titleId)
    if (!title) error(404, m.library_title_unavailable())
    return { view: 'player' as const, title }
}
