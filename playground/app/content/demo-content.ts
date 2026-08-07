/**
 * Content for the examples.
 *
 * Everything here changes its own height AFTER the load event, because that is
 * the only interesting case. Content that is its final size by the time the
 * frame loads is sized correctly by any implementation, including a broken
 * one — it is the accordion opened a minute later, the image that decodes
 * late, and the row appended by script that separate a real height engine from
 * a `load` handler.
 */

const STYLES = `
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; padding: 16px; }
    h3 { margin: 0 0 12px; font-size: 15px; }
    .controls { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    button {
      font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer;
      border: 1px solid #bbb; border-radius: 4px; background: #fff;
    }
    button:hover { background: #f2f2f2; }
    .block {
      padding: 12px; margin-bottom: 8px; border-radius: 4px;
      background: #eef4ff; border: 1px solid #cddcf7;
    }
    .box { height: 0; overflow: hidden; background: #ffe9c7; transition: height .4s ease; }
    .box.open { height: 220px; }
    img { display: block; max-width: 100%; margin-top: 8px; border-radius: 4px; }
    details { border: 1px solid #ddd; border-radius: 4px; padding: 8px 12px; margin-top: 8px; }
    summary { cursor: pointer; font-size: 14px; }
    p { line-height: 1.5; font-size: 14px; }
  </style>
`;

/**
 * Drives itself with script: adds and removes nodes, loads an image on demand,
 * and animates a box open.
 *
 * The remove button is the one that matters most. Every scroll- and
 * offset-based measurement is floored at the frame's own viewport, so a frame
 * sized by one of them grows on "Add" and then simply stays there on
 * "Remove" — visibly, as a growing band of blank space under the content.
 */
export function interactiveContent(): string {
  return `
    ${STYLES}
    <div>
      <h3>This content mutates itself — nothing outside the frame touches it</h3>

      <div class="controls">
        <button onclick="addBlock()">Add block</button>
        <button onclick="removeBlock()">Remove block</button>
        <button onclick="loadImage()">Load image</button>
        <button onclick="toggleBox()">Toggle animated box</button>
        <button onclick="addLate()">Append in 2s</button>
      </div>

      <div id="blocks"></div>
      <div id="box" class="box"></div>
      <div id="media"></div>
    </div>

    <script>
      var count = 0;

      function addBlock() {
        count++;
        var el = document.createElement('div');
        el.className = 'block';
        el.textContent = 'Block ' + count + ' — appended by script after load.';
        document.getElementById('blocks').appendChild(el);
      }

      function removeBlock() {
        var blocks = document.getElementById('blocks');
        if (blocks.lastElementChild) {
          blocks.removeChild(blocks.lastElementChild);
        }
      }

      function loadImage() {
        var img = document.createElement('img');
        // Cache-busted so it is a real asynchronous decode every time, which
        // is the case a load-time measurement gets wrong.
        img.src = 'https://picsum.photos/700/260?random=' + Date.now();
        document.getElementById('media').appendChild(img);
      }

      function toggleBox() {
        document.getElementById('box').classList.toggle('open');
      }

      function addLate() {
        setTimeout(addBlock, 2000);
      }

      // Two blocks to start, so there is something to remove immediately.
      addBlock();
      addBlock();
    </script>
  `;
}

/**
 * Changes height without any script at all.
 *
 * `<details>` is native interactivity and a late-decoding image is native
 * loading, so this document is a moving target even with scripting fully
 * disabled — which is exactly the shape of untrusted markup rendered for
 * reading. The script below is inert on purpose: if it ever runs, the banner
 * turns red and the example has failed.
 */
export function passiveContent(): string {
  return `
    ${STYLES}
    <div>
      <h3 id="banner">Scripting is disabled here — this heading should stay black</h3>

      <p>
        No script runs in this frame, yet its height still changes: open the
        disclosure below, or wait for the image to decode.
      </p>

      <details>
        <summary>Open me — native, no script involved</summary>
        <p>
          Toggling this changes the document height with no JavaScript
          anywhere. A host that only measures on load never sees it.
        </p>
        <div class="block">More content, revealed on demand.</div>
        <div class="block">And more again.</div>
      </details>

      <img src="https://picsum.photos/700/300?random=passive" alt="Late-decoding image">

      <script>
        document.getElementById('banner').style.color = 'red';
        document.getElementById('banner').textContent =
          'FAILED — script executed in a frame that forbids scripting';
      </script>
    </div>
  `;
}

/**
 * A complete document, the way content assembled somewhere else arrives:
 * its own doctype, head, styles and typography, with no wrapping wanted.
 */
export function fullDocument(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Assembled elsewhere</title>
  <style>
    :root { --accent: #7b4fd6; }
    body {
      margin: 0; padding: 24px;
      font-family: Georgia, serif; color: #222;
    }
    h1 { color: var(--accent); font-size: 22px; margin: 0 0 4px; }
    .meta { color: #888; font-size: 13px; margin-bottom: 16px; }
    .card {
      border-left: 3px solid var(--accent); padding: 8px 16px; margin: 12px 0;
      background: #faf8ff;
    }
    button {
      font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer;
      border: 1px solid #bbb; border-radius: 4px; background: #fff;
    }
  </style>
</head>
<body>
  <h1>A document that states its own typography</h1>
  <div class="meta">Passed through srcdoc untouched — no default styles applied</div>

  <div class="card">Serif, its own accent colour, its own spacing.</div>
  <div class="card">A host stylesheet would have overwritten all of it.</div>

  <button onclick="grow()">Append a card</button>
  <div id="more"></div>

  <script>
    function grow() {
      var el = document.createElement('div');
      el.className = 'card';
      el.textContent = 'Appended at ' + new Date().toLocaleTimeString();
      document.getElementById('more').appendChild(el);
    }
  </script>
</body>
</html>`;
}

/** Short, fixed content — for the frames that only need to prove isolation. */
export function shortContent(label: string, color: string): string {
  return `
    ${STYLES}
    <div>
      <h3 style="color:${color}">${label}</h3>
      <div class="block" style="background:${color}22;border-color:${color}55">
        This frame grows on its own and must not be resized by its neighbour.
      </div>
      <div class="controls">
        <button onclick="addBlock()">Add block to ${label}</button>
        <button onclick="removeBlock()">Remove</button>
      </div>
      <div id="blocks"></div>
      <script>
        var count = 0;
        function addBlock() {
          count++;
          var el = document.createElement('div');
          el.className = 'block';
          el.style.background = '${color}22';
          el.style.borderColor = '${color}55';
          el.textContent = '${label} block ' + count;
          document.getElementById('blocks').appendChild(el);
        }
        function removeBlock() {
          var b = document.getElementById('blocks');
          if (b.lastElementChild) { b.removeChild(b.lastElementChild); }
        }
      </script>
    </div>
  `;
}
