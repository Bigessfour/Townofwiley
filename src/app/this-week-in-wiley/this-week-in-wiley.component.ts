import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { APP_COPY } from '../app-copy';
import { CommunityCalendarService } from '../community-calendar/community-calendar.service';
import { COMMUNITY_CATEGORY_ICONS } from '../community-calendar/community-calendar.types';
import { applyAppCopySiteCopyOverrides } from '../site-copy-overrides';
import { LocalizedCmsContentStore } from '../site-cms-content';
import { SiteLanguageService } from '../site-language';
import { selectThisWeekOrUpcoming, type ThisWeekEventItem } from './this-week-events';

@Component({
  selector: 'app-this-week-in-wiley',
  imports: [ButtonModule, RouterLink],
  templateUrl: './this-week-in-wiley.component.html',
  styleUrl: './this-week-in-wiley.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThisWeekInWileyComponent implements OnInit {
  private readonly communityCalendar = inject(CommunityCalendarService);
  private readonly cmsStore = inject(LocalizedCmsContentStore);
  private readonly siteLanguage = inject(SiteLanguageService);

  protected readonly categoryIcons = COMMUNITY_CATEGORY_ICONS;
  private readonly communityItems = signal<ThisWeekEventItem[]>([]);

  private readonly appCopy = computed(() => {
    const lang = this.siteLanguage.currentLanguage() === 'es' ? 'es' : 'en';
    return applyAppCopySiteCopyOverrides(
      APP_COPY[lang],
      (key) => this.cmsStore.getSiteCopy(key),
      lang,
    );
  });

  protected readonly copy = computed(() => {
    const c = this.appCopy();
    return {
      kicker: c.thisWeekKicker,
      thisWeekHeading: c.thisWeekHeading,
      comingUpHeading: c.thisWeekComingUpHeading,
      empty: c.thisWeekEmpty,
      viewCalendar: c.thisWeekViewCalendar,
      communityBadge: this.siteLanguage.currentLanguage() === 'es' ? 'Comunidad' : 'Community',
      officialBadge:
        this.siteLanguage.currentLanguage() === 'es' ? 'Reunión del pueblo' : 'Town meeting',
    };
  });

  protected readonly selection = computed(() => {
    const official: ThisWeekEventItem[] = this.cmsStore.events().map((event) => ({
      id: `official-${event.id}`,
      title: event.title,
      startDateTime: event.start,
      endDateTime: event.end,
      location: event.location,
      source: 'official' as const,
      href: `/meetings#event-${event.id}`,
    }));
    return selectThisWeekOrUpcoming([...official, ...this.communityItems()]);
  });

  protected readonly heading = computed(() => {
    const c = this.copy();
    return this.selection().mode === 'thisWeek' ? c.thisWeekHeading : c.comingUpHeading;
  });

  protected formatWhen(iso: string): string {
    const locale = this.siteLanguage.currentLanguage() === 'es' ? 'es-US' : 'en-US';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return iso;
    }
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }

  ngOnInit(): void {
    this.communityCalendar.listEvents().subscribe({
      next: (events) => {
        this.communityItems.set(
          events.map((event) => ({
            id: `community-${event.eventId}`,
            title: event.title,
            startDateTime: event.startDateTime,
            endDateTime: event.endDateTime,
            location: event.location,
            source: 'community' as const,
            href: '/meetings#community',
          })),
        );
      },
      error: () => this.communityItems.set([]),
    });
  }
}
