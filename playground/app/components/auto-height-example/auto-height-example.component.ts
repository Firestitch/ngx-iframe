import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { FsIFrameComponent } from '../../../../src/app/components/iframe/iframe.component';
import { interactiveContent } from '../../content/demo-content';


/**
 * The default case: same-origin, scripts allowed, nothing configured.
 *
 * The host passes content and never touches it again. Everything that happens
 * after that happens inside the frame — and the frame keeps fitting it.
 */
@Component({
  selector: 'auto-height-example',
  templateUrl: './auto-height-example.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FsIFrameComponent],
})
export class AutoHeightExampleComponent {

  public html = interactiveContent();
  public height = signal<number>(0);
  public hideScrollbar = signal<boolean>(true);

  public heightChanged(height: number): void {
    this.height.set(height);
  }

  public scrollbarToggled(event: Event): void {
    this.hideScrollbar.set((event.target as HTMLInputElement).checked);
  }

}
