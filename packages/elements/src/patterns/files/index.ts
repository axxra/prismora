import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <pm-breadcrumb label="Folder" data-ref="crumbs" hidden>
        <pm-breadcrumb-item current>All files</pm-breadcrumb-item>
      </pm-breadcrumb>
      <h1 class="pm-page-title" data-ref="title">All files</h1>
    </div>
    <div class="pm-page-actions">
      <pm-button variant="outline" tone="neutral" icon-start="folder-plus" data-action="new-folder">New folder</pm-button>
      <pm-button icon-start="upload" data-action="upload">Upload</pm-button>
    </div>
  </header>
  <div class="pm-split" data-side="end" style="--pm-side: 15rem">
    <section class="pm-stack" aria-label="Files">
      <pm-filter-bar label="Search this folder" placeholder="Search this folder" data-ref="filters">
        <pm-select label="Kind" hide-label value="all" options="{{kinds}}" data-ref="kind"></pm-select>
        <pm-segmented slot="end" label="View" value="grid" data-ref="view">
          <pm-segment value="grid">Grid</pm-segment>
          <pm-segment value="list">List</pm-segment>
        </pm-segmented>
      </pm-filter-bar>
      <pm-bulk-bar sticky count="0" data-ref="bulk">
        <pm-button size="sm" variant="soft" tone="neutral" icon-start="download" data-action="download">Download</pm-button>
        <pm-button size="sm" variant="soft" tone="neutral" icon-start="folder-input" data-action="move">Move</pm-button>
        <pm-button size="sm" variant="soft" tone="neutral" icon-start="pencil" data-action="rename" data-ref="rename-button">Rename</pm-button>
        <pm-button size="sm" variant="soft" tone="danger" icon-start="trash" data-action="delete">Delete</pm-button>
      </pm-bulk-bar>
      <div class="pm-stack">
        <div class="pm-grid" data-min="sm" data-show="ready" data-ref="grid">
          <template each="items" as="item">
            <div class="pm-card pm-stack pm-gap-2 pm-items-start" data-size="sm" data-id="{{item.id}}">
              <div class="pm-cluster pm-justify-between pm-full">
                <pm-icon name="{{item.icon}}" class="pm-text-accent pm-text-2xl"></pm-icon>
                <pm-checkbox label="Select {{item.name}}" hide-label data-select="{{item.id}}"></pm-checkbox>
              </div>
              <pm-button variant="link" size="sm" data-action="open" data-id="{{item.id}}">{{item.name}}</pm-button>
              <span class="pm-text-xs pm-muted">{{item.kind}} · {{item.size}}</span>
            </div>
          </template>
        </div>
        <pm-data-table data-show="ready" data-ref="table" label="Files" row-key="id" selectable row-clickable stack="auto" columns="{{columns}}" rows="{{items}}" hidden></pm-data-table>
        <div class="pm-grid" data-min="sm" data-show="loading" role="status" aria-label="Loading files">
          <pm-skeleton height="7rem"></pm-skeleton>
          <pm-skeleton height="7rem"></pm-skeleton>
          <pm-skeleton height="7rem"></pm-skeleton>
          <pm-skeleton height="7rem"></pm-skeleton>
        </div>
        <pm-empty-state data-show="empty" bordered icon="folder-open" heading="This folder is empty" heading-level="2" description="Upload files or make a folder to start." data-ref="empty">
          <pm-button icon-start="upload" data-action="upload" data-ref="empty-upload">Upload files</pm-button>
          <pm-button variant="outline" tone="neutral" data-action="clear" data-ref="empty-clear" hidden>Clear the search</pm-button>
        </pm-empty-state>
        <pm-alert live data-show="error" tone="danger" heading="Files could not be loaded">
          The storage server did not answer. Nothing was changed.
          <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="refresh">Try again</pm-button>
        </pm-alert>
      </div>
    </section>
    <aside class="pm-stack" aria-label="Folders and storage">
      <pm-skeleton data-show="loading" height="14rem"></pm-skeleton>
      <pm-card data-show="ready empty" size="sm">
        <pm-tree label="Folders" value="{{folder}}" data-ref="tree">
          <pm-tree-item label="All files" value="root" expanded>
            <pm-icon slot="icon" name="hard-drive"></pm-icon>
            <template each="tree" as="node">
              <pm-tree-item label="{{node.name}}" value="{{node.id}}">
                <pm-icon slot="icon" name="folder"></pm-icon>
                <template each="node.children" as="child">
                  <pm-tree-item label="{{child.name}}" value="{{child.id}}"><pm-icon slot="icon" name="folder"></pm-icon></pm-tree-item>
                </template>
              </pm-tree-item>
            </template>
          </pm-tree-item>
        </pm-tree>
      </pm-card>
      <pm-card data-show="ready empty" size="sm">
        <pm-meter label="Storage" value="{{storage.used}}" max="{{storage.quota}}" low="{{storage.low}}" high="{{storage.high}}" optimum="0" value-text="{{storage.text}}" data-ref="storage"></pm-meter>
      </pm-card>
    </aside>
  </div>
</div>`;

const after = `<pm-dialog heading="Upload files" description="Files are added to the folder that is open." data-ref="upload-dialog">
  <pm-file-upload label="Files" multiple max-size="500000000" hint="You can also paste a screenshot." data-ref="upload"></pm-file-upload>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-upload">Cancel</pm-button>
  <pm-button slot="footer" icon-start="upload" data-action="save-upload">Add files</pm-button>
</pm-dialog>
<pm-dialog heading="New folder" data-ref="folder-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="folder-form">
    <pm-input name="folder" label="Folder name" required data-ref="folder-name"></pm-input>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-folder">Cancel</pm-button>
  <pm-button slot="footer" data-action="save-folder">Create folder</pm-button>
</pm-dialog>
<pm-dialog heading="Rename" data-ref="rename-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="rename-form">
    <pm-input name="file" label="New name" required data-ref="rename-name"></pm-input>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-rename">Cancel</pm-button>
  <pm-button slot="footer" data-action="save-rename">Rename</pm-button>
</pm-dialog>
<pm-dialog heading="Move to" data-ref="move-dialog">
  <pm-select label="Folder" data-ref="move-to"></pm-select>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-move">Cancel</pm-button>
  <pm-button slot="footer" icon-start="folder-input" data-action="save-move">Move</pm-button>
</pm-dialog>`;

export const files = definePattern({
  id: 'files',
  title: 'Files',
  category: 'Application',
  app: true,
  tags: ['file manager', 'upload', 'tree', 'bulk actions', 'states'],
  description: 'A file manager: folders in a tree and a breadcrumb, grid and list views, search, upload, new folder, rename, move, delete and storage used.',
  states: ['loading', 'empty', 'error'],
  source: shell('files', page, { after }),
  data,
  behavior: setup,
});
