import { Component } from '@angular/core';

import { FsExampleModule } from '@firestitch/example';

import { environment } from '../../../environments/environment';
import { AutoHeightExampleComponent } from '../auto-height-example/auto-height-example.component';
import { FirstExampleComponent } from '../first-example/first-example.component';
import { HeightMethodExampleComponent } from '../height-method-example/height-method-example.component';
import { MultiFrameExampleComponent } from '../multi-frame-example/multi-frame-example.component';
import { PassiveExampleComponent } from '../passive-example/passive-example.component';
import { SandboxExampleComponent } from '../sandbox-example/sandbox-example.component';
import { SrcdocExampleComponent } from '../srcdoc-example/srcdoc-example.component';


@Component({
  templateUrl: './examples.component.html',
  standalone: true,
  imports: [
    FsExampleModule,
    AutoHeightExampleComponent,
    SandboxExampleComponent,
    PassiveExampleComponent,
    SrcdocExampleComponent,
    HeightMethodExampleComponent,
    MultiFrameExampleComponent,
    FirstExampleComponent,
  ],
})
export class ExamplesComponent {
  public config = environment;
}
