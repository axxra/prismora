import { shell } from './shell';
import type { Pattern } from './types';

export const profile: Pattern = {
  id: 'profile',
  title: 'User profile',
  category: 'Application',
  app: true,
  description: 'Profile header with avatar, role and stats, tabs for activity, projects and team, and contact details.',
  html: shell('profile', `<pm-card surface="gradient">
  <div class="pm-cluster" style="--pm-gap: var(--pm-space-5)">
    <pm-avatar name="Ada Lovelace" size="xl" status="online"></pm-avatar>
    <div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
      <h1 class="pm-text-2xl pm-heading">Ada Lovelace</h1>
      <p class="pm-muted">Lead engineer · Analytical Engines · London</p>
      <div class="pm-cluster"><pm-tag size="sm" icon-start="star">Admin</pm-tag><pm-tag size="sm" tone="success">Available</pm-tag></div>
    </div>
    <span class="pm-spacer"></span>
    <pm-button variant="outline" tone="neutral" icon-start="message-circle">Message</pm-button>
    <pm-button icon-start="edit" href="/settings">Edit profile</pm-button>
  </div>
</pm-card>
<div class="pm-grid" style="--pm-grid-min: 10rem">
  <pm-stat label="Projects" value="18" icon="folder"></pm-stat>
  <pm-stat label="Tasks done" value="342" delta="+28" trend="up" icon="check-circle"></pm-stat>
  <pm-stat label="Reviews" value="96" icon="eye"></pm-stat>
  <pm-stat label="Rating" value="4.9" icon="star"></pm-stat>
</div>
<div class="pm-split" data-side="end" style="--pm-side: 17rem">
  <pm-tabs label="Profile sections">
    <pm-tab>Activity</pm-tab>
    <pm-tab count="18">Projects</pm-tab>
    <pm-tab>Team</pm-tab>
    <pm-tab-panel>
      <pm-timeline label="Activity">
        <pm-timeline-item heading="Merged “Server-side search”" time="2 h ago" tone="success" icon="check">Combobox and data table now load from the API.</pm-timeline-item>
        <pm-timeline-item heading="Commented on “Tab bar”" time="Yesterday" icon="message-square">Counts should move onto the icon on phones.</pm-timeline-item>
        <pm-timeline-item heading="Created “Website relaunch”" time="Mon" icon="folder">Sprint 14 started with 8 tasks.</pm-timeline-item>
      </pm-timeline>
    </pm-tab-panel>
    <pm-tab-panel>
      <pm-list divided label="Projects">
        <pm-list-item icon-start="folder" heading="Website relaunch" description="8 tasks · due Friday" href="/projects"><pm-badge slot="end" tone="accent">Active</pm-badge></pm-list-item>
        <pm-list-item icon-start="folder" heading="Mobile app" description="21 tasks · next month" href="/projects"><pm-badge slot="end" tone="neutral">Planned</pm-badge></pm-list-item>
      </pm-list>
    </pm-tab-panel>
    <pm-tab-panel>
      <pm-list divided label="Team">
        <pm-list-item heading="Grace Hopper" description="Design"><pm-avatar slot="start" name="Grace Hopper" size="sm"></pm-avatar></pm-list-item>
        <pm-list-item heading="Alan Turing" description="Frontend"><pm-avatar slot="start" name="Alan Turing" size="sm"></pm-avatar></pm-list-item>
      </pm-list>
    </pm-tab-panel>
  </pm-tabs>
  <pm-card heading="About">
    <p class="pm-text-sm">Writes the first algorithms for new machines. Likes clear notes and long walks.</p>
    <pm-list label="Contact">
      <pm-list-item icon-start="mail" heading="ada@example.com"></pm-list-item>
      <pm-list-item icon-start="map-pin" heading="London, UK"></pm-list-item>
      <pm-list-item icon-start="clock" heading="9:41 local time"></pm-list-item>
    </pm-list>
  </pm-card>
</div>`),
};

