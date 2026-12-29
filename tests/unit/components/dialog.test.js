import { expect } from 'chai';
import '../setup.js';

describe('DryDialog trigger', () => {
  before(async() => {
    await import('../../../src/dry2/dialog.js');
  });

  afterEach(() => {
    cleanupDOM();
  });

  it('creates a button type=button trigger, not an anchor', () => {
    const el = document.createElement('dry-dialog');
    el.setAttribute('dialog-inner-id', 'sign-drawer-inner');
    el.setAttribute('trigger-id', 'sign-dialog-trigger');
    el.textContent = 'Adopt Signature';
    document.body.appendChild(el);

    const trigger = document.getElementById('sign-dialog-trigger');
    expect(trigger).to.exist;
    expect(trigger.tagName).to.equal('BUTTON');
    expect(trigger.getAttribute('type')).to.equal('button');
    expect(trigger.hasAttribute('href')).to.equal(false);
    expect(el.querySelector('a[href="#"]')).to.equal(null);
  });

  it('creates dialog-inner-id content synchronously after upgrade', () => {
    const el = document.createElement('dry-dialog');
    el.setAttribute('dialog-inner-id', 'sign-drawer-inner');
    el.setAttribute('trigger-id', 'sign-dialog-trigger');
    el.textContent = 'Adopt Signature';
    document.body.appendChild(el);

    expect(document.getElementById('sign-drawer-inner')).to.exist;
    expect(el.hasAttribute('data-rendered')).to.equal(true);
  });
});
