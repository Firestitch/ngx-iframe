import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { FsIFrameComponent } from '../../../../src/app/components/iframe/iframe.component';
import { passiveContent } from '../../content/demo-content';


/**
 * Untrusted markup rendered for reading — scripting off, host measuring.
 *
 * `allow-same-origin` without `allow-scripts`. The guest cannot run anything,
 * so no guest script could ever be installed in it; a host that relied on
 * cooperation from the frame would have nothing to work with. It does not need
 * any: same-origin means the observers can be built from out here, against the
 * guest's own document.
 */
@Component({
  selector: 'passive-example',
  templateUrl: './passive-example.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FsIFrameComponent],
})
export class PassiveExampleComponent {

  public html = passiveContent();
  public height = signal<number>(0);

  public heightChanged(height: number): void {
    this.height.set(height);
  }

}
