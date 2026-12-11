import { CUSTOM_ELEMENTS_SCHEMA, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
// 3. CUSTOM_ELEMENTS_SCHEMA allows <pm-*> tags; PRISMORA_FORMS adds ngModel / formControl support to the form elements.
import { PRISMORA_FORMS, toast } from '@prismora/elements/angular';
import { ThemeController } from '@prismora/elements/theme';

@Component({
  selector: 'app-root',
  imports: [FormsModule, ...PRISMORA_FORMS],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <div class="pm-stack" style="min-block-size: 100dvh">
      <header class="pm-cluster app-bar">
        <strong>Prismora × Angular</strong>
        <span class="pm-spacer"></span>
        <pm-button id="mode" variant="ghost" [attr.icon-start]="dark() ? 'sun' : 'moon'" (click)="theme.set({ mode: dark() ? 'light' : 'dark' })">{{ dark() ? 'Light' : 'Dark' }} mode</pm-button>
      </header>
      <main class="pm-container pm-stack" style="max-inline-size: 32rem; padding-block: var(--pm-space-8)">
        <h1 class="pm-text-2xl">Profile</h1>
        <pm-card heading="Your details" description="ngModel on the elements through PRISMORA_FORMS.">
          <div class="pm-stack">
            <pm-input label="Name" name="name" [(ngModel)]="name"></pm-input>
            <pm-switch name="notify" [(ngModel)]="on">Email notifications</pm-switch>
            <p id="state" class="pm-muted">Hello {{ name }} · notifications {{ on ? 'on' : 'off' }} · clicks {{ clicks() }}</p>
          </div>
          <div slot="footer" class="pm-cluster">
            <pm-badge tone="danger">Angular</pm-badge>
            <span class="pm-spacer"></span>
            <pm-button id="btn" (click)="save()">Save</pm-button>
          </div>
        </pm-card>
      </main>
    </div>
  `,
})
export class App {
  name = 'Katherine';
  on = false;
  readonly clicks = signal(0);
  // 4. Light/dark: the controller saves the choice; the inline script in index.html applies it before first paint.
  readonly theme = new ThemeController();
  readonly dark = signal(this.theme.resolvedMode === 'dark');

  constructor() {
    const stop = this.theme.subscribe(() => this.dark.set(this.theme.resolvedMode === 'dark'));
    inject(DestroyRef).onDestroy(stop);
  }

  save() {
    this.clicks.update((c) => c + 1);
    toast({ title: 'Saved', tone: 'success' });
  }
}
