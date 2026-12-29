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
 * Eval bundle source in a fresh JSDOM that already has a <script> and on* attrs.
 * @param {string} code - Bundle JavaScript.
 * @returns {Promise<{document: Document, window: Window}>}
 */
const loadBundleInFreshDom = async(code) => {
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
  const loader = document.createElement('script');
  loader.textContent = code;
  document.body.appendChild(loader);

  // xss-prevention.js also sanitizes on 100ms/500ms timers if it is present.
  await new Promise((resolve) => setTimeout(resolve, 150));

  return { document, window };
};

describe('dry2-dropdown subset bundle', () => {
  const spec = SUBSET_BUNDLES.dropdown;
  let source;

  before(() => {
    const builder = new Builder();
    source = builder.composeSubsetBundle('dropdown');
  });

  it('lists only BaseElement and dropdown sources', () => {
    expect(spec.files).to.deep.equal(['base.js', 'dropdown.js']);
    spec.files.forEach((file) => {
      expect(existsSync(join(dry2Dir, file))).to.equal(true);
    });
  });

  it('does not include xss-prevention or document-wide sanitization', () => {
    expect(source).to.not.match(/xss-prevention|sanitizeExistingComponents|sanitizeElement|dangerousAttrs/);
    expect(source).to.include('class BaseElement');
    expect(source).to.include('class DryDropdown');
    expect(source).to.not.include('console.log');
  });

  it('does not strip existing <script> or on* attributes when loaded', async() => {
    const { document, window } = await loadBundleInFreshDom(source);

    const stripe = document.getElementById('stripe-js');
    expect(stripe, 'Stripe <script> must remain').to.exist;
    expect(stripe.textContent).to.include('Stripe');
    expect(document.getElementById('pay').getAttribute('onclick')).to.equal('Stripe()');
    expect(document.getElementById('htmx-form').getAttribute('onsubmit')).to.equal('return htmxSubmit(event)');
    expect(document.querySelector('input[name="amount"]').getAttribute('onchange')).to.equal('recalc()');
    expect(window.customElements.get('dry-dropdown')).to.exist;
  });

  it('writes dist/dry2-dropdown.min.js without xssPrevention', async() => {
    const builder = new Builder();
    const { minPath, minified } = await builder.writeSubsetBundle('dropdown');
    expect(minPath).to.match(/dry2-dropdown\.min\.js$/);
    expect(existsSync(minPath)).to.equal(true);
    const disk = readFileSync(minPath, 'utf8');
    expect(disk.length).to.be.greaterThan(0);
    expect(disk).to.not.match(/sanitizeExistingComponents|dangerousAttrs/);
    expect(minified).to.not.match(/sanitizeExistingComponents|dangerousAttrs/);

    const { document, window } = await loadBundleInFreshDom(disk);
    expect(document.getElementById('stripe-js')).to.exist;
    expect(document.getElementById('pay').getAttribute('onclick')).to.equal('Stripe()');
    expect(window.customElements.get('dry-dropdown')).to.exist;
  });
});
