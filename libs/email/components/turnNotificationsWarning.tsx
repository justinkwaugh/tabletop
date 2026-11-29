import { Button, Section, Text } from '@react-email/components'
import type { CSSProperties } from 'react'
import { darkPalette, darkStyles as styles } from './darkCard.js'
import { m, type Locale } from '../i18n.js'

const warning = {
    panel: {
        ...styles.panel,
        backgroundColor: darkPalette.warningSurface,
        border: `1px solid ${darkPalette.gold}`,
    },
    heading: {
        margin: 0,
        fontSize: '18px',
        lineHeight: '1.3',
        fontWeight: 700,
        color: darkPalette.gold,
    },
    body: { margin: '6px 0 0', fontSize: '14px', lineHeight: '1.55', color: darkPalette.bodyText },
    buttonRow: { textAlign: 'left', padding: '16px 0 0' },
    button: {
        ...styles.button,
        backgroundColor: darkPalette.gold,
        border: `1px solid ${darkPalette.gold}`,
        color: darkPalette.card,
        fontWeight: 700,
    },
} satisfies Record<string, CSSProperties>

export const TurnNotificationsWarning = ({
    notificationsUrl,
    locale,
}: {
    notificationsUrl: string
    locale: Locale
}) => (
    <Section style={warning.panel}>
        <Text style={warning.heading}>
            {m.email_turn_notifications_warning_heading({}, { locale })}
        </Text>
        <Text style={warning.body}>{m.email_turn_notifications_warning_body({}, { locale })}</Text>
        <Section style={warning.buttonRow}>
            <Button href={notificationsUrl} style={warning.button}>
                {m.email_turn_notifications_warning_button({}, { locale })}
            </Button>
        </Section>
    </Section>
)
