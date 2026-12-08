import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  isDevMode,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { startWith } from 'rxjs';
import { publicRequiredFieldMessage } from '../forms/public-field-validation';
import {
  type AlertLanguage,
  type AlertSignupChannel,
  createAlertSignupForm,
} from './alert-signup-form';
import { RouterLink } from '@angular/router';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PanelModule } from 'primeng/panel';
import { Ripple } from 'primeng/ripple';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { firstValueFrom } from 'rxjs';
import { WEATHER_ALERT_SIGNUP_FRAGMENT } from '../app-copy/weather-alert-signup-fragment';
import { SiteLanguage, SiteLanguageService } from '../site-language';
import { readWeatherRuntimeConfig } from './weather-runtime-config';
import { WeatherProxyShareService } from './weather-proxy-share';

/** NWS RIDGE standard animated loop and single-frame fallback (same site, KPUX Pueblo). */
const NWS_KPUX_RADAR_LOOP_GIF = 'https://radar.weather.gov/ridge/standard/KPUX_loop.gif';
const NWS_KPUX_RADAR_STATIC_GIF = 'https://radar.weather.gov/ridge/standard/KPUX_0.gif';

const WILEY_POINT_URL = 'https://api.weather.gov/points/38.154,-102.72';
const WILEY_FORECAST_PAGE_URL =
  'https://forecast.weather.gov/MapClick.php?lat=38.155356&lon=-102.719248';
const NWS_FORECAST_MAPS_URL = 'https://www.weather.gov/forecastmaps';
const ALLOWED_ALERT_SIGNUP_ZIP_CODE = '81092';
const DEFAULT_ALERT_LANGUAGE = 'en';

type AlertSignupFeedbackTone = 'success' | 'error';

interface SelectOption<TValue extends string> {
  label: string;
  value: TValue;
}

interface NwsPointResponse {
  properties: {
    forecast: string;
    forecastZone: string;
    relativeLocation?: {
      properties?: {
        city?: string;
        state?: string;
      };
    };
  };
}

interface NwsForecastResponse {
  properties: {
    updatedAt?: string;
    periods: NwsForecastPeriod[];
  };
}

interface NwsForecastPeriod {
  name: string;
  startTime: string;
  isDaytime: boolean;
  temperature: number;
  temperatureUnit: string;
  probabilityOfPrecipitation?: {
    value: number | null;
  };
  windSpeed: string;
  windDirection: string;
  icon?: string | null;
  shortForecast: string;
  detailedForecast: string;
}

interface NwsAlertResponse {
  features: {
    properties: NwsAlertProperties;
  }[];
}

interface NwsAlertProperties {
  event: string;
  headline?: string;
  severity?: string;
  urgency?: string;
  description?: string;
  instruction?: string;
  expires?: string;
}

interface SolarTimes {
  sunrise: string;
  sunset: string;
  photoperiod: string;
}

interface AqiReading {
  category: string;
  aqi: number | null;
  parameter: string;
}

interface WeatherHourlyPeriod {
  timeLabel: string;
  temperatureLabel: string;
  precipitationLabel: string;
  shortForecast: string;
  isDaytime: boolean;
}

interface WeatherProxyResponse {
  locationLabel?: string;
  updatedAt?: string;
  periods?: NwsForecastPeriod[];
  alerts?: NwsAlertProperties[];
  hourlyPeriods?: NwsForecastPeriod[];
  solar?: SolarTimes;
  aqi?: AqiReading | null;
}

interface WeatherPeriod {
  name: string;
  shortForecast: string;
  detailedForecast: string;
  temperatureLabel: string;
  windLabel: string;
  precipitationLabel: string;
  iconUrl?: string;
  iconAlt: string;
  isDaytime: boolean;
}

interface WeatherAlert {
  event: string;
  headline: string;
  severity: string;
  urgency: string;
  instruction?: string;
  expiresLabel?: string;
}

export interface HomepageWeatherAlert {
  total: number;
  event: string;
  headline: string;
  instruction?: string;
  severity?: string;
  urgency?: string;
  forecastUrl: string;
}

interface AlertSignupResponse {
  message?: string;
  unsubscribeUrl?: string;
  error?: string;
}

interface AlertSignupErrorDetails {
  message: string;
  /** @deprecated Auto-switch removed; kept to avoid breaking describeAlertSignupError return shape */
  emailTemporarilyUnavailable: boolean;
}

