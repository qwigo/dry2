import { expect } from 'chai';
import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';
import { Builder, SUBSET_BUNDLES } from '../../../scripts/build.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..', '..', '..');
const dry2Dir = join(repoRoot, 'src', 'dry2');

/**
 * Eval one or more bundle sources in a fresh JSDOM that already has a
 * <script> tag and on* attributes (the things xssPrevention would strip).
 * @param {string[]} codes - Bundle JavaScript, in load order.
 * @returns {Promise<{document: Document, window: Window}>}
 */
const loadBundlesInFreshDom = async(codes) => {
  const dom = new JSDOM(`<!DOCTYPE html>
<html>
<body>
  <script id="stripe-js">window.Stripe = function Stripe() {};</script>
  <button id="pay" onclick="Stripe()">Pay</button>
  <form id="htmx-form" hx-post="/pay" onsubmit="return htmxSubmit(event)">
    <input name="amount" onchange="recalc()" />
  </form>
</body>
</html>`, {
    url: 'http://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true
  });

  const { document, window } = dom.window;
  window.matchMedia = () => ({
    matches: false,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {}
  });
  codes.forEach((code) => {
    const loader = document.createElement('script');
    loader.textContent = code;
    document.body.appendChild(loader);
  });

  // xss-prevention.js also sanitizes on 100ms/500ms timers if it is present.
  await new Promise((resolve) => setTimeout(resolve, 150));

  return { document, window };
};

const assertScriptsAndHandlersIntact = (document) => {
  const stripe = document.getElementById('stripe-js');
  expect(stripe, 'Stripe <script> must remain').to.exist;
  expect(stripe.textContent).to.include('Stripe');
  expect(document.getElementById('pay').getAttribute('onclick')).to.equal('Stripe()');
  expect(document.getElementById('htmx-form').getAttribute('onsubmit')).to.equal('return htmxSubmit(event)');
  expect(document.querySelector('input[name="amount"]').getAttribute('onchange')).to.equal('recalc()');
};

describe('dry2-dialog subset bundle', () => {
  const spec = SUBSET_BUNDLES.dialog;
  let dialogSource;
  let dropdownSource;

  before(() => {
    const builder = new Builder();
    dialogSource = builder.composeSubsetBundle('dialog');
    dropdownSource = builder.composeSubsetBundle('dropdown');
  });

  it('lists only dialog.js (BaseElement comes from the dropdown subset)', () => {
    expect(spec.files).to.deep.equal(['dialog.js']);
    spec.files.forEach((file) => {
      expect(existsSync(join(dry2Dir, file))).to.equal(true);
    });
  });

  it('does not include xss-prevention, BaseElement, or document-wide sanitization', () => {
    expect(dialogSource).to.not.match(/xss-prevention|sanitizeExistingComponents|sanitizeElement|dangerousAttrs/);
    expect(dialogSource).to.not.include('class BaseElement');
    expect(dialogSource).to.include('class DryDialog');
    expect(dialogSource).to.not.include('console.log');
  });

  it('loading both subsets together registers both elements and leaves <script>/on* intact', async() => {
    const { document, window } = await loadBundlesInFreshDom([dropdownSource, dialogSource]);

    assertScriptsAndHandlersIntact(document);
    expect(window.customElements.get('dry-dropdown')).to.exist;
    expect(window.customElements.get('dry-dialog')).to.exist;

    const menu = document.createElement('dry-dropdown');
    document.body.appendChild(menu);
    expect(menu).to.be.instanceOf(window.HTMLElement);

    const dialog = document.createElement('dry-dialog');
    dialog.textContent = 'Adopt Signature';
    document.body.appendChild(dialog);
    expect(dialog.querySelector('button[type="button"]'), 'dialog trigger after upgrade').to.exist;
  });

  it('writes dist/dry2-dialog.min.js and loads it after the dropdown min bundle', async() => {
    const builder = new Builder();
    const dropdown = await builder.writeSubsetBundle('dropdown');
    const dialog = await builder.writeSubsetBundle('dialog');
    expect(dialog.minPath).to.match(/dry2-dialog\.min\.js$/);
    expect(existsSync(dialog.minPath)).to.equal(true);
    const disk = readFileSync(dialog.minPath, 'utf8');
    expect(disk.length).to.be.greaterThan(0);
    expect(disk).to.not.match(/sanitizeExistingComponents|dangerousAttrs/);
    expect(dialog.minified).to.not.match(/sanitizeExistingComponents|dangerousAttrs/);
    expect(disk).to.not.include('class BaseElement');

    const { document, window } = await loadBundlesInFreshDom([
      readFileSync(dropdown.minPath, 'utf8'),
      disk
    ]);
    assertScriptsAndHandlersIntact(document);
    expect(window.customElements.get('dry-dropdown')).to.exist;
    expect(window.customElements.get('dry-dialog')).to.exist;
  });
});
