/**
 * The curated icon set. `tools/build-icons.ts` reads this list and writes `src/icons.ts` from Lucide (ISC licence).
 *
 * An entry is the icon's name, or `name=lucide-name` when our name differs from Lucide's file name. Names are part of
 * the public API (`<pm-icon name="…">` and the camelCase export): add freely, never rename or remove one
 * (`test/icons.test.ts` keeps the names of earlier releases).
 */
export interface IconGroup { id: string; label: string; icons: string[] }

export const ICON_GROUPS: IconGroup[] = [
  { id: 'navigation', label: 'Navigation', icons: [
    'menu', 'x', 'home', 'search', 'chevron-down', 'chevron-up', 'chevron-left', 'chevron-right', 'chevrons-up-down',
    'chevrons-left', 'chevrons-right', 'chevrons-up', 'chevrons-down', 'chevron-first', 'chevron-last',
    'more-horizontal', 'more-vertical', 'external-link', 'panel-left', 'panel-right', 'panel-left-close', 'panel-left-open',
    'panel-bottom', 'panel-top', 'layout-dashboard', 'layout-grid', 'layout-list', 'layout-template',
    'app-window', 'compass', 'navigation', 'route', 'signpost', 'log-in', 'log-out', 'door-open', 'command', 'option',
    'corner-down-left', 'corner-down-right', 'corner-up-left', 'corner-up-right', 'undo-2', 'redo-2', 'history',
  ] },
  { id: 'arrows', label: 'Arrows', icons: [
    'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'arrow-up-right', 'arrow-up-left', 'arrow-down-right', 'arrow-down-left',
    'arrow-left-right', 'arrow-up-down', 'arrow-right-left', 'arrow-down-up', 'arrow-big-up', 'arrow-big-down',
    'arrow-up-to-line', 'arrow-down-to-line', 'arrow-up-from-line', 'arrow-down-from-line', 'move', 'move-horizontal', 'move-vertical',
    'refresh=refresh-cw', 'refresh-ccw', 'rotate-ccw', 'rotate-cw', 'repeat', 'repeat-2', 'shuffle', 'iteration-cw',
    'trending-up', 'trending-down', 'trending-up-down', 'expand', 'shrink', 'maximize', 'minimize', 'maximize-2', 'minimize-2',
    'fullscreen', 'scan', 'merge', 'split', 'git-compare-arrows', 'mouse-pointer', 'mouse-pointer-click', 'pointer', 'hand',
  ] },
  { id: 'actions', label: 'Actions', icons: [
    'plus', 'minus', 'check', 'check-check', 'edit', 'pencil', 'pencil-line', 'eraser', 'trash', 'trash-2', 'copy', 'copy-check', 'clipboard',
    'clipboard-check', 'clipboard-list', 'clipboard-copy', 'clipboard-paste', 'scissors', 'download', 'upload', 'cloud-download',
    'cloud-upload', 'save', 'share', 'share-2', 'send', 'forward', 'reply', 'reply-all', 'link', 'link-2', 'unlink', 'paperclip', 'pin', 'pin-off',
    'bookmark', 'bookmark-plus', 'bookmark-check', 'star', 'star-half', 'star-off', 'heart', 'heart-off', 'thumbs-up', 'thumbs-down',
    'filter', 'filter-x', 'sliders', 'sliders-vertical', 'settings', 'settings-2', 'wrench', 'hammer', 
    'zoom-in', 'zoom-out', 'eye', 'eye-off', 'power', 'power-off', 'plug', 'unplug', 'toggle-left', 'toggle-right',
    'plus-circle', 'minus-circle', 'plus-square', 'minus-square', 'list-plus', 'list-minus', 'list-x', 'archive', 'archive-restore', 'archive-x',
    'printer', 'qr-code', 'scan-line', 'scan-barcode', 'barcode', 'wand', 'wand-sparkles', 'sparkles', 'sparkle', 'grip-vertical', 'grip-horizontal', 'grip',
    'ban', 'circle-slash', 'undo', 'redo', 'import', 'recycle', 'paint-bucket', 'paintbrush', 'brush', 'palette', 'pipette', 'crop', 'flip-horizontal', 'flip-vertical',
  ] },
  { id: 'status', label: 'Status and feedback', icons: [
    'info', 'alert-circle', 'alert-triangle', 'alert-octagon', 'check-circle', 'check-circle-2', 'x-circle', 'x-octagon', 'help-circle', 'circle', 'circle-dot',
    'circle-dashed', 'circle-check-big', 'badge', 'badge-check', 'badge-alert', 'badge-info', 'badge-percent', 'badge-dollar-sign', 'badge-x',
    'bell', 'bell-off', 'bell-ring', 'bell-plus', 'bell-dot', 'loader', 'loader-circle', 'hourglass', 'timer', 'timer-off', 'timer-reset',
    'shield', 'shield-check', 'shield-alert', 'shield-x', 'shield-off', 'shield-question', 'shield-ban', 'siren', 'megaphone', 'party-popper', 
    'flag', 'flag-off', 'flag-triangle-right', 'lightbulb', 'lightbulb-off', 'flame', 'zap', 'zap-off', 'bug', 'bug-off', 'construction', 'life-buoy',
    'smile', 'frown', 'meh', 'laugh', 'angry', 'smile-plus', 'square', 'square-check', 'square-check-big', 'square-x', 'square-dashed', 'triangle', 'diamond', 'hexagon', 'octagon',
  ] },
  { id: 'files', label: 'Files and folders', icons: [
    'file', 'file-text', 'file-plus', 'file-minus', 'file-check', 'file-x', 'file-search', 'file-code', 'file-json', 'file-image', 'file-video', 'file-audio',
    'file-spreadsheet', 'file-chart-column', 'file-archive', 'file-lock', 'file-key', 'file-up', 'file-down', 'file-input', 'file-output', 'file-diff', 'file-pen', 'file-warning', 'file-clock', 'file-stack', 'file-type', 'files',
    'folder', 'folder-open', 'folder-plus', 'folder-minus', 'folder-check', 'folder-x', 'folder-search', 'folder-lock', 'folder-up', 'folder-down', 'folder-input', 'folder-output', 'folder-tree', 'folder-git', 'folder-sync', 'folder-archive', 'folder-closed', 'folders',
    'notebook', 'notebook-pen', 'notepad-text', 'sticky-note', 'book', 'book-open', 'book-marked', 'book-copy', 'library', 'newspaper', 'scroll-text', 'receipt', 'receipt-text',
    'hard-drive', 'hard-drive-download', 'hard-drive-upload', 'package', 'package-open', 'package-check', 'package-plus', 'package-x', 'package-search', 'box', 'boxes', 'archive', 'paperclip',
  ] },
  { id: 'communication', label: 'Communication', icons: [
    'mail', 'mail-open', 'mail-plus', 'mail-check', 'mail-x', 'mail-search', 'mail-warning', 'mails', 'inbox', 'at-sign', 'send-horizontal',
    'message-circle', 'message-square', 'message-square-text', 'message-square-plus', 'message-square-dot', 'message-square-more', 'message-circle-more', 'messages-square', 'message-square-reply', 'message-square-warning',
    'phone', 'phone-call', 'phone-incoming', 'phone-outgoing', 'phone-missed', 'phone-off', 'phone-forwarded', 'voicemail', 'video', 'video-off', 'webcam',
    'mic', 'mic-off', 'headphones', 'headset', 'speech', 'languages', 'rss', 'podcast', 'radio', 'antenna', 'contact', 'contact-round', 'book-user', 'hash', 'quote', 'megaphone',
  ] },
  { id: 'people', label: 'People and accounts', icons: [
    'user', 'users', 'user-plus', 'user-minus', 'user-check', 'user-x', 'user-cog', 'user-pen', 'user-search', 'user-lock', 'user-round', 'users-round', 'user-round-plus', 'user-round-check', 'user-round-x',
    'circle-user', 'circle-user-round', 'square-user', 'id-card', 'baby', 'person-standing', 'accessibility', 'hand-heart', 'handshake', 'hand-helping', 'hand-coins', 'crown', 'award', 'medal', 'trophy', 'graduation-cap',
    'building', 'building-2', 'briefcase', 'briefcase-business', 'network', 'workflow', 'waypoints', 'group', 'ungroup',
  ] },
  { id: 'security', label: 'Security', icons: [
    'lock', 'unlock', 'lock-keyhole', 'lock-keyhole-open', 'key', 'key-round', 'key-square', 'fingerprint', 'scan-face', 'scan-eye', 'shield-user', 'shield-ellipsis',
    'eye-closed', 'vault', 'file-lock-2', 'user-lock', 'door-closed', 'cctv', 'radar', 'ghost', 'skull', 'venetian-mask', 'rectangle-ellipsis', 'asterisk', 'binary',
  ] },
  { id: 'commerce', label: 'Commerce and finance', icons: [
    'shopping-cart', 'shopping-bag', 'shopping-basket', 'store', 'credit-card', 'wallet', 'wallet-cards', 'wallet-minimal', 'banknote', 'banknote-arrow-up', 'banknote-arrow-down', 'coins', 'piggy-bank', 'landmark', 'hand-coins',
    'dollar-sign', 'euro', 'pound-sterling', 'indian-rupee', 'japanese-yen', 'bitcoin', 'percent', 'circle-dollar-sign', 'circle-percent', 'receipt', 'calculator', 'scale', 'gem', 'gift', 'ticket', 'ticket-percent', 'tickets',
    'tag', 'tags', 'truck', 'package', 'container', 'warehouse', 'forklift', 'factory', 'handshake', 'badge-percent', 'badge-dollar-sign', 'chart-candlestick', 'scan-barcode', 'baggage-claim',
  ] },
  { id: 'data', label: 'Charts and data', icons: [
    'bar-chart', 'bar-chart-2', 'bar-chart-3', 'bar-chart-4', 'bar-chart-horizontal', 'bar-chart-big', 'line-chart', 'area-chart', 'pie-chart', 'chart-pie', 'chart-scatter', 'chart-column-stacked', 'chart-bar-stacked',
    'chart-no-axes-combined', 'chart-no-axes-column', 'chart-no-axes-gantt', 'chart-gantt', 'chart-network', 'chart-spline', 'chart-line', 'chart-area', 'chart-column-increasing', 'chart-column-decreasing', 'chart-bar-increasing', 'chart-bar-decreasing',
    'activity', 'gauge', 'target', 'crosshair', 'funnel', 'sigma', 'table', 'table-2', 'table-properties', 'table-of-contents', 'sheet', 'grid', 'grid-3x3', 'columns', 'columns-3', 'rows-2', 'rows-3',
    'kanban', 'square-kanban', 'list', 'list-ordered', 'list-checks', 'list-todo', 'list-filter', 'list-tree', 'list-collapse', 'list-end', 'list-start', 'list-restart', 'list-video', 'logs',
    'arrow-up-narrow-wide', 'arrow-down-wide-narrow', 'arrow-up-a-z', 'arrow-down-a-z', 'arrow-up-0-1', 'arrow-down-0-1', 'sort-asc=arrow-up-narrow-wide', 'sort-desc=arrow-down-wide-narrow',
    'database', 'database-zap', 'database-backup', 'layers', 'layers-2', 'layers-3', 'blocks', 'component', 'combine', 'diff', 'equal', 'equal-not', 'braces', 'brackets', 'regex', 'variable', 'pi', 'infinity',
  ] },
  { id: 'time', label: 'Time and calendar', icons: [
    'calendar', 'calendar-days', 'calendar-check', 'calendar-plus', 'calendar-minus', 'calendar-x', 'calendar-clock', 'calendar-range', 'calendar-search', 'calendar-heart', 'calendar-off', 'calendar-1', 'calendar-arrow-up', 'calendar-arrow-down', 'calendar-sync', 'calendar-cog', 'calendar-fold',
    'clock', 'clock-1', 'clock-3', 'clock-9', 'clock-alert', 'clock-arrow-up', 'clock-arrow-down', 'clock-fading', 'alarm-clock', 'alarm-clock-check', 'alarm-clock-off', 'alarm-clock-plus', 'watch', 'stopwatch=timer', 'sunrise', 'sunset',
  ] },
  { id: 'media', label: 'Media', icons: [
    'image', 'images', 'image-plus', 'image-off', 'image-up', 'image-down', 'camera', 'camera-off', 'aperture', 'focus', 'film', 'clapperboard', 'tv', 'tv-minimal', 'monitor-play', 'projector', 'gallery-horizontal', 'gallery-vertical', 'gallery-thumbnails',
    'play', 'pause', 'square-play', 'circle-play', 'circle-pause', 'circle-stop', 'skip-back', 'skip-forward', 'rewind', 'fast-forward', 'step-back', 'step-forward', 'repeat-1', 'volume', 'volume-1', 'volume-2', 'volume-x', 'volume-off',
    'music', 'music-2', 'music-4', 'disc', 'disc-3', 'audio-lines', 'audio-waveform', 'mic-vocal', 'guitar', 'piano', 'drum', 'speaker', 'cast', 'airplay', 'picture-in-picture', 'picture-in-picture-2', 'captions',
  ] },
  { id: 'devices', label: 'Devices and hardware', icons: [
    'monitor', 'monitor-smartphone', 'monitor-check', 'monitor-off', 'monitor-up', 'monitor-down', 'laptop', 'laptop-minimal', 'smartphone', 'tablet', 'tablet-smartphone', 'smartphone-charging', 'smartphone-nfc', 'watch', 'keyboard', 'mouse', 'gamepad', 'gamepad-2', 'joystick',
    'cpu', 'memory-stick', 'microchip', 'circuit-board', 'hard-drive', 'usb', 'cable', 'bluetooth', 'bluetooth-off', 'bluetooth-connected', 'wifi', 'wifi-off', 'wifi-high', 'wifi-low', 'wifi-zero', 'signal', 'signal-high', 'signal-medium', 'signal-low', 'signal-zero',
    'battery', 'battery-full', 'battery-medium', 'battery-low', 'battery-charging', 'battery-warning', 'plug-zap', 'nfc', 'router', 'satellite', 'satellite-dish', 'radio-tower', 'printer', 'scan-text', 'server', 'server-cog', 'server-crash', 'server-off', 'hard-drive-download',
  ] },
  { id: 'development', label: 'Development', icons: [
    'code', 'code-xml', 'terminal', 'square-terminal', 'braces', 'file-code-2', 'git-branch', 'git-commit-horizontal', 'git-merge', 'git-pull-request', 'git-pull-request-arrow', 'git-pull-request-closed', 'git-pull-request-draft', 'git-fork', 'git-graph', 'git-compare',
    'bug', 'bug-play', 'test-tube', 'test-tubes', 'flask-conical', 'beaker', 'rocket', 'webhook', 'cloud', 'cloud-off', 'cloud-cog', 'cloud-alert', 'cloud-check', 'server', 'container', 'box', 'boxes', 'package',
    'bot', 'bot-message-square', 'brain', 'brain-circuit', 'cpu', 'binary', 'square-code', 'square-function', 'square-dashed-bottom-code', 'puzzle', 'toy-brick', 'plug-2', 'key-round', 'scan-search', 'monitor-cog', 'app-window-mac', 'panels-top-left', 'square-stack', 'copy-plus', 'copy-minus', 'copy-x',
  ] },
  { id: 'text', label: 'Text editing', icons: [
    'bold', 'italic', 'underline', 'strikethrough', 'align-left', 'align-center', 'align-right', 'align-justify', 'heading', 'heading-1', 'heading-2', 'heading-3', 'heading-4', 'heading-5', 'heading-6', 'pilcrow', 'type', 'text', 'text-cursor', 'text-cursor-input', 'text-select', 'text-quote', 'text-search',
    'case-sensitive', 'case-upper', 'case-lower', 'a-large-small', 'baseline', 'highlighter', 'subscript', 'superscript', 'indent', 'outdent', 'list-indent-increase=indent-increase', 'list-indent-decrease=indent-decrease', 'wrap-text', 'remove-formatting', 'spell-check', 'whole-word', 'replace', 'replace-all',
    'link-2-off', 'quote', 'separator-horizontal', 'separator-vertical', 'table-cells-merge', 'table-cells-split', 'table-columns-split', 'table-rows-split', 'between-horizontal-start', 'between-vertical-start', 'letter-text', 'signature', 'languages', 'sigma', 'square-pen', 'pen', 'pen-line', 'pen-tool', 'feather',
  ] },
  { id: 'layout', label: 'Layout and design', icons: [
    'layout', 'columns-2', 'columns-4', 'rows-4', 'grid-2x2', 'grid-2x2-plus', 'layout-panel-left', 'layout-panel-top', 'square-split-horizontal', 'square-split-vertical', 'panels-left-bottom', 'panels-right-bottom', 'dock', 'proportions', 'ratio', 'ruler', 'ruler-dimension-line', 'frame', 'crop',
    'align-start-horizontal', 'align-center-horizontal', 'align-end-horizontal', 'align-start-vertical', 'align-center-vertical', 'align-end-vertical', 'align-horizontal-justify-center', 'align-vertical-justify-center', 'align-horizontal-space-between', 'align-vertical-space-between', 'align-horizontal-distribute-center', 'align-vertical-distribute-center',
    'stretch-horizontal', 'stretch-vertical', 'square-dashed-mouse-pointer', 'lasso', 'lasso-select', 'shapes', 'circle-plus', 'spline', 'vector-square', 'bring-to-front', 'send-to-back', 'layers-plus', 'blend', 'contrast', 'droplet', 'droplets', 'swatch-book', 'paint-roller', 'eclipse', 'sun-moon', 'sun', 'moon', 'moon-star', 'sun-dim', 'sun-medium', 'scaling', 'image-upscale', 'square-round-corner', 'spotlight',
  ] },
  { id: 'maps', label: 'Travel and maps', icons: [
    'map', 'map-pin', 'map-pinned', 'map-pin-plus', 'map-pin-check', 'map-pin-off', 'map-pin-house', 'map-plus', 'locate', 'locate-fixed', 'locate-off', 'navigation-2', 'navigation-off', 'globe', 'globe-lock', 'earth', 'milestone', 'land-plot', 'mountain', 'mountain-snow', 'trees', 'tree-pine', 'tree-palm', 'tent', 'tent-tree', 'flag-triangle-left',
    'plane', 'plane-takeoff', 'plane-landing', 'car', 'car-front', 'car-taxi-front', 'bus', 'bus-front', 'train-front', 'tram-front', 'bike', 'ship', 'sailboat', 'truck', 'fuel', 'ev-charger', 'parking-meter', 'square-parking', 'traffic-cone', 'luggage', 'backpack', 'hotel', 'bed', 'bed-double', 'bed-single', 'key-square', 'ticket-check', 'ticket-plus', 'binoculars', 'telescope', 'anchor', 'rocket', 'footprints', 'waypoints',
  ] },
  { id: 'home', label: 'Home and places', icons: [
    'house', 'house-plus', 'house-plug', 'house-wifi', 'building', 'school', 'university', 'hospital', 'church', 'castle', 'store', 'warehouse', 'factory', 'landmark', 'fence', 'door-open', 'door-closed', 'sofa', 'armchair', 'lamp', 'lamp-desk', 'lamp-floor', 'lamp-ceiling', 'bath', 'shower-head', 'toilet', 'washing-machine', 'refrigerator', 'microwave', 'cooking-pot', 'heater', 'air-vent', 'fan', 'thermometer', 'blinds', 'bed', 'tv', 'trash', 'key', 'bell', 'mailbox', 'plug', 'paint-roller', 'drill', 'shovel', 'axe',
  ] },
  { id: 'health', label: 'Health and fitness', icons: [
    'heart-pulse', 'heart-handshake', 'heart-plus', 'heart-crack', 'activity', 'stethoscope', 'pill', 'pill-bottle', 'tablets', 'syringe', 'bandage', 'thermometer', 'microscope', 'dna', 'brain', 'bone', 'ear', 'eye', 'hospital', 'ambulance', 'cross', 'briefcase-medical', 'clipboard-plus', 'file-heart', 'hand-heart', 'accessibility', 'dumbbell', 'bike', 'footprints', 'weight', 'scale', 'salad', 'apple', 'droplet', 'bed', 'moon', 'cigarette-off', 'baby', 'test-tube', 'scan-heart', 'shield-plus', 'square-activity', 'circle-plus',
  ] },
  { id: 'education', label: 'Education and science', icons: [
    'graduation-cap', 'school', 'university', 'book', 'book-open', 'book-open-check', 'book-open-text', 'book-a', 'book-text', 'book-check', 'book-plus', 'library', 'library-big', 'notebook', 'notebook-text', 'pencil', 'pen', 'highlighter', 'eraser', 'ruler', 'pencil-ruler', 'calculator', 'backpack', 'presentation', 'projector', 'languages', 'atom', 'flask-conical', 'flask-round', 'microscope', 'telescope', 'orbit', 'magnet', 'dna', 'brain', 'lightbulb', 'puzzle', 'shapes', 'award', 'trophy', 'medal', 'file-question=file-question-mark', 'message-circle-question=message-circle-question-mark', 'square-sigma', 'square-pi', 'sigma', 'pi', 'radical', 'omega', 'globe', 'earth',
  ] },
  { id: 'weather', label: 'Weather and nature', icons: [
    'sun', 'moon', 'cloud', 'cloudy', 'cloud-sun', 'cloud-moon', 'cloud-rain', 'cloud-drizzle', 'cloud-snow', 'cloud-lightning', 'cloud-fog', 'cloud-hail', 'cloud-rain-wind', 'cloud-sun-rain', 'cloud-moon-rain', 'sun-snow', 'snowflake', 'wind', 'tornado', 'rainbow', 'umbrella', 'umbrella-off', 'thermometer', 'thermometer-sun', 'thermometer-snowflake', 'droplet', 'droplets', 'waves', 'sunrise', 'sunset', 'haze', 'zap', 'flame', 'leaf', 'leafy-green', 'sprout', 'flower', 'flower-2', 'clover', 'tree-deciduous', 'tree-pine', 'trees', 'mountain', 'bird', 'fish', 'cat', 'dog', 'rabbit', 'squirrel', 'turtle', 'bug', 'paw-print', 'shell', 'feather', 'recycle', 'earth',
  ] },
  { id: 'food', label: 'Food and drink', icons: [
    'utensils', 'utensils-crossed', 'chef-hat', 'cooking-pot', 'coffee', 'cup-soda', 'beer', 'wine', 'martini', 'glass-water', 'milk', 'pizza', 'sandwich', 'hamburger', 'salad', 'soup', 'cake', 'cake-slice', 'cookie', 'croissant', 'donut', 'ice-cream-cone', 'ice-cream-bowl', 'candy', 'popcorn', 'apple', 'banana', 'cherry', 'citrus', 'grape', 'carrot', 'egg', 'egg-fried', 'fish', 'beef', 'drumstick', 'ham', 'wheat', 'wheat-off', 'vegan', 'nut', 'bean', 'refrigerator', 'microwave', 'shopping-basket', 'store', 'concierge-bell', 'hand-platter', 'bottle-wine', 'dessert', 'lollipop',
  ] },
  { id: 'misc', label: 'Objects and more', icons: [
    'gift', 'crown', 'gem', 'key', 'umbrella', 'glasses', 'shirt', 'watch', 'scissors', 'brush', 'pocket-knife', 'flashlight', 'battery', 'magnet', 'anchor', 'bomb', 'swords', 'sword', 'shield', 'wand', 'dice-1', 'dice-2', 'dice-3', 'dice-4', 'dice-5', 'dice-6', 'dices', 'puzzle', 'gamepad-2', 'club', 'spade', 'heart', 'diamond', 'ticket', 'drama', 'theater', 'ferris-wheel', 'roller-coaster', 'tent', 'volleyball', 'trophy', 'medal', 'target', 'goal', 'flag', 'sticker', 'stamp', 'origami', 'paperclip', 'pin', 'tag', 'box', 'package', 'briefcase', 'luggage', 'wallet', 'coins', 'hourglass', 'infinity', 'hash', 'at-sign', 'asterisk', 'percent', 'equal', 'divide', 'x', 'plus', 'minus', 'dot', 'circle-small', 'slash', 'grip', 'ellipsis', 'ellipsis-vertical',
  ] },
];

