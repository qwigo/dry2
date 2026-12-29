import { expect } from 'chai';
import '../setup.js';

describe('DryDropdown Component', () => {
  let DryDropdown;

  const GAP = 4;
  const PAD = 8;

  before(async() => {
    await import('../../../src/dry2/dropdown.js');
    DryDropdown = customElements.get('dry-dropdown');
  });

  beforeEach(() => {
    cleanupDOM();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 800 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 600 });
  });

  afterEach(() => {
    cleanupDOM();
    if (DryDropdown && DryDropdown._openInstance) {
      DryDropdown._openInstance.close({ restoreFocus: false });
    }
    try {
      delete document.body.offsetWidth;
      delete document.body.offsetHeight;
    } catch {
      // Prototype getters cannot always be deleted; ignore.
    }
  });

  function waitRendered(el) {
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const check = () => {
        if (el._rendered || el.hasAttribute('data-rendered')) {
          resolve(el);
        } else if (Date.now() - start > 1000) {
          reject(new Error('dropdown render timeout'));
        } else {
          setTimeout(check, 10);
        }
      };
      check();
    });
  }

  function mockRect(el, rect) {
    const box = {
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      right: rect.right ?? rect.left + rect.width,
      bottom: rect.bottom ?? rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON() {
        return this;
      }
    };
    el.getBoundingClientRect = () => box;
    Object.defineProperty(el, 'offsetWidth', { configurable: true, value: box.width });
    Object.defineProperty(el, 'offsetHeight', { configurable: true, value: box.height });
    return box;
  }

  function mouseClick(el) {
    el.dispatchEvent(new window.MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      view: window,
      detail: 1
    }));
  }

  function keyboardClick(el) {
    el.dispatchEvent(new window.MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      view: window,
      detail: 0
    }));
  }

  function pressKey(target, key, options = {}) {
    const event = new window.KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      shiftKey: !!options.shiftKey
    });
    target.dispatchEvent(event);
    return event;
  }

  function createDropdown(attrs = {}, menuItems) {
    const el = document.createElement('dry-dropdown');
    Object.entries(attrs).forEach(([key, value]) => {
      if (value === true) {
        el.setAttribute(key, '');
      } else if (value !== false && value != null) {
        el.setAttribute(key, String(value));
      }
    });
    el.innerHTML = `
      <button slot="trigger" type="button" aria-label="More actions">⋯</button>
      <div slot="menu" role="menu">
        ${menuItems || `
          <a role="menuitem" href="#view">View</a>
          <button type="button" role="menuitem">Edit</button>
          <form hx-post="/delete"><button type="submit" role="menuitem">Delete</button></form>
        `}
      </div>
    `;
    document.body.appendChild(el);
    return el;
  }

  async function readyDropdown(attrs, menuItems) {
    const el = createDropdown(attrs, menuItems);
    await waitRendered(el);
    mockRect(el._trigger(), { top: 100, left: 368, width: 32, height: 32 });
    mockRect(el._menu(), { top: 0, left: 0, width: 160, height: 120 });
    return el;
  }

  describe('Component Registration', () => {
    it('should register the dry-dropdown custom element', () => {
      expect(customElements.get('dry-dropdown')).to.exist;
    });

    it('should create a dry-dropdown element', () => {
      const el = document.createElement('dry-dropdown');
      expect(el).to.be.instanceOf(HTMLElement);
      expect(el.tagName.toLowerCase()).to.equal('dry-dropdown');
    });
  });

  describe('Progressive light-DOM markup', () => {
    it('keeps slotted trigger and menu nodes (HTMX-safe)', async() => {
      const el = createDropdown();
      const trigger = el.querySelector('[slot="trigger"]');
      const menu = el.querySelector('[slot="menu"]');
      const form = el.querySelector('form');
      await waitRendered(el);

      expect(el.querySelector('[slot="trigger"]')).to.equal(trigger);
      expect(el.querySelector('[slot="menu"]')).to.equal(menu);
      expect(el.querySelector('form')).to.equal(form);
      expect(form.getAttribute('hx-post')).to.equal('/delete');
    });

    it('does not use shadow DOM', async() => {
      const el = await readyDropdown();
      expect(el.shadowRoot).to.equal(null);
    });
  });

  describe('Placement math', () => {
    const viewport = {
      top: 0,
      left: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      windowWidth: 800
    };

    it('opens below the trigger with a 4px gap and align=end', () => {
      const result = DryDropdown.computePosition({
        triggerRect: { top: 100, left: 368, right: 400, bottom: 132, width: 32, height: 32 },
        menuSize: { width: 160, height: 120 },
        viewport,
        align: 'end',
        gap: GAP,
        pad: PAD
      });

      expect(result.placement).to.equal('below');
      expect(result.top).to.equal(132 + GAP);
      expect(result.left).to.equal(400 - 160);
      expect(result.maxHeight).to.equal(null);
    });

    it('align=start left-aligns the menu with the trigger', () => {
      const result = DryDropdown.computePosition({
        triggerRect: { top: 100, left: 368, right: 400, bottom: 132, width: 32, height: 32 },
        menuSize: { width: 160, height: 120 },
        viewport,
        align: 'start',
        gap: GAP,
        pad: PAD
      });

      expect(result.left).to.equal(368);
    });

    it('flips above when there is more room above than below', () => {
      const result = DryDropdown.computePosition({
        triggerRect: { top: 500, left: 368, right: 400, bottom: 532, width: 32, height: 32 },
        menuSize: { width: 160, height: 200 },
        viewport,
        align: 'end',
        gap: GAP,
        pad: PAD
      });

      expect(result.placement).to.equal('above');
      expect(result.top).to.equal(500 - GAP - 200);
      expect(result.maxHeight).to.equal(null);
    });

    it('caps max-height to the chosen side when both sides are short (does not cover trigger)', () => {
      const shortView = { ...viewport, bottom: 200, height: 200 };
      const result = DryDropdown.computePosition({
        triggerRect: { top: 80, left: 200, right: 232, bottom: 112, width: 32, height: 32 },
        menuSize: { width: 160, height: 180 },
        viewport: shortView,
        align: 'end',
        gap: GAP,
        pad: PAD
      });

      expect(result.placement).to.equal('below');
      expect(result.maxHeight).to.equal(200 - PAD - 112 - GAP);
      expect(result.top).to.equal(112 + GAP);
      expect(result.top).to.be.at.least(112);
    });

    it('flips above and caps to above-space when that side has more room', () => {
      const shortView = { ...viewport, bottom: 200, height: 200 };
      const result = DryDropdown.computePosition({
        triggerRect: { top: 140, left: 200, right: 232, bottom: 172, width: 32, height: 32 },
        menuSize: { width: 160, height: 180 },
        viewport: shortView,
        align: 'end',
        gap: GAP,
        pad: PAD
      });

      expect(result.placement).to.equal('above');
      expect(result.maxHeight).to.equal(140 - PAD - GAP);
      expect(result.top + result.maxHeight).to.be.at.most(140);
    });

    it('uses bottom inset as the visible viewport bottom minus 8px pad', () => {
      const insetView = { ...viewport, bottom: 540 };
      const result = DryDropdown.computePosition({
        triggerRect: { top: 368, left: 368, right: 400, bottom: 400, width: 32, height: 32 },
        menuSize: { width: 160, height: 200 },
        viewport: insetView,
        align: 'end',
        gap: GAP,
        pad: PAD
      });

      const spaceBelow = 540 - PAD - 400 - GAP;
      expect(spaceBelow).to.equal(128);
      expect(result.placement).to.equal('above');
      expect(result.top).to.equal(368 - GAP - 200);
    });

    it('clamps horizontally to an 8px margin', () => {
      const result = DryDropdown.computePosition({
        triggerRect: { top: 100, left: 767, right: 799, bottom: 132, width: 32, height: 32 },
        menuSize: { width: 300, height: 80 },
        viewport,
        align: 'end',
        gap: GAP,
        pad: PAD
      });

      expect(result.left).to.equal(Math.max(PAD, 800 - 300 - PAD));
      expect(result.left).to.be.at.least(PAD);
      expect(result.left + 300).to.be.at.most(800 - PAD);
    });

    it('clamps left edge to 8px when align=start would overflow left', () => {
      const result = DryDropdown.computePosition({
        triggerRect: { top: 100, left: 5, right: 37, bottom: 132, width: 32, height: 32 },
        menuSize: { width: 300, height: 80 },
        viewport,
        align: 'start',
        gap: GAP,
        pad: PAD
      });

      expect(result.left).to.equal(PAD);
    });
  });

  describe('Component placement application', () => {
    it('applies fixed positioning below the trigger for align=end', async() => {
      const el = await readyDropdown({ align: 'end' });
      el.open();

      const menu = el._menu();
      expect(menu.style.position).to.equal('fixed');
      expect(menu.style.zIndex).to.equal('200');
      expect(menu.style.top).to.equal(`${132 + GAP}px`);
      expect(menu.style.left).to.equal(`${400 - 160}px`);
    });

    it('applies align=start left edge', async() => {
      const el = await readyDropdown({ align: 'start' });
      el.open();
      expect(el._menu().style.left).to.equal('368px');
    });

    it('subtracts a visible bottom-inset-selector from the viewport bottom', async() => {
      const nav = document.createElement('nav');
      nav.className = 'mobile-bottom-nav';
      document.body.appendChild(nav);
      mockRect(nav, { top: 540, left: 0, width: 800, height: 60 });
      Object.defineProperty(nav, 'offsetWidth', { configurable: true, value: 800 });
      Object.defineProperty(nav, 'offsetHeight', { configurable: true, value: 60 });

      const el = await readyDropdown({ 'bottom-inset-selector': '.mobile-bottom-nav' });
      mockRect(el._trigger(), { top: 368, left: 368, width: 32, height: 32 });
      mockRect(el._menu(), { top: 0, left: 0, width: 160, height: 200 });
      el.open();

      expect(el._menu().style.top).to.equal(`${368 - GAP - 200}px`);
    });

    it('sets overflow and max-height when the menu is taller than the chosen side', async() => {
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 200 });
      const el = await readyDropdown();
      mockRect(el._trigger(), { top: 80, left: 200, width: 32, height: 32 });
      mockRect(el._menu(), { top: 0, left: 0, width: 160, height: 180 });
      el.open();

      const menu = el._menu();
      expect(menu.style.maxHeight).to.equal(`${200 - PAD - 112 - GAP}px`);
      expect(menu.style.overflowY).to.equal('auto');
      expect(menu.style.top).to.equal(`${112 + GAP}px`);
    });
  });

  describe('Toggle and second tap', () => {
    it('opens on trigger click and closes on a second tap', async() => {
      const el = await readyDropdown();
      const trigger = el._trigger();

      mouseClick(trigger);
      expect(el.isOpen).to.equal(true);
      expect(el._menu().hidden).to.equal(false);

      mouseClick(trigger);
      expect(el.isOpen).to.equal(false);
      expect(el._menu().hidden).to.equal(true);
    });

    it('exposes open(), close(), and toggle()', async() => {
      const el = await readyDropdown();
      el.open();
      expect(el.isOpen).to.equal(true);
      el.toggle();
      expect(el.isOpen).to.equal(false);
      el.toggle();
      expect(el.isOpen).to.equal(true);
      el.close();
      expect(el.isOpen).to.equal(false);
    });
  });

  describe('Outside click, Escape, Tab', () => {
    it('closes on outside click', async() => {
      const el = await readyDropdown();
      el.open();
      mouseClick(document.body);
      expect(el.isOpen).to.equal(false);
    });

    it('outside click on a focusable input keeps focus there', async() => {
      const el = await readyDropdown();
      const trigger = el._trigger();
      const input = document.createElement('input');
      input.type = 'search';
      input.setAttribute('aria-label', 'Search');
      document.body.insertBefore(input, el);

      el.open({ keyboard: true });
      expect(el._menu().contains(document.activeElement)).to.equal(true);

      input.focus();
      mouseClick(input);

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(input);
      expect(document.activeElement).to.not.equal(trigger);
    });

    it('outside click on a non-focusable target restores focus to the trigger', async() => {
      const el = await readyDropdown();
      const trigger = el._trigger();
      const decoy = document.createElement('div');
      decoy.textContent = 'not focusable';
      document.body.appendChild(decoy);

      el.open({ keyboard: true });
      expect(el._menu().contains(document.activeElement)).to.equal(true);

      mouseClick(decoy);

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(trigger);
    });

    it('closes on Escape and returns focus to the trigger', async() => {
      const el = await readyDropdown();
      const trigger = el._trigger();
      trigger.focus();
      keyboardClick(trigger);
      expect(el.isOpen).to.equal(true);

      pressKey(document, 'Escape');
      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(trigger);
    });

    it('closes on Tab out of the menu', async() => {
      const before = document.createElement('button');
      before.id = 'before-drop';
      before.textContent = 'before';
      const after = document.createElement('button');
      after.id = 'after-drop';
      after.textContent = 'after';
      const footer = document.createElement('button');
      footer.id = 'footer-drop';
      footer.textContent = 'footer';

      const el = await readyDropdown();
      document.body.insertBefore(before, el);
      document.body.insertBefore(after, el.nextSibling);
      document.body.appendChild(footer);

      el.open({ keyboard: true });
      pressKey(document.activeElement, 'Tab');

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(after);
    });

    it('Tab from an open menu focuses the next tabbable after the trigger, not the footer', async() => {
      const before = document.createElement('button');
      before.textContent = 'before';
      const after = document.createElement('button');
      after.textContent = 'after';
      const footer = document.createElement('button');
      footer.textContent = 'footer';

      const el = await readyDropdown();
      document.body.insertBefore(before, el);
      document.body.insertBefore(after, el.nextSibling);
      document.body.appendChild(footer);

      el.open({ keyboard: true });
      const items = el._items();
      items[items.length - 1].focus();
      pressKey(document.activeElement, 'Tab');

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(after);
      expect(document.activeElement).to.not.equal(footer);
    });

    it('Shift+Tab from an open menu closes it and returns focus to the trigger', async() => {
      const before = document.createElement('button');
      before.textContent = 'before';
      const after = document.createElement('button');
      after.textContent = 'after';

      const el = await readyDropdown();
      document.body.insertBefore(before, el);
      document.body.insertBefore(after, el.nextSibling);

      const trigger = el._trigger();
      el.open({ keyboard: true });
      pressKey(document.activeElement, 'Tab', { shiftKey: true });

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(trigger);
      expect(document.activeElement).to.not.equal(before);
    });

    it('Tab skips a hidden next sibling (display:none duplicate list) and focuses the next visible control', async() => {
      const hiddenList = document.createElement('ul');
      hiddenList.style.display = 'none';
      hiddenList.innerHTML = '<li><a href="/hidden-dup">Hidden duplicate</a></li>';
      const after = document.createElement('button');
      after.textContent = 'after';

      const el = await readyDropdown();
      document.body.insertBefore(hiddenList, el.nextSibling);
      document.body.insertBefore(after, hiddenList.nextSibling);

      el.open({ keyboard: true });
      pressKey(document.activeElement, 'Tab');

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(after);
      expect(document.activeElement).to.not.equal(document.body);
    });

    it('Tab skips visibility:hidden, [hidden], inert, and disabled next siblings', async() => {
      const visHidden = document.createElement('button');
      visHidden.textContent = 'vis-hidden';
      visHidden.style.visibility = 'hidden';

      const attrHidden = document.createElement('button');
      attrHidden.textContent = 'attr-hidden';
      attrHidden.hidden = true;

      const inertWrap = document.createElement('div');
      inertWrap.setAttribute('inert', '');
      const inertBtn = document.createElement('button');
      inertBtn.textContent = 'inert';
      inertWrap.appendChild(inertBtn);

      const disabledBtn = document.createElement('button');
      disabledBtn.textContent = 'disabled';
      disabledBtn.disabled = true;

      const after = document.createElement('button');
      after.textContent = 'after';

      const el = await readyDropdown();
      let cursor = el;
      [visHidden, attrHidden, inertWrap, disabledBtn, after].forEach((node) => {
        document.body.insertBefore(node, cursor.nextSibling);
        cursor = node;
      });

      el.open({ keyboard: true });
      pressKey(document.activeElement, 'Tab');

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(after);
    });

    it('Tab focuses the trigger when every following control is hidden', async() => {
      const hiddenList = document.createElement('div');
      hiddenList.hidden = true;
      hiddenList.innerHTML = '<a href="/ghost">Ghost</a><button type="button">Ghost btn</button>';

      const el = await readyDropdown();
      document.body.insertBefore(hiddenList, el.nextSibling);
      const trigger = el._trigger();

      el.open({ keyboard: true });
      pressKey(document.activeElement, 'Tab');

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(trigger);
    });

    it('Tab skips a zero-size next sibling when the document has layout', async() => {
      Object.defineProperty(document.body, 'offsetWidth', { configurable: true, value: 800 });
      Object.defineProperty(document.body, 'offsetHeight', { configurable: true, value: 600 });

      const ghost = document.createElement('a');
      ghost.href = '/zero';
      ghost.textContent = 'zero-size duplicate';
      Object.defineProperty(ghost, 'offsetWidth', { configurable: true, value: 0 });
      Object.defineProperty(ghost, 'offsetHeight', { configurable: true, value: 0 });
      ghost.getClientRects = () => [];

      const after = document.createElement('button');
      after.textContent = 'after';
      Object.defineProperty(after, 'offsetWidth', { configurable: true, value: 80 });
      Object.defineProperty(after, 'offsetHeight', { configurable: true, value: 32 });
      after.getClientRects = () => [{ width: 80, height: 32 }];

      const el = await readyDropdown();
      document.body.insertBefore(ghost, el.nextSibling);
      document.body.insertBefore(after, ghost.nextSibling);

      el.open({ keyboard: true });
      pressKey(document.activeElement, 'Tab');

      expect(el.isOpen).to.equal(false);
      expect(document.activeElement).to.equal(after);
    });

    it('Tab after the trigger is consistent at mobile and desktop widths', async() => {
      const after = document.createElement('button');
      after.textContent = 'after';
      const footer = document.createElement('button');
      footer.textContent = 'footer';

      const el = await readyDropdown();
      document.body.insertBefore(after, el.nextSibling);
      document.body.appendChild(footer);

      for (const width of [375, 800]) {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
        el.open({ keyboard: true });
        pressKey(document.activeElement, 'Tab');
        expect(el.isOpen, `open at ${width}`).to.equal(false);
        expect(document.activeElement, `focus at ${width}`).to.equal(after);
      }
    });
  });

  describe('Scroll-close rule', () => {
    it('closes once the trigger top crosses the visible area top', async() => {
      const el = await readyDropdown();
      el.open();
      mockRect(el._trigger(), { top: -1, left: 368, width: 32, height: 32 });
      window.dispatchEvent(new Event('scroll', { bubbles: true }));
      expect(el.isOpen).to.equal(false);
    });

    it('keeps the menu open while the trigger is fully visible', async() => {
      const el = await readyDropdown();
      el.open();
      mockRect(el._trigger(), { top: 40, left: 368, width: 32, height: 32 });
      window.dispatchEvent(new Event('scroll', { bubbles: true }));
      expect(el.isOpen).to.equal(true);
    });

    it('repositions on resize', async() => {
      const el = await readyDropdown();
      el.open();
      mockRect(el._trigger(), { top: 200, left: 500, width: 32, height: 32 });
      window.dispatchEvent(new Event('resize'));
      expect(el._menu().style.top).to.equal(`${232 + GAP}px`);
      expect(el._menu().style.left).to.equal(`${532 - 160}px`);
    });
  });

  describe('Keyboard vs mouse focus', () => {
    it('focuses the first menu item when opened from the keyboard', async() => {
      const el = await readyDropdown();
      keyboardClick(el._trigger());
      expect(document.activeElement).to.equal(el._items()[0]);
    });

    it('does not move focus when opened by mouse', async() => {
      const el = await readyDropdown();
      const trigger = el._trigger();
      trigger.focus();
      mouseClick(trigger);
      expect(el.isOpen).to.equal(true);
      expect(document.activeElement).to.not.equal(el._items()[0]);
    });

    it('restores trigger focus on close only if focus was inside the menu', async() => {
      const el = await readyDropdown();
      el.open({ keyboard: true });
      expect(el._menu().contains(document.activeElement)).to.equal(true);
      el.close();
      expect(document.activeElement).to.equal(el._trigger());
    });

    it('moves focus to the fallback when the trigger is gone on close', async() => {
      const main = document.createElement('div');
      main.id = 'main';
      main.tabIndex = -1;
      document.body.appendChild(main);

      const el = await readyDropdown();
      el.open({ keyboard: true });
      el._trigger().remove();
      el.close();
      expect(document.activeElement).to.equal(main);
    });

    it('moves arrow keys, Home, and End between items', async() => {
      const el = await readyDropdown();
      el.open({ keyboard: true });
      const items = el._items();
      expect(document.activeElement).to.equal(items[0]);

      pressKey(el._menu(), 'ArrowDown');
      expect(document.activeElement).to.equal(items[1]);

      pressKey(el._menu(), 'End');
      expect(document.activeElement).to.equal(items[items.length - 1]);

      pressKey(el._menu(), 'ArrowDown');
      expect(document.activeElement).to.equal(items[0]);

      pressKey(el._menu(), 'Home');
      expect(document.activeElement).to.equal(items[0]);

      pressKey(el._menu(), 'ArrowUp');
      expect(document.activeElement).to.equal(items[items.length - 1]);
    });
  });

  describe('ARIA', () => {
    it('syncs aria-haspopup, aria-expanded, and aria-controls', async() => {
      const el = await readyDropdown();
      const trigger = el._trigger();
      const menu = el._menu();

      expect(trigger.getAttribute('aria-haspopup')).to.equal('menu');
      expect(trigger.getAttribute('aria-expanded')).to.equal('false');
      expect(trigger.getAttribute('aria-controls')).to.equal(menu.id);

      el.open();
      expect(trigger.getAttribute('aria-expanded')).to.equal('true');

      el.close();
      expect(trigger.getAttribute('aria-expanded')).to.equal('false');
    });

    it('adds role=menuitem and tabindex=-1 so role=menu has required children (axe)', async() => {
      const el = await readyDropdown({}, `
        <a href="#view">View</a>
        <button type="button">Edit</button>
        <form hx-post="/delete"><button type="submit">Delete</button></form>
      `);
      const menu = el._menu();
      expect(menu.getAttribute('role')).to.equal('menu');

      const links = Array.from(menu.querySelectorAll('a'));
      const buttons = Array.from(menu.querySelectorAll('button'));
      const form = menu.querySelector('form');

      links.concat(buttons).forEach((item) => {
        expect(item.getAttribute('role')).to.equal('menuitem');
        expect(item.getAttribute('tabindex')).to.equal('-1');
      });
      expect(form.getAttribute('role')).to.be.oneOf(['none', 'presentation']);

      const directRoles = Array.from(menu.children).map((child) => child.getAttribute('role'));
      directRoles.forEach((role) => {
        expect(['menuitem', 'menuitemcheckbox', 'menuitemradio', 'group', 'none', 'presentation'])
          .to.include(role);
      });
      expect(menu.querySelectorAll('[role="menuitem"]').length).to.equal(3);
    });

    it('preserves an existing item role and decorates items added later', async() => {
      const el = await readyDropdown({}, `
        <button type="button" role="menuitemcheckbox">Pin</button>
        <button type="button">Edit</button>
      `);
      const menu = el._menu();
      expect(menu.querySelector('[role="menuitemcheckbox"]')).to.exist;
      expect(menu.querySelectorAll('[role="menuitem"]').length).to.equal(1);

      const added = document.createElement('a');
      added.href = '#share';
      added.textContent = 'Share';
      menu.appendChild(added);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(added.getAttribute('role')).to.equal('menuitem');
      expect(added.getAttribute('tabindex')).to.equal('-1');
    });
  });

  describe('Single-open and events', () => {
    it('allows only one dropdown open at a time', async() => {
      const first = await readyDropdown();
      const second = await readyDropdown();
      first.open();
      second.open();
      expect(first.isOpen).to.equal(false);
      expect(second.isOpen).to.equal(true);
    });

    it('dispatches dry-dropdown:open and dry-dropdown:close', async() => {
      const el = await readyDropdown();
      const events = [];
      el.addEventListener('dry-dropdown:open', () => events.push('open'));
      el.addEventListener('dry-dropdown:close', () => events.push('close'));

      el.open();
      el.close();
      expect(events).to.deep.equal(['open', 'close']);
    });
  });

  describe('Theming tokens and host CSS', () => {
    it('documents panel color, shadow, and item-padding custom properties', async() => {
      await readyDropdown();
      const sheet = document.getElementById('dry-dropdown-styles');
      expect(sheet).to.exist;
      const css = sheet.textContent;
      expect(css).to.include('--dry-dropdown-bg');
      expect(css).to.include('--dry-dropdown-fg');
      expect(css).to.include('--dry-dropdown-border');
      expect(css).to.include('--dry-dropdown-shadow');
      expect(css).to.include('--dry-dropdown-item-padding');
      expect(css).to.include('--dry-dropdown-focus-ring');
      expect(css).to.include(':where(');
    });
  });
});
