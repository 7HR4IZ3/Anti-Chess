import { type ApiError, type MatchEvent } from '@chess/shared';
export type SequencedMatchEvent = {
    sequence: number;
    event: MatchEvent;
};
export declare function sequenceAndValidateEvents(previousEvents: SequencedMatchEvent[], incomingEvents: MatchEvent[]): {
    ok: true;
    events: SequencedMatchEvent[];
} | {
    ok: false;
    error: ApiError;
};
//# sourceMappingURL=events.d.ts.map