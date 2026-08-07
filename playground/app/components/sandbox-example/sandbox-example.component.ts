import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { FsIFrameComponent } from '../../../../src/app/components/iframe/iframe.component';
import { interactiveContent } from '../../content/demo-content';


/**
 * The opaque-origin case — untrusted markup that still has to execute.
 *
 * `allow-scripts` WITHOUT `allow-same-origin`. Scripts run, custom elements
 * register, but the document cannot reach the embedding app's DOM, cookies or
 * storage. Which also means the host cannot reach IT: `contentDocument` is
 * null, so the measurement is injected and the answer comes back by message.
 */
@Component({
  selector: 'sandbox-example',
  templateUrl: './sandbox-example.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FsIFrameComponent],
})
export class SandboxExampleComponent {

  public html = interactiveContent();
  public height = signal<number>(0);
  public messages = signal<number>(0);

  public heightChanged(height: number): void {
    this.height.set(height);
    this.messages.update((count) => count + 1);
  }

}