interface WeatherCopy {
  sectionKicker: string;
  headingPrefix: string;
  sourceDirect: string;
  sourceProxy: string;
  updatedPrefix: string;
  refresh: string;
  refreshing: string;
  openForecast: string;
  loading: string;
  fallbackError: string;
  unavailableError: string;
  refreshError: string;
  windLabel: string;
  precipitationLabel: string;
  precipitationChanceSuffix: string;
  precipitationUnknown: string;
  alertsKicker: string;
  alertsHeading: string;
  asideLandmarkDuringForecastOutage: string;
  oneActiveAlert: string;
  manyActiveAlertsSuffix: string;
  noActiveAlerts: string;
  noAlertsTitle: string;
  noAlertsBody: string;
  unknownSeverity: string;
  unknownUrgency: string;
  expiresPrefix: string;
  residentAlertsKicker: string;
  residentAlertsHeading: string;
  residentAlertsBody: string;
  notificationMethod: string;
  email: string;
  sms: string;
  destinationEmailLabel: string;
  destinationSmsLabel: string;
  destinationEmailPlaceholder: string;
  destinationSmsPlaceholder: string;
  alertLanguage: string;
  optionEnglish: string;
  optionSpanish: string;
  fullName: string;
  fullNamePlaceholder: string;
  zipCode: string;
  signupDisclosure: string;
  privacyPolicyLabel: string;
  smsTermsLabel: string;
  confirmationNote: string;
  submit: string;
  submitting: string;
  manageAlerts: string;
  invalidEmail: string;
  invalidSms: string;
  requiredFieldMessage: string;
  signupSuccess: string;
  signupError: string;
  signupNavLabel: string;
  signupUnavailableBody: string;
  contactTownHallLabel: string;
  forecastMaps: string;
  sunriseLabel: string;
  sunsetLabel: string;
  photoperiodLabel: string;
  aqiLabel: string;
  gddLabel: string;
  gddUnit: string;
  gddTooltip: string;
  hourlyLabel: string;
  sevenDayLabel: string;
  radarLabel: string;
  radarNote: string;
  showRadar: string;
  hideRadar: string;
  radarImageUnavailable: string;
  radarImageOpenNws: string;
  solarUnavailable: string;
  aqiUnavailable: string;
  hourlyUnavailable: string;
  compactFullForecast: string;
  atGlanceAriaLabel: string;
}

