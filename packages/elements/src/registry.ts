/**
 * Every element. Importing this module registers all of them — use per-component imports
 * (`@prismora/elements/button`) to ship only what you use.
 */
import { PmAccordion, PmAccordionItem } from './components/accordion';
import { PmBackToTop } from './components/back-to-top';
import { PmBanner } from './components/banner';
import { PmMarquee } from './components/marquee';
import { PmScrollArea } from './components/scroll-area';
import { PmZoom } from './components/zoom';
import { PmFilterBar } from './components/filter-bar';
import { PmBulkBar } from './components/bulk-bar';
import { PmWizard, PmWizardStep } from './components/wizard';
import { PmNotificationCenter } from './components/notification-center';
import { PmCompare } from './components/compare';
import { PmTypewriter } from './components/typewriter';
import { PmAiResponse } from './components/ai-response';
import { PmStatus } from './components/status';
import { PmResult } from './components/result';
import { PmCollapsible } from './components/collapsible';
import { PmFab } from './components/fab';
import { PmPhoneInput } from './components/phone-input';
import { PmCookieConsent } from './components/cookie-consent';
import { PmKanban } from './components/kanban';
import { PmShareButton } from './components/share-button';
import { PmInlineEdit } from './components/inline-edit';
import { PmEditor } from './components/editor';
import { PmBlockEditor } from './components/block-editor';
import { PmScheduler } from './components/scheduler';
import { PmTreeSelect } from './components/tree-select';
import { PmCascader } from './components/cascader';
import { PmTransfer } from './components/transfer';
import { PmTour } from './components/tour';
import { PmSignature } from './components/signature';
import { PmVirtualList } from './components/virtual-list';
import { PmQrCode } from './components/qr-code';
import { PmCodeBlock } from './components/code-block';
import { PmMenubar } from './components/menubar';
import { PmChat, PmChatMessage, PmComposer } from './components/chat';
import { PmCheckboxGroup, PmChoice } from './components/checkbox-group';
import { PmCountdown } from './components/countdown';
import { PmForm } from './components/form';
import { PmFormatNumber } from './components/format-number';
import { PmChart } from './components/chart';
import { PmDescriptionItem, PmDescriptionList } from './components/description-list';
import { PmImage } from './components/image';
import { PmMeter } from './components/meter';
import { PmSparkline } from './components/sparkline';
import { PmAlert } from './components/alert';
import { PmAvatar } from './components/avatar';
import { PmAvatarGroup } from './components/avatar-group';
import { PmBadge } from './components/badge';
import { PmIndicator } from './components/indicator';
import { PmPullRefresh } from './components/pull-refresh';
import { PmBreadcrumb, PmBreadcrumbItem } from './components/breadcrumb';
import { PmButton } from './components/button';
import { PmButtonGroup } from './components/button-group';
import { PmCalendar } from './components/calendar';
import { PmCard } from './components/card';
import { PmCarousel } from './components/carousel';
import { PmCheckbox } from './components/checkbox';
import { PmColorPicker } from './components/color-picker';
import { PmCombobox } from './components/combobox';
import { PmCommand, PmCommandItem } from './components/command';
import { PmContextMenu } from './components/context-menu';
import { PmCopyButton } from './components/copy-button';
import { PmDataTable } from './components/data-table';
import { PmDatePicker } from './components/date-picker';
import { PmDialog } from './components/dialog';
import { PmDivider } from './components/divider';
import { PmDrawer } from './components/drawer';
import { PmEmptyState } from './components/empty-state';
import { PmFileUpload } from './components/file-upload';
import { PmIcon } from './components/icon';
import { PmInput } from './components/input';
import { PmKbd } from './components/kbd';
import { PmList, PmListItem } from './components/list';
import { PmMenu } from './components/menu';
import { PmNav, PmNavGroup, PmNavItem } from './components/nav';
import { PmNumberInput } from './components/number-input';
import { PmPagination } from './components/pagination';
import { PmPinInput } from './components/pin-input';
import { PmPopover } from './components/popover';
import { PmProgress } from './components/progress';
import { PmRadio, PmRadioGroup } from './components/radio-group';
import { PmRangeSlider } from './components/range-slider';
import { PmRating } from './components/rating';
import { PmRelativeTime } from './components/relative-time';
import { PmSegment, PmSegmented } from './components/segmented';
import { PmSelect } from './components/select';
import { PmSkeleton } from './components/skeleton';
import { PmSlider } from './components/slider';
import { PmSortable } from './components/sortable';
import { PmSpinner } from './components/spinner';
import { PmSplitter } from './components/splitter';
import { PmStat } from './components/stat';
import { PmStep, PmSteps } from './components/steps';
import { PmSwitch } from './components/switch';
import { PmTab, PmTabPanel, PmTabs } from './components/tabs';
import { PmTable } from './components/table';
import { PmTag } from './components/tag';
import { PmTextarea } from './components/textarea';
import { PmThemeSwitch } from './components/theme-switch';
import { PmThemeSettings } from './components/theme-settings';
import { PmTimePicker } from './components/time-picker';
import { PmTimeline, PmTimelineItem } from './components/timeline';
import { PmToaster } from './components/toaster';
import { PmToggle, PmToggleGroup } from './components/toggle-group';
import { PmToolbar } from './components/toolbar';
import { PmToc } from './components/toc';
import { PmNavFilter } from './components/nav-filter';
import { PmApp } from './components/app';
import { PmAppBar } from './components/app-bar';
import { PmTooltip } from './components/tooltip';
import { PmTree, PmTreeItem } from './components/tree';
import { shared } from './shared';
import { VERSION } from './version';

