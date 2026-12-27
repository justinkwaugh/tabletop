import * as Type from 'typebox'

export const BUG_REPORT_DESCRIPTION_MAX_LENGTH = 2000
export const BUG_REPORT_SCREENSHOT_MAX_COUNT = 3
export const BUG_REPORT_SCREENSHOT_MAX_BYTES = 500_000
export const BUG_REPORT_SCREENSHOT_MAX_BASE64_LENGTH =
    Math.ceil(BUG_REPORT_SCREENSHOT_MAX_BYTES / 3) * 4
// Long 18xx games measure 1–2.5 MB; this keeps a local game and an exploration of it together under Discord's 10 MB upload limit.
export const BUG_REPORT_SCENARIO_MAX_LENGTH = 4_000_000

export type BugReportView = Type.Static<typeof BugReportView>
export const BugReportView = Type.Object({
    actionCount: Type.Optional(Type.Integer({ minimum: 0 })),
    inHistory: Type.Boolean(),
    exploring: Type.Boolean()
})

export type BugReportVersions = Type.Static<typeof BugReportVersions>
export const BugReportVersions = Type.Object({
    site: Type.Optional(Type.String({ maxLength: 64 })),
    logic: Type.Optional(Type.String({ maxLength: 64 })),
    ui: Type.Optional(Type.String({ maxLength: 64 }))
})

export type BugReportClient = Type.Static<typeof BugReportClient>
export const BugReportClient = Type.Object({
    userAgent: Type.String({ maxLength: 512 }),
    viewport: Type.String({ maxLength: 64 }),
    installedApp: Type.Boolean()
})

const BugReportScenario = Type.String({
    minLength: 1,
    maxLength: BUG_REPORT_SCENARIO_MAX_LENGTH
})

const JPEG_START_IN_BASE64 = '/9j/'

export type BugReportScreenshot = Type.Static<typeof BugReportScreenshot>
export const BugReportScreenshot = Type.String({
    maxLength: BUG_REPORT_SCREENSHOT_MAX_BASE64_LENGTH,
    pattern: `^${JPEG_START_IN_BASE64}[A-Za-z0-9+/]*={0,2}$`
})

export type BugReportRequest = Type.Static<typeof BugReportRequest>
export const BugReportRequest = Type.Object(
    {
        gameId: Type.String({ minLength: 1 }),
        description: Type.String({
            minLength: 1,
            maxLength: BUG_REPORT_DESCRIPTION_MAX_LENGTH
        }),
        view: BugReportView,
        versions: BugReportVersions,
        client: BugReportClient,
        screenshots: Type.Optional(
            Type.Array(BugReportScreenshot, {
                minItems: 1,
                maxItems: BUG_REPORT_SCREENSHOT_MAX_COUNT
            })
        ),
        localGame: Type.Optional(BugReportScenario),
        exploration: Type.Optional(BugReportScenario)
    },
    { additionalProperties: false }
)
