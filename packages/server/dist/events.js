import { MatchEventSchema } from '@chess/shared';
export function sequenceAndValidateEvents(previousEvents, incomingEvents) {
    const next = [];
    let sequence = previousEvents.length;
    for (const event of incomingEvents) {
        const parsed = MatchEventSchema.safeParse(event);
        if (!parsed.success) {
            return {
                ok: false,
                error: {
                    code: 'INVALID_EVENT_PAYLOAD',
                    message: 'Event payload failed schema validation',
                    details: parsed.error.issues,
                },
            };
        }
        sequence += 1;
        next.push({
            sequence,
            event: parsed.data,
        });
    }
    return {
        ok: true,
        events: next,
    };
}
//# sourceMappingURL=events.js.map