/** Tag name → class. */
export const TAGS = {
  'pm-accordion': PmAccordion,
  'pm-accordion-item': PmAccordionItem,
  'pm-alert': PmAlert,
  'pm-avatar': PmAvatar,
  'pm-avatar-group': PmAvatarGroup,
  'pm-badge': PmBadge,
  'pm-back-to-top': PmBackToTop,
  'pm-banner': PmBanner,
  'pm-marquee': PmMarquee,
  'pm-scroll-area': PmScrollArea,
  'pm-zoom': PmZoom,
  'pm-filter-bar': PmFilterBar,
  'pm-bulk-bar': PmBulkBar,
  'pm-wizard': PmWizard,
  'pm-wizard-step': PmWizardStep,
  'pm-notification-center': PmNotificationCenter,
  'pm-compare': PmCompare,
  'pm-typewriter': PmTypewriter,
  'pm-ai-response': PmAiResponse,
  'pm-status': PmStatus,
  'pm-result': PmResult,
  'pm-collapsible': PmCollapsible,
  'pm-fab': PmFab,
  'pm-phone-input': PmPhoneInput,
  'pm-cookie-consent': PmCookieConsent,
  'pm-kanban': PmKanban,
  'pm-share-button': PmShareButton,
  'pm-inline-edit': PmInlineEdit,
  'pm-editor': PmEditor,
  'pm-block-editor': PmBlockEditor,
  'pm-scheduler': PmScheduler,
  'pm-tree-select': PmTreeSelect,
  'pm-cascader': PmCascader,
  'pm-transfer': PmTransfer,
  'pm-tour': PmTour,
  'pm-signature': PmSignature,
  'pm-virtual-list': PmVirtualList,
  'pm-qr-code': PmQrCode,
  'pm-code-block': PmCodeBlock,
  'pm-menubar': PmMenubar,
  'pm-chat': PmChat,
  'pm-chat-message': PmChatMessage,
  'pm-checkbox-group': PmCheckboxGroup,
  'pm-choice': PmChoice,
  'pm-composer': PmComposer,
  'pm-countdown': PmCountdown,
  'pm-form': PmForm,
  'pm-format-number': PmFormatNumber,
  'pm-chart': PmChart,
  'pm-description-item': PmDescriptionItem,
  'pm-description-list': PmDescriptionList,
  'pm-image': PmImage,
  'pm-meter': PmMeter,
  'pm-sparkline': PmSparkline,
  'pm-indicator': PmIndicator,
  'pm-pull-refresh': PmPullRefresh,
  'pm-breadcrumb': PmBreadcrumb,
  'pm-breadcrumb-item': PmBreadcrumbItem,
  'pm-button': PmButton,
  'pm-button-group': PmButtonGroup,
  'pm-calendar': PmCalendar,
  'pm-card': PmCard,
  'pm-carousel': PmCarousel,
  'pm-checkbox': PmCheckbox,
  'pm-color-picker': PmColorPicker,
  'pm-combobox': PmCombobox,
  'pm-command': PmCommand,
  'pm-command-item': PmCommandItem,
  'pm-context-menu': PmContextMenu,
  'pm-copy-button': PmCopyButton,
  'pm-data-table': PmDataTable,
  'pm-date-picker': PmDatePicker,
  'pm-dialog': PmDialog,
  'pm-divider': PmDivider,
  'pm-drawer': PmDrawer,
  'pm-empty-state': PmEmptyState,
  'pm-file-upload': PmFileUpload,
  'pm-icon': PmIcon,
  'pm-input': PmInput,
  'pm-kbd': PmKbd,
  'pm-list': PmList,
  'pm-list-item': PmListItem,
  'pm-menu': PmMenu,
  'pm-nav': PmNav,
  'pm-nav-filter': PmNavFilter,
  'pm-nav-group': PmNavGroup,
  'pm-nav-item': PmNavItem,
  'pm-number-input': PmNumberInput,
  'pm-pagination': PmPagination,
  'pm-pin-input': PmPinInput,
  'pm-popover': PmPopover,
  'pm-progress': PmProgress,
  'pm-radio': PmRadio,
  'pm-radio-group': PmRadioGroup,
  'pm-range-slider': PmRangeSlider,
  'pm-rating': PmRating,
  'pm-relative-time': PmRelativeTime,
  'pm-segment': PmSegment,
  'pm-segmented': PmSegmented,
  'pm-select': PmSelect,
  'pm-skeleton': PmSkeleton,
  'pm-slider': PmSlider,
  'pm-sortable': PmSortable,
  'pm-spinner': PmSpinner,
  'pm-splitter': PmSplitter,
  'pm-stat': PmStat,
  'pm-step': PmStep,
  'pm-steps': PmSteps,
  'pm-switch': PmSwitch,
  'pm-tab': PmTab,
  'pm-tab-panel': PmTabPanel,
  'pm-tabs': PmTabs,
  'pm-table': PmTable,
  'pm-tag': PmTag,
  'pm-textarea': PmTextarea,
  'pm-theme-switch': PmThemeSwitch,
  'pm-theme-settings': PmThemeSettings,
  'pm-time-picker': PmTimePicker,
  'pm-timeline': PmTimeline,
  'pm-timeline-item': PmTimelineItem,
  'pm-toaster': PmToaster,
  'pm-toggle': PmToggle,
  'pm-toggle-group': PmToggleGroup,
  'pm-toolbar': PmToolbar,
  'pm-toc': PmToc,
  'pm-app': PmApp,
  'pm-app-bar': PmAppBar,
  'pm-tooltip': PmTooltip,
  'pm-tree': PmTree,
  'pm-tree-item': PmTreeItem,
} as const;

// Two versions on one page share one set of registered elements (the first to load wins): say so once.
const loaded = shared('version', () => VERSION);
if (loaded !== VERSION) console.warn(`Prismora: versions ${loaded} and ${VERSION} of @prismora/elements are both loaded; the elements of ${loaded} are in use. Install one version (run "prismora doctor").`);

/**
 * Every element is already registered when this module loads, so this does nothing.
 * @deprecated since 0.2.0: use `import '@prismora/elements/define'`.
 */
export function define(_tags?: (keyof typeof TAGS)[]): void {}
