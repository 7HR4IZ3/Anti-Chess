import { sequenceAndValidateEvents } from './events'

describe('sequenceAndValidateEvents', () => {
  test('sequences valid events from previous offset', () => {
    const result = sequenceAndValidateEvents(
      [
        {
          sequence: 1,
          event: {
            matchId: 'm-1',
            type: 'match.created',
            timestamp: 1,
            payload: {},
          },
        },
      ],
      [
        {
          matchId: 'm-1',
          type: 'state.updated',
          timestamp: 2,
          payload: { turnNumber: 1 },
        },
      ]
    )

    expect(result.ok).toBe(true)

    if (result.ok) {
      expect(result.events.length).toBe(1)
      expect(result.events[0].sequence).toBe(2)
      expect(result.events[0].event.type).toBe('state.updated')
    }
  })

  test('rejects invalid event payloads', () => {
    const result = sequenceAndValidateEvents(
      [],
      [
        {
          matchId: '',
          type: 'state.updated',
          timestamp: 2,
          payload: {},
        } as unknown as {
          matchId: string
          type: 'state.updated'
          timestamp: number
          payload: unknown
        },
      ]
    )

    expect(result.ok).toBe(false)

    if (!result.ok) {
      expect(result.error.code).toBe('INVALID_EVENT_PAYLOAD')
    }
  })
})
