import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { FsIFrameComponent } from '../../../../src/app/components/iframe/iframe.component';
import { fullDocument } from '../../content/demo-content';


/**
 * A complete document assembled somewhere else — the shape a server-rendered
 * preview arrives in.
 *
 * `[srcdoc]` passes it through untouched: no default stylesheet is wrapped
 * around a document that already declares its own typography. Sandboxed, so
 * the guest script path is the one in use.
 */
@Component({
  selector: 'srcdoc-example',
  templateUrl: './srcdoc-example.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FsIFrameComponent],
})
export class SrcdocExampleComponent {

  public document = fullDocument();
  public height = signal<number>(0);

  public heightChanged(height: number): void {
    this.height.set(height);
  }

}