/**
 * Brand marks for `@prismora/icons/brands`, from Simple Icons (CC0): `name` or `name=simple-icons-slug`.
 * Simple Icons removes a mark when its owner asks (Microsoft, LinkedIn, Slack, Amazon and OpenAI are not available).
 * A brand name must not repeat a stroke icon's name.
 */
export const BRANDS: string[] = [
  // Code hosting, languages and tools
  'github', 'gitlab', 'bitbucket', 'git', 'github-actions=githubactions', 'npm', 'pnpm', 'yarn', 'bun', 'deno', 'nodejs=nodedotjs',
  'typescript', 'javascript', 'python', 'rust', 'go', 'html5', 'css', 'markdown', 'graphql', 'docker', 'kubernetes',
  'react', 'vue=vuedotjs', 'svelte', 'angular', 'solid', 'astro', 'nextjs=nextdotjs', 'nuxt', 'qwik', 'lit', 'preact',
  'tailwindcss', 'vite', 'storybook', 'vitest', 'eslint', 'biome',
  // Hosting and data
  'vercel', 'netlify', 'cloudflare', 'google-cloud=googlecloud', 'digitalocean', 'supabase', 'firebase', 'postgresql', 'mysql', 'mongodb', 'redis', 'sentry',
  // Work tools
  'figma', 'framer', 'sketch', 'webflow', 'wordpress', 'notion', 'linear', 'trello', 'jira', 'asana', 'airtable', 'zapier', 'hubspot',
  'mailchimp', 'intercom', 'zoom', 'dropbox', 'google-drive=googledrive', 'gmail', 'anthropic', 'claude',
  // Platforms and browsers
  'google', 'apple-logo=apple', 'android', 'ios', 'linux', 'ubuntu', 'chrome=googlechrome', 'firefox', 'safari', 'brave',
  // Social and media
  'twitter-x=x', 'discord', 'facebook', 'instagram', 'whatsapp', 'telegram', 'messenger', 'signal-app=signal', 'wechat', 'tiktok', 'reddit', 'twitch',
  'youtube', 'spotify', 'pinterest', 'snapchat', 'threads', 'bluesky', 'mastodon', 'medium', 'substack', 'product-hunt=producthunt',
  'y-combinator=ycombinator', 'stack-overflow=stackoverflow', 'wikipedia',
  // Payments and commerce
  'stripe', 'paypal', 'visa', 'mastercard', 'american-express=americanexpress', 'apple-pay=applepay', 'google-pay=googlepay', 'shopify', 'klarna',
  'wise', 'revolut', 'razorpay', 'square-payments=square', 'ethereum', 'solana', 'binance', 'coinbase',
  // Travel, health and learning
  'uber', 'airbnb', 'tripadvisor', 'yelp', 'google-maps=googlemaps', 'openstreetmap', 'strava', 'fitbit', 'duolingo', 'udemy', 'coursera', 'khan-academy=khanacademy',
];
