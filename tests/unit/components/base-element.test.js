import { expect } from 'chai';
import '../setup.js';

describe('BaseElement render boot', () => {
  let tagSeq = 0;

  function defineHarness() {
    tagSeq += 1;
    const tag = `test-base-boot-${tagSeq}`;
    class Harness extends BaseElement {
      render() {
        if (!this.querySelector('[data-boot]')) {
          const inner = document.createElement('div');
          inner.setAttribute('data-boot', '1');
          inner.id = this.getAttribute('inner-id') || `boot-inner-${tagSeq}`;
          this.appendChild(inner);
        }
      }
    }
    customElements.define(tag, Harness);
    return { tag, Harness };
  }

  afterEach(() => {
    cleanupDOM();
    Object.defineProperty(document, 'readyState', {
      configurable: true,
      get: () => 'complete'
    });
  });

  it('renders synchronously when children already exist', () => {
    const { tag } = defineHarness();
    const host = document.createElement('div');
    host.innerHTML = `<${tag} inner-id="sync-child-inner"><span>kid</span></${tag}>`;
    document.body.appendChild(host);
    const el = host.querySelector(tag);
    expect(el.hasAttribute('data-rendered')).to.equal(true);
    expect(document.getElementById('sync-child-inner')).to.exist;
  });

  it('renders synchronously for JS-created elements after parse', () => {
    const { tag } = defineHarness();
    const el = document.createElement(tag);
    el.setAttribute('inner-id', 'sync-js-inner');
    document.body.appendChild(el);
    expect(el.hasAttribute('data-rendered')).to.equal(true);
    expect(document.getElementById('sync-js-inner')).to.exist;
  });

  it('defers one macrotask during HTML parse when there are no children yet', async() => {
    Object.defineProperty(document, 'readyState', {
      configurable: true,
      get: () => 'loading'
    });
    const { tag } = defineHarness();
    const el = document.createElement(tag);
    el.setAttribute('inner-id', 'deferred-inner');
    document.body.appendChild(el);
    expect(el.hasAttribute('data-rendered')).to.equal(false);
    expect(document.getElementById('deferred-inner')).to.equal(null);

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(el.hasAttribute('data-rendered')).to.equal(true);
    expect(document.getElementById('deferred-inner')).to.exist;
  });

  it('exposes a rendered promise and dry:rendered event', async() => {
    const { tag } = defineHarness();
    const el = document.createElement(tag);
    const events = [];
    el.addEventListener('dry:rendered', () => events.push('rendered'));
    document.body.appendChild(el);
    const resolved = await el.rendered;
    expect(resolved).to.equal(el);
    expect(events).to.deep.equal(['rendered']);
    expect(el.getAttribute('data-rendered')).to.equal('true');
  });
});
