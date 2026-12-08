import type { AppCopy, MeetingItem } from '../app-copy';
import {
  buildMeetingItems,
  type MeetingsCopy,
} from '../meetings-page/meetings-page.helpers';
import type { LinkedAgendaDocument } from '../public-document-event-link';
import type { CmsCalendarEvent } from '../site-cms-content';

function toMeetingsCopy(copy: AppCopy): MeetingsCopy {
  return {
    calendarCopy: copy.calendarCopy,
    calendarEventFallbackLocation: copy.calendarEventFallbackLocation,
    agendaPdfButtonLabel: copy.meetingsAgendaPdfButtonLabel,
    meetingsAgendaLinkedButtonLabel: copy.meetingsAgendaLinkedButtonLabel,
    documentsHubButtonLabel: copy.meetingsDocumentsHubButtonLabel,
  };
}

/**
 * Homepage meetings preview: upcoming CMS events only.
 * Does not fall back to hardcoded APP_COPY seed rows (those looked like live CMS content).
 */
export function buildHomepageMeetings(
  liveEvents: CmsCalendarEvent[],
  _seedMeetings: MeetingItem[],
  copy: AppCopy,
  locale: string,
  linkedAgendaByEventId: Record<string, LinkedAgendaDocument>,
  _hasExtraNotices?: boolean,
): MeetingItem[] {
  void _seedMeetings;
  void _hasExtraNotices;
  const meetingsCopy = toMeetingsCopy(copy);

  if (liveEvents.length) {
    return buildMeetingItems(liveEvents, [], meetingsCopy, locale, linkedAgendaByEventId);
  }

  return [];
}
