import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { FsIFrameComponent } from '../../../../src/app/components/iframe/iframe.component';
import { FS_IFRAME_HEIGHT_METHODS } from '../../../../src/app/consts/height-methods.const';
import { FsIFrameHeightMethod } from '../../../../src/app/enums/height-method.enum';
import { interactiveContent } from '../../content/demo-content';


/**
 * The measurement strategies, side by side against the same content.
 *
 * The point of this example is the shrink. Add several blocks, then remove
 * them: `lowestElement` follows the content back down, and every scroll- or
 * offset-based method leaves the frame stranded at its high-water mark,
 * because none of them can report a height below the frame's own viewport —
 * which by then is the height they last caused it to be.
 */
@Component({
  selector: 'height-method-example',
  templateUrl: './height-method-example.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FsIFrameComponent],
})
export class HeightMethodExampleComponent {

  public methods = FS_IFRAME_HEIGHT_METHODS;
  public html = interactiveContent();

  public method = signal<FsIFrameHeightMethod>(FsIFrameHeightMethod.LowestElement);
  public height = signal<number>(0);
  public floor = signal<number>(0);
  public ceiling = signal<number>(0);

  public get description(): string {
    return this.methods.find((method) => method.value === this.method())?.description;
  }

  public methodChanged(event: Event): void {
    this.method.set((event.target as HTMLSelectElement).value as FsIFrameHeightMethod);
  }

  public floorChanged(event: Event): void {
    this.floor.set(Number((event.target as HTMLInputElement).value) || 0);
  }

  public ceilingChanged(event: Event): void {
    this.ceiling.set(Number((event.target as HTMLInputElement).value) || 0);
  }

}
