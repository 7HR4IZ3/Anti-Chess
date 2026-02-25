import { type ApiError, MatchEventSchema, type MatchEvent } from '@chess/shared'

export type SequencedMatchEvent = {
  sequence: number
  event: MatchEvent
}

export function sequenceAndValidateEvents(
  previousEvents: SequencedMatchEvent[],
  incomingEvents: MatchEvent[]
):
  | {
      ok: true
      events: SequencedMatchEvent[]
    }
  | {
      ok: false
      error: ApiError
    } {
  const next: SequencedMatchEvent[] = []
  let sequence = previousEvents.length

  for (const event of incomingEvents) {
    const parsed = MatchEventSchema.safeParse(event)

    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: 'INVALID_EVENT_PAYLOAD',
          message: 'Event payload failed schema validation',
          details: parsed.error.issues,
        },
      }
    }

    sequence += 1
    next.push({
      sequence,
      event: parsed.data,
    })
  }

  return {
    ok: true,
    events: next,
  }
}
