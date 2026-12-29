/**
 * DRY2 Dropdown Component
 * Progressive, light-DOM action menu for HTMX-friendly row ⋯ menus.
 * Built with vanilla JavaScript using BaseElement (no Shadow DOM).
 */

const DROPDOWN_GAP = 4;
const DROPDOWN_PAD = 8;
const DROPDOWN_Z_INDEX = '200';
const DROPDOWN_MIN_WIDTH = '10rem';

let dropdownUid = 0;

class DryDropdown extends BaseElement {
  static get observedAttributes() {
    return ['align', 'bottom-inset-selector', 'focus-fallback'];
  }

  static GAP = DROPDOWN_GAP;
  static PAD = DROPDOWN_PAD;
  static _openInstance = null;

  /**
   * Pure placement math used by the component and unit tests.
   * Caps max-height to the chosen side so the menu does not slide over the trigger.
   */
  static computePosition({
    triggerRect,
    menuSize,
    viewport,
    align = 'end',
    gap = DROPDOWN_GAP,
    pad = DROPDOWN_PAD
  }) {
    const view = {
      top: viewport.top ?? 0,
      left: viewport.left ?? 0,
      right: viewport.right ?? viewport.width ?? 0,
      bottom: viewport.bottom ?? viewport.height ?? 0,
      width: viewport.width ?? ((viewport.right ?? 0) - (viewport.left ?? 0)),
      height: viewport.height ?? ((viewport.bottom ?? 0) - (viewport.top ?? 0))
    };
    const winWidth = viewport.windowWidth ?? view.right ?? view.width;

    const menuW = menuSize.width;
    let menuH = menuSize.height;

    const spaceBelow = view.bottom - pad - triggerRect.bottom - gap;
    const spaceAbove = triggerRect.top - view.top - pad - gap;

    let placement = 'below';
    if (spaceBelow < menuH && spaceAbove > spaceBelow) {
      placement = 'above';
    }

    const available = placement === 'below' ? spaceBelow : spaceAbove;
    let maxHeight = null;

    if (available >= 0 && menuH > available) {
      maxHeight = Math.max(0, available);
      menuH = maxHeight;
    } else if (available < 0) {
      const fallback = view.bottom - view.top - pad * 2;
      if (fallback > 0 && menuH > fallback) {
        maxHeight = fallback;
        menuH = fallback;
      }
    }

    let top = placement === 'below'
      ? triggerRect.bottom + gap
      : triggerRect.top - gap - menuH;

    let left = align === 'start' ? triggerRect.left : triggerRect.right - menuW;

    if (left < pad) {
      left = pad;
    }
    if (left + menuW > winWidth - pad) {
      left = Math.max(pad, winWidth - menuW - pad);
    }

    const minTop = view.top + pad;
    const maxTop = view.bottom - pad - menuH;
    if (maxTop < minTop) {
      top = minTop;
    } else if (top < minTop) {
      top = minTop;
    } else if (top > maxTop) {
      top = maxTop;
    }

    return {
      top: Math.round(top),
      left: Math.round(left),
      maxHeight,
      placement,
      menuWidth: menuW,
      menuHeight: menuH
    };
  }

