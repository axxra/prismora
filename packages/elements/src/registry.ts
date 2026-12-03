/**
 * Every element. Importing this module registers all of them — use per-component imports
 * (`@prismora/elements/button`) to ship only what you use.
 */
import { PmAccordion, PmAccordionItem } from './components/accordion';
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
import { PmTimePicker } from './components/time-picker';
import { PmTimeline, PmTimelineItem } from './components/timeline';
import { PmToaster } from './components/toaster';
import { PmToggle, PmToggleGroup } from './components/toggle-group';
import { PmToolbar } from './components/toolbar';
import { PmTooltip } from './components/tooltip';
import { PmTree, PmTreeItem } from './components/tree';

/** Tag name → class. */
export const TAGS = {
  'pm-accordion': PmAccordion,
  'pm-accordion-item': PmAccordionItem,
  'pm-alert': PmAlert,
  'pm-avatar': PmAvatar,
  'pm-avatar-group': PmAvatarGroup,
  'pm-badge': PmBadge,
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
  'pm-time-picker': PmTimePicker,
  'pm-timeline': PmTimeline,
  'pm-timeline-item': PmTimelineItem,
  'pm-toaster': PmToaster,
  'pm-toggle': PmToggle,
  'pm-toggle-group': PmToggleGroup,
  'pm-toolbar': PmToolbar,
  'pm-tooltip': PmTooltip,
  'pm-tree': PmTree,
  'pm-tree-item': PmTreeItem,
} as const;

/** Kept for compatibility: every element is already registered when this module loads. */
export function define(_tags?: (keyof typeof TAGS)[]): void {}
