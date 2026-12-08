import { flushSync } from 'svelte'
import * as Type from 'typebox'
import { expect, it, vi } from 'vitest'
import type { PreferenceChange, PreferenceResponse } from '@tabletop/common'
import { DummyRemoteApiService } from '../harness/dummyRemoteApiService.js'
import { TitlePreferences } from './titlePreferences.svelte.js'

const schema = Type.Object({ notes: Type.Array(Type.String()) })
const definition = { title: { schema, defaults: { notes: [] }, version: 1 } }

/** A backend that another device writes to just before this one's first write arrives. */
class ContestedApi extends DummyRemoteApiService {
    stored = response(['first'], 1)
    private contested = false
    getTitlePreferences = async () => this.stored
    updateTitlePreferences = async (
        _titleId: string,
        _userId: string,
        change: PreferenceChange,
        etag: string
    ) => {
        if (!this.contested) {
            this.contested = true
            this.stored = response(['first', 'elsewhere'], 2)
        }
        if (etag !== this.stored.etag) throw Object.assign(new Error('Conflict'), { status: 412 })
        this.stored = {
            data: { title: { version: 1, revision: 3, values: change.set } },
            etag: '3'
        }
        return this.stored
    }
}
function response(notes: string[], revision: number): PreferenceResponse {
    return { data: { title: { version: 1, revision, values: { notes } } }, etag: String(revision) }
}
async function open(api: DummyRemoteApiService) {
    const preferences = new TitlePreferences(
        definition,
        'title',
        api,
        () => 'alice',
        () => {}
    )
    flushSync()
    await vi.waitFor(() => expect(preferences.ready).toBe(true))
    return preferences
}

it('works a change out again from what another device stored first', async () => {
    const api = new ContestedApi()
    const preferences = await open(api)
    const saving = preferences.save(({ notes }) => ({ notes: [...notes, 'here'] }))
    expect(preferences.values.notes).toEqual(['first', 'here'])
    expect(await saving).toBe(true)
    expect(preferences.values.notes).toEqual(['first', 'elsewhere', 'here'])
    preferences.dispose()
})

it('is unavailable where the account’s preferences could not be loaded', async () => {
    const api = new ContestedApi()
    const loaded = await open(api)
    expect(loaded.unavailable).toBe(false)
    loaded.dispose()
    api.getTitlePreferences = async () => {
        throw new Error('Offline')
    }
    const failed = await open(api)
    expect(failed.unavailable).toBe(true)
    failed.dispose()
})