  static _ensureStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('dry-dropdown-styles')) return;

    const style = document.createElement('style');
    style.id = 'dry-dropdown-styles';
    style.textContent = `
dry-dropdown {
  display: inline-block;
  position: relative;
  vertical-align: middle;
  --dry-dropdown-shadow: 0 10px 15px -3px rgba(15, 23, 42, 0.12), 0 4px 6px -4px rgba(15, 23, 42, 0.08);
  --dry-dropdown-item-padding: 0.5rem 0.75rem;
}
dry-dropdown [slot="menu"] {
  box-sizing: border-box;
  min-width: var(--dry-dropdown-min-width, ${DROPDOWN_MIN_WIDTH});
  margin: 0;
  padding: 0.25rem 0;
  background: var(--dry-dropdown-bg, var(--stem-color-bg-surface, #ffffff));
  color: var(--dry-dropdown-fg, var(--stem-color-text-base, #1f2937));
  border: 1px solid var(--dry-dropdown-border, var(--stem-color-border-base, #d1d5db));
  border-radius: var(--stem-border-radius-md, 0.5rem);
  box-shadow: var(--dry-dropdown-shadow);
}
@media (prefers-color-scheme: dark) {
  dry-dropdown [slot="menu"] {
    background: var(--dry-dropdown-bg, var(--stem-color-bg-surface, #111827));
    color: var(--dry-dropdown-fg, var(--stem-color-text-base, #f9fafb));
    border-color: var(--dry-dropdown-border, var(--stem-color-border-base, #4b5563));
  }
  dry-dropdown :where([slot="menu"]) :where(a, button, [role="menuitem"]):hover {
    background: var(--stem-color-bg-secondary, #374151);
  }
}
.dark dry-dropdown [slot="menu"],
:root.dark dry-dropdown [slot="menu"],
html.dark dry-dropdown [slot="menu"] {
  background: var(--dry-dropdown-bg, var(--stem-color-bg-surface, #111827));
  color: var(--dry-dropdown-fg, var(--stem-color-text-base, #f9fafb));
  border-color: var(--dry-dropdown-border, var(--stem-color-border-base, #4b5563));
}
.dark dry-dropdown :where([slot="menu"]) :where(a, button, [role="menuitem"]):hover,
:root.dark dry-dropdown :where([slot="menu"]) :where(a, button, [role="menuitem"]):hover,
html.dark dry-dropdown :where([slot="menu"]) :where(a, button, [role="menuitem"]):hover {
  background: var(--stem-color-bg-secondary, #374151);
}
dry-dropdown [slot="menu"][hidden] {
  display: none !important;
}
dry-dropdown :where([slot="menu"]) :where(a, button, [role="menuitem"]) {
  display: block;
  width: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: var(--dry-dropdown-item-padding, 0.5rem 0.75rem);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
dry-dropdown [slot="menu"] form {
  margin: 0;
}
dry-dropdown :where([slot="menu"]) :where(a, button, [role="menuitem"]):hover {
  background: var(--stem-color-bg-secondary, #f3f4f6);
}
dry-dropdown :where([slot="menu"]) :where(a, button, [role="menuitem"]):focus-visible {
  outline: 2px solid var(--stem-color-primary, #3b82f6);
  outline-offset: -2px;
}
`;
    document.head.appendChild(style);
  }

  constructor() {
    super();
    this._isOpen = false;
    this._heldFocus = false;
    this._globalBound = false;
    this._onDocumentClick = (event) => this._handleDocumentClick(event);
    this._onDocumentKeydown = (event) => this._handleDocumentKeydown(event);
    this._onDocumentFocusIn = (event) => this._handleDocumentFocusIn(event);
    this._onReposition = () => this._handleReposition();
  }

  connectedCallback() {
    if (!this.style.display) {
      this.style.display = 'inline-block';
    }
    super.connectedCallback();
  }

  disconnectedCallback() {
    this._unbindGlobal();
    if (DryDropdown._openInstance === this) {
      DryDropdown._openInstance = null;
    }
    super.disconnectedCallback();
  }

  onAttributeChange(name) {
    if (this._isOpen && (name === 'align' || name === 'bottom-inset-selector')) {
      this._position();
    }
  }

  render() {
    DryDropdown._ensureStyles();
    const menu = this._menu();
    if (menu && !menu.id) {
      dropdownUid += 1;
      menu.id = `dry-dropdown-menu-${dropdownUid}`;
    }
    if (menu && !menu.getAttribute('role')) {
      menu.setAttribute('role', 'menu');
    }
    if (menu) {
      menu.hidden = !this._isOpen;
    }
    this._syncAria();
  }

  attachEventListeners() {
    this.addTrackedListener(this, 'click', (event) => this._onHostClick(event));
  }

  get isOpen() {
    return this._isOpen;
  }

  get align() {
    const value = this.getAttr('align', 'end');
    return value === 'start' ? 'start' : 'end';
  }

  open(options = {}) {
    if (this._isOpen) {
      this._position();
      return;
    }

    if (DryDropdown._openInstance && DryDropdown._openInstance !== this) {
      DryDropdown._openInstance.close({ restoreFocus: false });
    }

    const menu = this._menu();
    const trigger = this._trigger();
    if (!menu || !trigger) return;

    this._isOpen = true;
    DryDropdown._openInstance = this;
    this._heldFocus = false;
    menu.hidden = false;
    this._syncAria();
    this._position();
    this._bindGlobal();

    if (options.keyboard) {
      const items = this._items();
      if (items[0]) {
        items[0].focus({ preventScroll: true });
        this._heldFocus = true;
      }
    }

    this.emit('dry-dropdown:open', { align: this.align });
  }

  close(options = {}) {
    if (!this._isOpen) return;

    const menu = this._menu();
    const restore = options.restoreFocus === true ||
      (options.restoreFocus !== false && (this._heldFocus || (menu && menu.contains(document.activeElement))));

    this._heldFocus = restore;
    this._isOpen = false;
    if (DryDropdown._openInstance === this) {
      DryDropdown._openInstance = null;
    }

    this._clearPosition(menu);
    if (menu) {
      menu.hidden = true;
    }
    this._syncAria();
    this._unbindGlobal();

    if (restore) {
      this._restoreFocus();
    }

    this.emit('dry-dropdown:close', {});
  }

  toggle(options = {}) {
    if (this._isOpen) {
      this.close(options);
    } else {
      this.open(options);
    }
  }

  _trigger() {
    return this.querySelector('[slot="trigger"]') ||
      this.querySelector('button, [role="button"]');
  }

  _menu() {
    return this.querySelector('[slot="menu"]');
  }

  _items() {
    const menu = this._menu();
    if (!menu) return [];
    return Array.from(menu.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [role="menuitem"], [tabindex]:not([tabindex="-1"])'
    )).filter((el) => this._isFocusable(el));
  }

  _isFocusable(el) {
    if (!el || el.hidden || el.disabled) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[hidden]')) return false;
    return true;
  }

  _isVisible(el) {
    return !!(el && (el.offsetWidth || el.offsetHeight || (el.getClientRects && el.getClientRects().length)));
  }

  _syncAria() {
    const trigger = this._trigger();
    const menu = this._menu();
    if (!trigger) return;
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-expanded', this._isOpen ? 'true' : 'false');
    if (menu && menu.id) {
      trigger.setAttribute('aria-controls', menu.id);
    }
  }

  _onHostClick(event) {
    const trigger = this._trigger();
    if (trigger && (event.target === trigger || trigger.contains(event.target))) {
      event.preventDefault();
      this.toggle({ keyboard: event.detail === 0 });
      return;
    }

    if (this._isOpen && this._isMenuAction(event.target)) {
      this.close({ restoreFocus: false });
    }
  }

  _isMenuAction(target) {
    const menu = this._menu();
    if (!menu || !target || !menu.contains(target)) return false;
    return !!target.closest('a, button, [role="menuitem"], [type="submit"]');
  }

  _bindGlobal() {
    if (this._globalBound) return;
    this._globalBound = true;
    document.addEventListener('click', this._onDocumentClick, true);
    document.addEventListener('keydown', this._onDocumentKeydown);
    document.addEventListener('focusin', this._onDocumentFocusIn);
    window.addEventListener('scroll', this._onReposition, true);
    window.addEventListener('resize', this._onReposition);
  }

  _unbindGlobal() {
    if (!this._globalBound) return;
    this._globalBound = false;
    document.removeEventListener('click', this._onDocumentClick, true);
    document.removeEventListener('keydown', this._onDocumentKeydown);
    document.removeEventListener('focusin', this._onDocumentFocusIn);
    window.removeEventListener('scroll', this._onReposition, true);
    window.removeEventListener('resize', this._onReposition);
  }

  _handleDocumentClick(event) {
    if (!this._isOpen) return;
    if (this.contains(event.target)) return;
    this.close({ restoreFocus: false });
  }

  _handleDocumentFocusIn(event) {
    if (!this._isOpen) return;
    if (this.contains(event.target)) {
      const menu = this._menu();
      if (menu && menu.contains(event.target)) {
        this._heldFocus = true;
      }
      return;
    }
    this.close({ restoreFocus: false });
  }

  _handleDocumentKeydown(event) {
    if (!this._isOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      this.close({ restoreFocus: true });
      return;
    }

    const items = this._items();
    if (!items.length) return;

    const index = items.indexOf(document.activeElement);

    if (event.key === 'Tab') {
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        this.close({ restoreFocus: true });
      } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
        this.close({ restoreFocus: false });
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = index < 0 ? 0 : (index + 1) % items.length;
      items[next].focus({ preventScroll: true });
      this._heldFocus = true;
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
      items[next].focus({ preventScroll: true });
      this._heldFocus = true;
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus({ preventScroll: true });
      this._heldFocus = true;
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus({ preventScroll: true });
      this._heldFocus = true;
    }
  }

  _handleReposition() {
    if (!this._isOpen) return;
    const restore = this._heldFocus || (this._menu() && this._menu().contains(document.activeElement));
    if (this._triggerGone()) {
      this.close({ restoreFocus: restore });
      return;
    }
    this._position();
  }

  _visibleViewport() {
    const view = {
      top: 0,
      left: 0,
      right: window.innerWidth,
      bottom: window.innerHeight,
      width: window.innerWidth,
      height: window.innerHeight,
      windowWidth: window.innerWidth
    };

    const selector = this.getAttr('bottom-inset-selector', '');
    if (selector) {
      const nav = document.querySelector(selector);
      if (nav && this._isVisible(nav)) {
        const nr = nav.getBoundingClientRect();
        if (nr.height > 0 && nr.top < view.bottom && nr.bottom > 0) {
          view.bottom = Math.min(view.bottom, nr.top);
          view.height = view.bottom - view.top;
        }
      }
    } else {
      const raw = (typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(this).getPropertyValue('--dry-dropdown-bottom-inset')
        : '') || '';
      const inset = parseFloat(raw);
      if (!Number.isNaN(inset) && inset > 0) {
        view.bottom -= inset;
        view.height = view.bottom - view.top;
      }
    }

    return view;
  }

  _triggerGone() {
    const trigger = this._trigger();
    if (!trigger || !trigger.isConnected) return true;

    const rect = trigger.getBoundingClientRect();
    if (!rect.width && !rect.height) return true;

    const view = this._visibleViewport();
    if (rect.top < view.top) return true;
    if (rect.bottom <= view.top || rect.top >= view.bottom ||
        rect.right <= view.left || rect.left >= view.right) {
      return true;
    }

    let node = trigger.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      const cs = window.getComputedStyle(node);
      const overflowX = cs && cs.overflowX;
      const overflowY = cs && cs.overflowY;
      const clips = overflowX === 'auto' || overflowX === 'scroll' || overflowX === 'hidden' || overflowX === 'clip' ||
        overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'hidden' || overflowY === 'clip';
      if (clips) {
        const cr = node.getBoundingClientRect();
        if (rect.top < cr.top) return true;
        if (rect.bottom <= cr.top || rect.top >= cr.bottom ||
            rect.right <= cr.left || rect.left >= cr.right) {
          return true;
        }
      }
      node = node.parentElement;
    }

    return false;
  }

  _position() {
    const trigger = this._trigger();
    const menu = this._menu();
    if (!trigger || !menu || menu.hidden) return;

    menu.style.position = 'fixed';
    const z = (typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(this).getPropertyValue('--dry-dropdown-z-index')
      : '').trim();
    menu.style.zIndex = z || DROPDOWN_Z_INDEX;
    menu.style.width = 'max-content';
    menu.style.right = 'auto';
    menu.style.bottom = 'auto';
    menu.style.maxHeight = '';
    menu.style.overflowY = '';
    menu.style.left = '0px';
    menu.style.top = '0px';

    const box = menu.getBoundingClientRect();
    const result = DryDropdown.computePosition({
      triggerRect: trigger.getBoundingClientRect(),
      menuSize: { width: box.width || menu.offsetWidth, height: box.height || menu.offsetHeight },
      viewport: this._visibleViewport(),
      align: this.align,
      gap: DROPDOWN_GAP,
      pad: DROPDOWN_PAD
    });

    if (result.maxHeight != null) {
      menu.style.maxHeight = `${result.maxHeight}px`;
      menu.style.overflowY = 'auto';
    }

    menu.style.top = `${result.top}px`;
    menu.style.left = `${result.left}px`;
  }

  _clearPosition(menu) {
    if (!menu) return;
    menu.style.position = '';
    menu.style.top = '';
    menu.style.left = '';
    menu.style.right = '';
    menu.style.bottom = '';
    menu.style.zIndex = '';
    menu.style.width = '';
    menu.style.minWidth = '';
    menu.style.maxHeight = '';
    menu.style.overflowY = '';
  }

  _restoreFocus() {
    const trigger = this._trigger();
    if (trigger && trigger.isConnected && !this._triggerGone() && typeof trigger.focus === 'function') {
      trigger.focus({ preventScroll: true });
      return;
    }

    const selector = this.getAttr('focus-fallback', '#main');
    const fallback = (selector && document.querySelector(selector)) || document.body;
    if (fallback && typeof fallback.focus === 'function') {
      fallback.focus({ preventScroll: true });
    }
  }
}

customElements.define('dry-dropdown', DryDropdown);

if (typeof module !== 'undefined' && module.exports) {
  module.exports = DryDropdown;
}

if (typeof globalThis !== 'undefined') {
  globalThis.DryDropdown = DryDropdown;
}