const WEATHER_COPY: Record<SiteLanguage, WeatherCopy> = {
  en: {
    sectionKicker: 'Local Weather',
    headingPrefix: 'National Weather Service forecast for',
    sourceDirect: 'Source: weather.gov',
    sourceProxy: 'Source: weather.gov via Town of Wiley AWS weather service',
    updatedPrefix: 'Forecast updated',
    refresh: 'Refresh forecast',
    refreshing: 'Refreshing...',
    openForecast: 'Open full forecast',
    loading: 'Loading official forecast and alerts...',
    fallbackError:
      'Town weather service is temporarily unavailable, so the site fell back to the public National Weather Service feed.',
    unavailableError:
      'The National Weather Service forecast is temporarily unavailable. Please open the full forecast page for the latest official conditions.',
    refreshError:
      'Unable to refresh the National Weather Service forecast right now. Showing the last available weather snapshot when possible.',
    windLabel: 'Wind',
    precipitationLabel: 'Precipitation',
    precipitationChanceSuffix: '% chance of precipitation',
    precipitationUnknown: 'Precipitation chance not listed',
    alertsKicker: 'Alerts',
    alertsHeading: 'Active watches, warnings, and advisories',
    asideLandmarkDuringForecastOutage:
      'Severe weather alert signup and NEXRAD radar while the forecast feed is unavailable',
    oneActiveAlert: '1 active alert',
    manyActiveAlertsSuffix: 'active alerts',
    noActiveAlerts: 'No active alerts',
    noAlertsTitle: 'No active NWS alerts for the Wiley forecast zone.',
    noAlertsBody:
      'Normal conditions do not guarantee there will be no service interruptions. Residents should still monitor town notices for utility, road, or closure updates.',
    unknownSeverity: 'Unknown severity',
    unknownUrgency: 'Unknown urgency',
    expiresPrefix: 'Expires',
    residentAlertsKicker: 'Resident alerts',
    residentAlertsHeading: 'Sign up for severe weather alerts',
    residentAlertsBody:
      'Residents in ZIP code 81092 can sign up for severe weather alerts by SMS text or email. Enter your mobile number or email address below and confirm the link that is sent to you.',
    notificationMethod: 'Notification method',
    email: 'Email',
    sms: 'SMS text',
    destinationEmailLabel: 'Email address',
    destinationSmsLabel: 'Mobile number',
    destinationEmailPlaceholder: 'resident@example.com',
    destinationSmsPlaceholder: '(719) 555-0102',
    alertLanguage: 'Alert language',
    optionEnglish: 'English',
    optionSpanish: 'Spanish',
    fullName: 'Full name (optional)',
    fullNamePlaceholder: 'Jordan Resident',
    zipCode: 'Service ZIP code',
    signupDisclosure:
      'By signing up, you agree to receive transactional severe weather alerts for ZIP code 81092. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help.',
    privacyPolicyLabel: 'Privacy notice',
    smsTermsLabel: 'SMS terms',
    confirmationNote:
      'We send a confirmation first. Alerts do not start until the resident finishes the confirmation step.',
    submit: 'Sign up for alerts',
    submitting: 'Sending confirmation...',
    manageAlerts: 'Manage your alerts or unsubscribe',
    invalidEmail: 'Enter a valid email address before signing up for severe weather alerts.',
    invalidSms: 'Enter a valid mobile number with area code before signing up for text alerts.',
    requiredFieldMessage: 'This field is required.',
    signupSuccess:
      'Request received. Confirm the {language} alert link that was sent before alerts start flowing.',
    signupError:
      'Unable to start severe weather alerts right now. Please try again or contact Town Hall.',
    signupNavLabel: 'Sign up for alerts',
    signupUnavailableBody:
      'Online alert signup is temporarily unavailable. Call Town Hall at (719) 829-4974 for help signing up for weather notifications.',
    contactTownHallLabel: 'Contact Town Hall',
    forecastMaps: 'Browse national forecast maps',
    sunriseLabel: 'Sunrise',
    sunsetLabel: 'Sunset',
    photoperiodLabel: 'Daylight',
    aqiLabel: 'Air Quality',
    gddLabel: 'Projected GDD',
    gddUnit: 'base 50\u00B0F, next 7 days',
    gddTooltip:
      'Growing Degree Days \u2014 a measure of heat accumulation used to predict when crops and plants will reach key growth stages. Calculated using a 50\u00B0F base temperature over the next 7-day forecast.',
    hourlyLabel: 'Hourly forecast',
    sevenDayLabel: '7-day forecast',
    radarLabel: 'NEXRAD Radar',
    radarNote: 'KPUX Pueblo radar \u2014 covers Prowers County',
    showRadar: 'Show radar',
    hideRadar: 'Hide radar',
    radarImageUnavailable:
      'The animated radar image could not be loaded. Try the official NWS radar viewer instead.',
    radarImageOpenNws: 'Open NWS radar for KPUX (Pueblo)',
    solarUnavailable: 'Sunrise, sunset, and daylight times are temporarily unavailable.',
    aqiUnavailable:
      'Air quality data is not available from the EPA source right now. Check weather.gov or call Town Hall for local conditions.',
    hourlyUnavailable:
      'Hourly forecast data is temporarily unavailable. The seven-day forecast below is still current.',
    compactFullForecast: 'Open full forecast',
    atGlanceAriaLabel: 'Weather at a glance',
  },
  es: {
    sectionKicker: 'Clima local',
    headingPrefix: 'Pronostico del Servicio Nacional de Meteorologia para',
    sourceDirect: 'Fuente: weather.gov',
    sourceProxy: 'Fuente: weather.gov mediante el servicio AWS del Pueblo de Wiley',
    updatedPrefix: 'Pronostico actualizado',
    refresh: 'Actualizar pronostico',
    refreshing: 'Actualizando...',
    openForecast: 'Abrir pronostico completo',
    loading: 'Cargando el pronostico oficial y las alertas...',
    fallbackError:
      'El servicio meteorologico del pueblo no esta disponible temporalmente, por lo que el sitio volvio al canal publico del Servicio Nacional de Meteorologia.',
    unavailableError:
      'El pronostico del Servicio Nacional de Meteorologia no esta disponible temporalmente. Abra la pagina completa del pronostico para ver las condiciones oficiales mas recientes.',
    refreshError:
      'No se pudo actualizar el pronostico del Servicio Nacional de Meteorologia en este momento. Se muestra la ultima captura disponible cuando es posible.',
    windLabel: 'Viento',
    precipitationLabel: 'Precipitacion',
    precipitationChanceSuffix: '% de probabilidad de precipitacion',
    precipitationUnknown: 'No se indico la probabilidad de precipitacion',
    alertsKicker: 'Alertas',
    alertsHeading: 'Vigilancias, advertencias y avisos activos',
    asideLandmarkDuringForecastOutage:
      'Registro de alertas meteorologicas graves y radar NEXRAD mientras el canal de pronostico no esta disponible',
    oneActiveAlert: '1 alerta activa',
    manyActiveAlertsSuffix: 'alertas activas',
    noActiveAlerts: 'Sin alertas activas',
    noAlertsTitle: 'No hay alertas activas del NWS para la zona de pronostico de Wiley.',
    noAlertsBody:
      'Las condiciones normales no garantizan que no haya interrupciones de servicio. Los residentes deben seguir revisando los avisos del pueblo para ver actualizaciones sobre servicios, caminos o cierres.',
    unknownSeverity: 'Severidad no indicada',
    unknownUrgency: 'Urgencia no indicada',
    expiresPrefix: 'Vence',
    residentAlertsKicker: 'Alertas para residentes',
    residentAlertsHeading: 'Suscribirse a alertas de clima severo',
    residentAlertsBody:
      'Los residentes del codigo postal 81092 pueden suscribirse a alertas de clima severo por mensaje de texto SMS o correo electronico. Ingrese su numero o correo electronico a continuacion y confirme el enlace que le enviamos.',
    notificationMethod: 'Metodo de notificacion',
    email: 'Correo electronico',
    sms: 'Mensaje SMS',
    destinationEmailLabel: 'Correo electronico',
    destinationSmsLabel: 'Numero celular',
    destinationEmailPlaceholder: 'residente@ejemplo.com',
    destinationSmsPlaceholder: '(719) 555-0102',
    alertLanguage: 'Idioma de la alerta',
    optionEnglish: 'English',
    optionSpanish: 'Espanol',
    fullName: 'Nombre completo (opcional)',
    fullNamePlaceholder: 'Jordan Resident',
    zipCode: 'Codigo postal del servicio',
    signupDisclosure:
      'Al suscribirse, usted acepta recibir alertas transaccionales de clima severo para el codigo postal 81092. La frecuencia de mensajes varia. Pueden aplicarse tarifas de mensajes y datos. Responda STOP para cancelar o HELP para obtener ayuda.',
    privacyPolicyLabel: 'Aviso de privacidad',
    smsTermsLabel: 'Terminos de SMS',
    confirmationNote:
      'Primero enviamos una confirmacion. Las alertas no comienzan hasta que la persona complete ese paso.',
    submit: 'Suscribirse a alertas',
    submitting: 'Enviando confirmacion...',
    manageAlerts: 'Administrar alertas o cancelar la suscripcion',
    invalidEmail:
      'Ingrese un correo electronico valido antes de suscribirse a alertas de clima severo.',
    invalidSms:
      'Ingrese un numero celular valido con codigo de area antes de suscribirse a alertas por texto.',
    requiredFieldMessage: 'Este campo es obligatorio.',
    signupSuccess:
      'Solicitud recibida. Confirme el enlace de alertas en {language} que se envio antes de que empiecen a llegar las alertas.',
    signupError:
      'No fue posible iniciar las alertas de clima severo en este momento. Intente de nuevo o contacte al ayuntamiento.',
    signupNavLabel: 'Suscribirse a alertas',
    signupUnavailableBody:
      'El registro en linea de alertas no esta disponible temporalmente. Llame al Ayuntamiento al (719) 829-4974 para recibir ayuda con las notificaciones meteorologicas.',
    contactTownHallLabel: 'Contactar al Ayuntamiento',
    forecastMaps: 'Explorar mapas nacionales del pronostico',
    sunriseLabel: 'Amanecer',
    sunsetLabel: 'Atardecer',
    photoperiodLabel: 'Luz del dia',
    aqiLabel: 'Calidad del aire',
    gddLabel: 'GDD proyectados',
    gddUnit: 'base 50\u00B0F, proximos 7 dias',
    gddTooltip:
      'Grados D\u00EDa de Crecimiento \u2014 una medida de la acumulaci\u00F3n de calor que se usa para predecir cu\u00E1ndo los cultivos y plantas alcanzar\u00E1n etapas clave de desarrollo. Se calcula con una temperatura base de 50\u00B0F durante los pr\u00F3ximos 7 d\u00EDas.',
    hourlyLabel: 'Pronostico por hora',
    sevenDayLabel: 'Pronostico de 7 dias',
    radarLabel: 'Radar NEXRAD',
    radarNote: 'Radar KPUX Pueblo \u2014 cubre el condado de Prowers',
    showRadar: 'Mostrar radar',
    hideRadar: 'Ocultar radar',
    radarImageUnavailable:
      'No se pudo cargar la imagen animada del radar. Pruebe el visor oficial del NWS.',
    radarImageOpenNws: 'Abrir el radar del NWS para KPUX (Pueblo)',
    solarUnavailable: 'Las horas de amanecer, atardecer y luz del dia no estan disponibles.',
    aqiUnavailable:
      'Los datos de calidad del aire no estan disponibles en la fuente de la EPA en este momento. Consulte weather.gov o llame al Ayuntamiento para las condiciones locales.',
    hourlyUnavailable:
      'El pronostico por hora no esta disponible. El pronostico de 7 dias mas abajo sigue actualizado.',
    compactFullForecast: 'Abrir el pronóstico completo',
    atGlanceAriaLabel: 'Clima de un vistazo',
  },
};

