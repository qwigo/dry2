/**
 * BaseElement - A lightweight base class for custom elements without Shadow DOM
 * Designed for components that need to integrate with page styles and third-party libraries
 */
class BaseElement extends HTMLElement {
  constructor() {
    super();
    this._rendered = false;
    this._rendering = false;
    this._eventListeners = [];
    this._resolveRendered = null;
    /**
     * Resolves when the first render completes. Safe to await after upgrade.
     * Also signaled by the `dry:rendered` event and `data-rendered="true"`.
     */
    this.rendered = new Promise((resolve) => {
      this._resolveRendered = resolve;
    });
  }

  /**
   * Lifecycle: Called when element is added to the DOM.
   *
   * Render is synchronous when children are already present (typical upgrade
   * after parse, or JS construction) so callers can query inner nodes in the
   * same turn — Dockl sign.js depends on `#sign-drawer-inner` existing right
   * after `customElements.define` upgrades the page.
   *
   * During HTML parse the parser fires connectedCallback at the opening tag,
   * before child custom elements exist. That path was why setTimeout(0) was
   * added (commit 2ecd425, DryTabs). We still defer one macrotask then, so
   * tabs/accordion/breadcrumbs keep seeing their children.
   */
  connectedCallback() {
    if (!this.hasAttribute('data-rendered')) {
      if (this._shouldDeferInitialRender()) {
        setTimeout(() => {
          if (this.isConnected && !this.hasAttribute('data-rendered')) {
            this._completeInitialRender();
          }
        }, 0);
      } else {
        this._completeInitialRender();
      }
    } else {
      // Re-attach event listeners if component is moved in DOM
      this.attachEventListeners();
      this._settleRendered();
    }
  }

  /**
   * True only while the HTML parser is still building this element's children.
   * @returns {boolean}
   */
  _shouldDeferInitialRender() {
    if (this.childNodes.length > 0) return false;
    if (typeof document === 'undefined') return false;
    return document.readyState === 'loading';
  }

  /**
   * Run the first render and mark the element ready.
   */
  _completeInitialRender() {
    this.beforeRender();
    this.render();
    this.afterRender();
    this.attachEventListeners();
    this.setAttribute('data-rendered', 'true');
    this._rendered = true;
    this._settleRendered();
    this.emit('dry:rendered', {});
  }

  /**
   * Resolve the `rendered` promise (idempotent).
   */
  _settleRendered() {
    if (this._resolveRendered) {
      this._resolveRendered(this);
      this._resolveRendered = null;
    }
  }

  /**
   * Lifecycle: Called when element is removed from the DOM
   */
  disconnectedCallback() {
    this.removeEventListeners();
    this.cleanup();
  }

  /**
   * Lifecycle: Called when observed attributes change
   */
  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue !== newValue && this._rendered) {
      this.onAttributeChange(name, oldValue, newValue);
    }
  }

  /**
   * Hook: Called before render (override in subclass)
   */
  beforeRender() {
    // Override in subclass for pre-render logic
  }

  /**
   * Hook: Called after render (override in subclass)
   */
  afterRender() {
    // Override in subclass for post-render logic
  }

  /**
   * Hook: Called when an observed attribute changes (override in subclass)
   */
  onAttributeChange(_name, _oldValue, _newValue) {
    // Override in subclass to handle attribute changes
  }

  /**
   * Main render method - MUST be overridden in subclass
   */
  render() {
    throw new Error('render() must be implemented in subclass');
  }

  /**
   * Attach event listeners - override in subclass
   */
  attachEventListeners() {
    // Override in subclass
  }

  /**
   * Remove event listeners - override in subclass
   */
  removeEventListeners() {
    // Clean up tracked listeners
    this._eventListeners.forEach(({ element, event, handler }) => {
      element.removeEventListener(event, handler);
    });
    this._eventListeners = [];
  }

  /**
   * Cleanup hook for subclasses
   */
  cleanup() {
    // Override in subclass for additional cleanup
  }

  /**
   * Helper: Add a tracked event listener that will be auto-removed
   */
  addTrackedListener(element, event, handler, options) {
    element.addEventListener(event, handler, options);
    this._eventListeners.push({ element, event, handler });
  }

  /**
   * Helper: Get an attribute value with a default fallback
   */
  getAttr(name, defaultValue = '') {
    return this.getAttribute(name) || defaultValue;
  }

  /**
   * Helper: Get an attribute as a boolean
   */
  getBoolAttr(name, defaultValue = false) {
    if (!this.hasAttribute(name)) return defaultValue;
    const value = this.getAttribute(name);
    return value !== 'false' && value !== '0';
  }

  /**
   * Helper: Get an attribute as a number
   */
  getNumberAttr(name, defaultValue = 0) {
    const value = this.getAttribute(name);
    const num = parseFloat(value);
    return isNaN(num) ? defaultValue : num;
  }

  /**
   * Helper: Query selector within this component
   */
  $(selector) {
    return this.querySelector(selector);
  }

  /**
   * Helper: Query selector all within this component
   */
  $$(selector) {
    return Array.from(this.querySelectorAll(selector));
  }

  /**
   * Helper: Dispatch a custom event from this component
   */
  emit(eventName, detail = {}, options = {}) {
    const event = new CustomEvent(eventName, {
      detail,
      bubbles: true,
      composed: true,
      ...options
    });
    return this.dispatchEvent(event);
  }

  /**
   * Helper: Re-render the component (preserves event listeners)
   */
  reRender() {
    // Prevent infinite loops from attributes changing during render
    if (this._rendering) return;

    this._rendering = true;
    try {
      this.removeEventListeners();
      this.render();
      this.attachEventListeners();
    } finally {
      this._rendering = false;
    }
  }

  /**
   * Helper: Preserve original children for use in templates
   */
  getOriginalContent() {
    return this.innerHTML;
  }
}

/**
 * Export for use in component library
 */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = BaseElement;
}

// Expose globally so component files (which reference BaseElement as an ambient
// global, matching the browser bundle) resolve it in both browser and ESM/test scopes.
if (typeof globalThis !== 'undefined') {
  globalThis.BaseElement = BaseElement;
}