@Component({
  selector: 'app-weather-panel',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    CardModule,
    TagModule,
    PanelModule,
    AccordionModule,
    SkeletonModule,
    TooltipModule,
    Ripple,
  ],
  templateUrl: './localized-weather-panel.html',
  styleUrl: './weather-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LocalizedWeatherPanel {
  private readonly http = inject(HttpClient);
  private readonly weatherProxyShare = inject(WeatherProxyShareService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly siteLanguageService = inject(SiteLanguageService);
  private readonly weatherConfig = readWeatherRuntimeConfig();
  private isDestroyed = false;
  private readonly englishDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  private readonly spanishDateTimeFormatter = new Intl.DateTimeFormat('es-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  protected readonly weatherGovUrl = WILEY_FORECAST_PAGE_URL;
  protected readonly forecastMapsUrl = NWS_FORECAST_MAPS_URL;
  /** Official WRH page for the KPUX radar site when embedded GIFs fail. */
  protected readonly nwsKpuxRadarViewerUrl = 'https://www.weather.gov/wrh/timeseries?site=KPUX';
  readonly compact = input(false);
  readonly activeAlertChange = output<HomepageWeatherAlert | null>();
  protected readonly copy = computed(
    () => WEATHER_COPY[this.siteLanguageService.currentLanguage() || 'en'],
  );
  protected readonly weatherSourceLabel = computed(() => {
    return this.weatherConfig.apiEndpoint ? this.copy().sourceProxy : this.copy().sourceDirect;
  });
  protected readonly alertSignupChannelOptions = computed<SelectOption<AlertSignupChannel>[]>(
    () => [
      { label: this.copy().sms, value: 'sms' },
      { label: this.copy().email, value: 'email' },
    ],
  );
  protected readonly alertSignupLanguageOptions = computed<SelectOption<AlertLanguage>[]>(() => [
    { label: this.copy().optionEnglish, value: 'en' },
    { label: this.copy().optionSpanish, value: 'es' },
  ]);
  protected readonly locationLabel = signal('Wiley, CO');
  protected readonly updatedAtState = signal<string | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly isRefreshing = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly forecastPeriodsState = signal<NwsForecastPeriod[]>([]);
  protected readonly alertRecordsState = signal<NwsAlertProperties[]>([]);
  protected readonly hourlyPeriodsState = signal<NwsForecastPeriod[]>([]);
  protected readonly solarState = signal<SolarTimes | null>(null);
  protected readonly aqiState = signal<AqiReading | null>(null);
  protected readonly alertSignupForm = createAlertSignupForm();

  private readonly alertSignupFormValue = toSignal(
    this.alertSignupForm.valueChanges.pipe(startWith(this.alertSignupForm.getRawValue())),
    { initialValue: this.alertSignupForm.getRawValue() },
  );

  protected readonly alertSignupChannel = computed(
    () => this.alertSignupFormValue().channel,
  );
  protected readonly alertSignupLanguage = computed(
    () => this.alertSignupFormValue().preferredLanguage,
  );
  protected readonly alertSignupDestination = computed(
    () => this.alertSignupFormValue().destination,
  );
  protected readonly alertSignupFullName = computed(() => this.alertSignupFormValue().fullName);
  protected readonly alertSignupFeedback = signal<string | null>(null);
  protected readonly alertSignupFeedbackTone = signal<AlertSignupFeedbackTone>('success');
  protected readonly isAlertSignupSubmitting = signal(false);
  protected readonly alertSignupUnsubscribeUrl = signal<string | null>(null);
  protected readonly radarCollapsed = signal(false);

  protected readonly updatedLabel = computed(() => {
    const updatedAt = this.updatedAtState();

    return updatedAt ? this.formatDateTime(updatedAt) : '';
  });
  protected readonly weatherPeriods = computed(() =>
    this.forecastPeriodsState().map((period) => this.mapPeriod(period)),
  );
  protected readonly weatherAlerts = computed(() =>
    this.alertRecordsState().map((alert) => this.mapAlert(alert)),
  );
  protected readonly currentPeriod = computed(() => this.weatherPeriods()[0] ?? null);
  protected readonly upcomingPeriods = computed(() => this.weatherPeriods().slice(1, 5));
  protected readonly sevenDayPeriods = computed(() => this.weatherPeriods().slice(1, 15));
  protected readonly hourlyPeriods = computed(() =>
    this.hourlyPeriodsState().map((p) => this.mapHourlyPeriod(p)),
  );
  protected readonly solarTimes = computed(() => this.solarState());
  protected readonly aqiData = computed(() => this.aqiState());
  protected readonly hasForecastPayload = computed(() => this.forecastPeriodsState().length > 0);
  protected readonly forecastGdd = computed(() => {
    const periods = this.forecastPeriodsState();
    const BASE_TEMP = 50;
    let gdd = 0;
    for (let i = 0; i + 1 < periods.length; i += 2) {
      const day = periods[i];
      const night = periods[i + 1];
      if (!day?.isDaytime) continue;
      const avg = (day.temperature + night.temperature) / 2;
      gdd += Math.max(0, avg - BASE_TEMP);
    }
    return Math.round(gdd);
  });
  protected readonly hasAlerts = computed(() => this.weatherAlerts().length > 0);
  protected readonly accordionActiveValue = computed(() => (this.hasAlerts() ? [0] : []));
  protected readonly alertSummary = computed(() => {
    const total = this.weatherAlerts().length;

    return total === 1
      ? this.copy().oneActiveAlert
      : `${total} ${this.copy().manyActiveAlertsSuffix}`;
  });
  protected readonly isBusy = computed(() => this.isLoading() || this.isRefreshing());
  protected readonly isAlertSignupEnabled = computed(() => {
    return (
      this.weatherConfig.alertSignup.enabled && Boolean(this.weatherConfig.alertSignup.apiEndpoint)
    );
  });
  protected readonly alertSignupDestinationLabel = computed(() => {
    return this.alertSignupChannel() === 'sms'
      ? this.copy().destinationSmsLabel
      : this.copy().destinationEmailLabel;
  });
  protected readonly alertSignupDestinationPlaceholder = computed(() => {
    return this.alertSignupChannel() === 'sms'
      ? this.copy().destinationSmsPlaceholder
      : this.copy().destinationEmailPlaceholder;
  });
  protected readonly alertSignupDestinationType = computed(() => {
    return this.alertSignupChannel() === 'sms' ? 'tel' : 'email';
  });
  protected readonly alertSignupLanguageLabel = computed(() => {
    return this.alertSignupLanguage() === 'es'
      ? this.copy().optionSpanish
      : this.copy().optionEnglish;
  });
  protected isAlertSignupDestinationValid(): boolean {
    const destinationControl = this.alertSignupForm.controls.destination;

    return destinationControl.valid && destinationControl.value.trim().length > 0;
  }
  protected readonly alertSignupSubmitLabel = computed(() => {
    return this.isAlertSignupSubmitting() ? this.copy().submitting : this.copy().submit;
  });

  /** Current radar GIF URL (loop, then static fallback on error). */
  protected readonly radarDisplayedUrl = signal(NWS_KPUX_RADAR_LOOP_GIF);
  /** True after loop and static GIF both fail to render. */
  protected readonly radarImageBroken = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
    });

    this.alertSignupForm.controls.channel.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.alertSignupForm.controls.destination.setValue('');
        this.alertSignupForm.controls.destination.updateValueAndValidity();
        this.alertSignupFeedback.set(null);
      });

    effect(() => {
      if (this.isLoading()) {
        return;
      }

      if (typeof window === 'undefined') {
        return;
      }

      const hash = window.location.hash.replace(/^#/, '');
      if (hash === WEATHER_ALERT_SIGNUP_FRAGMENT) {
        this.scheduleAlertSignupScroll();
      }
    });

    void this.loadWeather();
  }

  protected scrollToAlertSignup(event?: Event): void {
    event?.preventDefault();

    if (typeof window !== 'undefined') {
      const nextUrl = `${window.location.pathname}${window.location.search}#${WEATHER_ALERT_SIGNUP_FRAGMENT}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }

    this.scheduleAlertSignupScroll();
  }

  private scheduleAlertSignupScroll(maxAttempts = 20): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    let attempts = 0;
    const selector = `#${WEATHER_ALERT_SIGNUP_FRAGMENT}`;

    const attempt = () => {
      attempts += 1;
      const target = document.querySelector<HTMLElement>(selector);

      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });

        if (!target.hasAttribute('tabindex')) {
          target.setAttribute('tabindex', '-1');
        }

        queueMicrotask(() => {
          target.focus({ preventScroll: true });
        });
        return;
      }

      if (attempts < maxAttempts) {
        window.setTimeout(attempt, 100);
      }
    };

    window.setTimeout(attempt, 0);
  }

  protected alertSeverityClass(severity: string): 'danger' | 'warn' | 'info' | 'secondary' {
    const s = (severity ?? '').toLowerCase();
    if (s === 'extreme' || s === 'severe') return 'danger';
    if (s === 'moderate') return 'warn';
    if (s === 'minor') return 'info';
    return 'secondary';
  }

  protected aqiSeverityClass(category: string): 'success' | 'warn' | 'danger' | 'secondary' {
    const c = (category ?? '').toLowerCase();
    if (c === 'good') return 'success';
    if (c.includes('moderate') || c.includes('sensitive')) return 'warn';
    if (c.includes('unhealthy') || c.includes('hazardous') || c.includes('very')) return 'danger';
    return 'secondary';
  }

  protected toggleRadarPanel(): void {
    this.radarCollapsed.update((value) => !value);
  }

  protected onRadarImageError(): void {
    if (this.radarDisplayedUrl() === NWS_KPUX_RADAR_LOOP_GIF) {
      this.radarDisplayedUrl.set(NWS_KPUX_RADAR_STATIC_GIF);
      return;
    }
    this.radarImageBroken.set(true);
  }

  protected onRadarImageLoad(event: Event): void {
    const img = event.target;

    if (!(img instanceof HTMLImageElement) || img.naturalWidth > 0) {
      return;
    }

    this.onRadarImageError();
  }

  protected updateAlertSignupChannel(value: string): void {
    this.alertSignupForm.controls.channel.setValue(value === 'sms' ? 'sms' : 'email');
  }

  protected updateAlertSignupLanguage(value: string): void {
    this.alertSignupForm.controls.preferredLanguage.setValue(
      value === 'es' ? 'es' : DEFAULT_ALERT_LANGUAGE,
    );
    this.alertSignupFeedback.set(null);
  }

  protected updateAlertSignupDestination(value: string): void {
    this.alertSignupForm.controls.destination.setValue(value);
    this.alertSignupFeedback.set(null);
  }

  protected updateAlertSignupFullName(value: string): void {
    this.alertSignupForm.controls.fullName.setValue(value);
    this.alertSignupFeedback.set(null);
  }

  protected alertSignupFieldMessage(
    control: typeof this.alertSignupForm.controls.destination,
    fieldLabel: string,
  ): string | null {
    const copy = this.copy();

    return publicRequiredFieldMessage(control, fieldLabel, {
      requiredFieldMessage: copy.requiredFieldMessage,
      invalidEmailMessage: copy.invalidEmail,
      invalidSmsMessage: copy.invalidSms,
    });
  }

  protected async submitAlertSignup(event?: Event): Promise<void> {
    event?.preventDefault();

    this.alertSignupUnsubscribeUrl.set(null);

    const destinationControl = this.alertSignupForm.controls.destination;
    const { channel, preferredLanguage, destination, fullName } =
      this.alertSignupForm.getRawValue();
    const trimmedDestination = destination.trim();
    const trimmedFullName = fullName.trim();

    if (!this.isAlertSignupEnabled() || this.isAlertSignupSubmitting()) {
      return;
    }

    if (destinationControl.invalid || !trimmedDestination) {
      destinationControl.markAsTouched();
      this.alertSignupFeedbackTone.set('error');
      this.alertSignupFeedback.set(
        this.alertSignupFieldMessage(
          destinationControl,
          this.alertSignupDestinationLabel(),
        ) ?? this.copy().requiredFieldMessage,
      );
      return;
    }

    this.isAlertSignupSubmitting.set(true);
    this.alertSignupFeedback.set(null);

    try {
      const response = await firstValueFrom(
        this.http.post<AlertSignupResponse>(this.buildAlertSignupUrl('/subscriptions'), {
          channel,
          preferredLanguage,
          destination: trimmedDestination,
          fullName: trimmedFullName,
          zipCode: ALLOWED_ALERT_SIGNUP_ZIP_CODE,
        }),
      );

      this.alertSignupFeedbackTone.set('success');
      this.alertSignupFeedback.set(
        this.normalizeWhitespace(
          response.message?.trim() ||
            this.copy().signupSuccess.replace(
              '{language}',
              this.alertSignupLanguageLabel().toLowerCase(),
            ),
        ),
      );
      this.alertSignupUnsubscribeUrl.set(response.unsubscribeUrl?.trim() || null);
      this.alertSignupForm.controls.destination.setValue('');
      this.alertSignupForm.controls.fullName.setValue('');
      this.alertSignupForm.controls.destination.markAsUntouched();
    } catch (error) {
      const signupError = this.readAlertSignupError(error);
      this.alertSignupFeedbackTone.set('error');
      this.alertSignupFeedback.set(signupError.message);
    } finally {
      this.isAlertSignupSubmitting.set(false);
    }
  }

  protected async refreshWeather(): Promise<void> {
    await this.loadWeather(true);
  }

  private async loadWeather(isRefresh = false): Promise<void> {
    if (isRefresh) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    this.loadError.set(null);

    try {
      if (this.weatherConfig.apiEndpoint) {
        await this.loadWeatherFromProxy(isRefresh);
        return;
      }

      await this.loadWeatherFromBrowser();
    } catch {
      if (this.weatherConfig.apiEndpoint && this.weatherConfig.allowBrowserFallback) {
        try {
          await this.loadWeatherFromBrowser();
          this.loadError.set(this.copy().fallbackError);
          return;
        } catch {
          this.loadError.set(this.copy().unavailableError);
        }
      } else {
        this.loadError.set(isRefresh ? this.copy().refreshError : this.copy().unavailableError);
      }

      if (isDevMode()) {
        console.warn(
          '[Weather] NWS unavailable — verify Amplify env var NWS_PROXY_ENDPOINT and Lambda NWS_USER_AGENT',
        );
      }
    } finally {
      this.isLoading.set(false);
      this.isRefreshing.set(false);
    }
  }

  private async loadWeatherFromProxy(bypassCache = false): Promise<void> {
    const endpoint = this.weatherConfig.apiEndpoint;
    const response = await this.weatherProxyShare.load(
      endpoint,
      () => firstValueFrom(this.http.get<WeatherProxyResponse>(endpoint)),
      { bypassCache },
    );

    if (!response.periods?.length) {
      this.weatherProxyShare.clear();
      throw new Error('Weather proxy did not return any forecast periods.');
    }

    if (response.locationLabel?.trim()) {
      this.locationLabel.set(response.locationLabel.trim());
    }

    this.forecastPeriodsState.set(response.periods);
    this.alertRecordsState.set(response.alerts ?? []);
    this.hourlyPeriodsState.set(response.hourlyPeriods ?? []);
    this.solarState.set(response.solar ?? null);
    this.aqiState.set(response.aqi ?? null);
    this.updatedAtState.set(response.updatedAt ?? null);
    this.emitHomepageWeatherAlert();
  }

  private async loadWeatherFromBrowser(): Promise<void> {
    const pointResponse = await firstValueFrom(this.http.get<NwsPointResponse>(WILEY_POINT_URL));
    const zoneCode = this.extractZoneCode(pointResponse.properties.forecastZone);
    const relativeLocation = pointResponse.properties.relativeLocation?.properties;

    if (relativeLocation?.city && relativeLocation.state) {
      this.locationLabel.set(`${relativeLocation.city}, ${relativeLocation.state}`);
    }

    const [forecastResponse, alertResponse] = await Promise.all([
      firstValueFrom(this.http.get<NwsForecastResponse>(pointResponse.properties.forecast)),
      firstValueFrom(
        this.http.get<NwsAlertResponse>(`https://api.weather.gov/alerts/active?zone=${zoneCode}`),
      ),
    ]);

    this.forecastPeriodsState.set(forecastResponse.properties.periods);
    this.alertRecordsState.set(alertResponse.features.map((feature) => feature.properties));
    this.updatedAtState.set(forecastResponse.properties.updatedAt ?? null);
    this.emitHomepageWeatherAlert();
  }

  private emitHomepageWeatherAlert(): void {
    const activeAlerts = this.alertRecordsState();
    const primaryAlert = activeAlerts[0];

    if (!primaryAlert) {
      this.safeEmitAlert(null);
      return;
    }

    this.safeEmitAlert({
      total: activeAlerts.length,
      event: primaryAlert.event,
      headline: this.normalizeWhitespace(
        primaryAlert.headline ?? primaryAlert.description ?? primaryAlert.event,
      ),
      instruction: primaryAlert.instruction
        ? this.normalizeWhitespace(primaryAlert.instruction)
        : undefined,
      severity: primaryAlert.severity,
      urgency: primaryAlert.urgency,
      forecastUrl: this.weatherGovUrl,
    });
  }

  private safeEmitAlert(alert: HomepageWeatherAlert | null): void {
    if (this.isDestroyed) {
      return;
    }

    this.activeAlertChange.emit(alert);
  }

  private extractZoneCode(zoneUrl: string): string {
    const zoneCode = zoneUrl.split('/').pop()?.trim();

    if (!zoneCode) {
      throw new Error('Missing forecast zone code.');
    }

    return zoneCode;
  }

  private mapPeriod(period: NwsForecastPeriod): WeatherPeriod {
    const precipitationValue = period.probabilityOfPrecipitation?.value;

    return {
      name: period.name,
      shortForecast: period.shortForecast,
      detailedForecast: this.normalizeWhitespace(period.detailedForecast),
      temperatureLabel: `${period.temperature}\u00B0${period.temperatureUnit}`,
      windLabel: `${period.windDirection} ${period.windSpeed}`,
      precipitationLabel:
        typeof precipitationValue === 'number'
          ? `${precipitationValue}${this.copy().precipitationChanceSuffix}`
          : this.copy().precipitationUnknown,
      iconUrl: period.icon?.replace('size=medium', 'size=large') ?? undefined,
      iconAlt: `${period.name}: ${period.shortForecast}`,
      isDaytime: period.isDaytime,
    };
  }

  private mapHourlyPeriod(period: NwsForecastPeriod): WeatherHourlyPeriod {
    const startDate = new Date(period.startTime);
    const hour = startDate.getHours();
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 || 12;
    const precipitationValue = period.probabilityOfPrecipitation?.value;
    return {
      timeLabel: `${h12} ${ampm}`,
      temperatureLabel: `${period.temperature}\u00B0${period.temperatureUnit}`,
      precipitationLabel:
        typeof precipitationValue === 'number' && precipitationValue > 0
          ? `${precipitationValue}%`
          : '',
      shortForecast: period.shortForecast,
      isDaytime: period.isDaytime,
    };
  }

  private mapAlert(alert: NwsAlertProperties): WeatherAlert {
    const fallbackHeadline = alert.description?.split('\n').find((line) => line.trim().length);

    return {
      event: alert.event,
      headline: this.normalizeWhitespace(alert.headline ?? fallbackHeadline ?? alert.event),
      severity: alert.severity ?? this.copy().unknownSeverity,
      urgency: alert.urgency ?? this.copy().unknownUrgency,
      instruction: alert.instruction ? this.normalizeWhitespace(alert.instruction) : undefined,
      expiresLabel: alert.expires
        ? `${this.copy().expiresPrefix} ${this.formatDateTime(alert.expires)}`
        : undefined,
    };
  }

  private normalizeWhitespace(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
  }

  private buildAlertSignupUrl(pathname: string): string {
    const baseUrl = this.weatherConfig.alertSignup.apiEndpoint.trim();
    const resolvedBaseUrl =
      typeof window === 'undefined' ? new URL(baseUrl) : new URL(baseUrl, window.location.origin);

    return new URL(
      pathname.replace(/^\/+/, ''),
      resolvedBaseUrl.toString().endsWith('/')
        ? resolvedBaseUrl.toString()
        : `${resolvedBaseUrl.toString()}/`,
    ).toString();
  }

  private readAlertSignupError(error: unknown): AlertSignupErrorDetails {
    if (error instanceof HttpErrorResponse) {
      if (this.isRecord(error.error)) {
        // Standard API error shape: { error: '...' } or { message: '...' }
        for (const key of ['error', 'message', 'errorMessage']) {
          const val = error.error[key];
          if (typeof val === 'string' && val.trim()) {
            return this.describeAlertSignupError(val);
          }
        }
      }

      if (typeof error.error === 'string' && error.error.trim()) {
        return this.describeAlertSignupError(error.error);
      }
    }

    return {
      message: this.copy().signupError,
      emailTemporarilyUnavailable: false,
    };
  }

  private describeAlertSignupError(message: string): AlertSignupErrorDetails {
    const normalizedMessage = this.normalizeWhitespace(message);

    return {
      message: normalizedMessage,
      emailTemporarilyUnavailable: /email confirmations are temporarily unavailable/i.test(
        normalizedMessage,
      ),
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }

  private formatDateTime(value: string): string {
    return (
      this.siteLanguageService.currentLanguage() === 'es'
        ? this.spanishDateTimeFormatter
        : this.englishDateTimeFormatter
    ).format(new Date(value));
  }
}
