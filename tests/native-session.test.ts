import { afterEach, describe, expect, it, vi } from 'vitest';
import { GuideSession } from '@openpath/extension/guideSession';
import { OpenPathDomController } from '@openpath/extension/domController';
import { scanDocument } from '@openpath/core/parser';
import { OPENPATH_MESSAGE_NAMESPACE as namespace } from '@openpath/core/messages';

vi.mock('wxt/sandbox', () => ({ defineBackground: (main: () => void) => main() }));

function listener<T>() {
  const callbacks = new Set<(data: T) => void>();
  return {
    addListener: (fn: (data: T) => void) => callbacks.add(fn),
    removeListener: (fn: (data: T) => void) => callbacks.delete(fn),
    emit: (data: T) => callbacks.forEach(fn => fn(data)),
  };
}

const origin = 'https://forms.example';
function setup(url: string | undefined = origin) {
  const tab = { windowId: 7, id: 31, url };
  const port = { onMessage: listener<unknown>(), onDisconnect: listener<void>(), disconnect: vi.fn(), postMessage: vi.fn() };
  const tabs = {
    query: vi.fn(async () => [tab]), connect: vi.fn(() => port),
    onActivated: listener<{ windowId: number; tabId: number }>(),
    onUpdated: listener<number>(), onRemoved: listener<number>(), onDetached: listener<number>(),
  };
  const executeScript = vi.fn(async () => [{ frameId: 0, documentId: 'top-doc' }]);
  const callbacks = { snapshot: vi.fn(), error: vi.fn(), highlight: vi.fn() };
  vi.stubGlobal('chrome', {
    tabs, runtime: {}, windows: { getCurrent: async () => ({ id: 7 }) }, scripting: { executeScript },
  });
  const session = new GuideSession(callbacks);
  return { tab, tabs, port, executeScript, callbacks, session };
}

function update(documentToken = 'doc-0123456789ab', tabOrigin = origin) {
  const snapshot = scanDocument(document, { documentToken, originOverride: tabOrigin });
  return { namespace, type: 'SNAPSHOT_UPDATED', documentToken, tabOrigin, snapshot };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('native toolbar and document sessions', () => {
  it('undoes the old automatic toggle and opens synchronously in the clicked window without scanning', async () => {
    const onClicked = listener<{ windowId: number }>();
    const open = vi.fn(async () => {});
    const setPanelBehavior = vi.fn(async () => {});
    vi.stubGlobal('chrome', { sidePanel: { open, setPanelBehavior }, action: { onClicked } });
    await import('../entrypoints/background');
    expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: false });
    onClicked.emit({ windowId: 42 });
    expect(open).toHaveBeenCalledExactlyOnceWith({ windowId: 42 });
  });

  it.each([['', 'permission-needed'], ['chrome://settings', 'unsupported-page'], ['file:///form', 'unsupported-page']])(
    'does not inject without a supported grant (%s)', async (url, error) => {
      const { session, callbacks, executeScript } = setup(url);
      await session.start();
      expect(callbacks.error).toHaveBeenCalledWith(error);
      expect(executeScript).not.toHaveBeenCalled();
    }
  );

  it('distinguishes injection failure from denied URL access and suppresses raw exceptions', async () => {
    const { session, callbacks, executeScript } = setup();
    executeScript.mockRejectedValueOnce(new Error('PRIVATE_QUERY'));
    await session.start();
    expect(callbacks.error).toHaveBeenCalledExactlyOnceWith('injection');
  });

  it('binds to the exact injected document and ignores other windows, old tokens and late replies', async () => {
    const { session, callbacks, port, tabs } = setup();
    await session.start();
    expect(tabs.query).toHaveBeenCalledWith({ active: true, windowId: 7 });
    expect(tabs.connect).toHaveBeenCalledWith(31, { name: namespace, documentId: 'top-doc' });
    tabs.onActivated.emit({ windowId: 8, tabId: 99 });
    port.onMessage.emit(update());
    expect(callbacks.snapshot).toHaveBeenCalledTimes(1);
    port.onMessage.emit(update('doc-123456789abc'));
    port.onMessage.emit(update());
    expect(callbacks.snapshot).toHaveBeenCalledTimes(1);
    expect(callbacks.error).toHaveBeenCalledWith('stale-tab');
    expect(port.disconnect).toHaveBeenCalledOnce();
  });

  it('rejects mismatched origins before first render', async () => {
    const { session, callbacks, port } = setup();
    await session.start();
    port.onMessage.emit(update('doc-0123456789ab', 'https://other.example'));
    expect(callbacks.snapshot).not.toHaveBeenCalled();
    expect(callbacks.error).toHaveBeenCalledWith('stale-tab');
  });

  it('aborts when a tab changes while injection is pending', async () => {
    const { session, callbacks, executeScript, tabs } = setup();
    executeScript.mockImplementationOnce(async () => {
      tabs.onActivated.emit({ windowId: 7, tabId: 88 });
      return [{ frameId: 0, documentId: 'other' }];
    });
    await session.start();
    expect(tabs.connect).not.toHaveBeenCalled();
    expect(callbacks.error).toHaveBeenCalledExactlyOnceWith('stale-tab');
  });

  it('coalesces overlapping requests and refuses focus after origin change', async () => {
    const { session, callbacks, port, tab } = setup();
    await session.start();
    port.onMessage.emit(update());
    await Promise.all([session.highlight('op-1-abcdef12'), session.highlight('op-1-abcdef12')]);
    expect(port.postMessage).toHaveBeenCalledOnce();
    tab.url = 'https://other.example';
    await session.highlight('op-1-abcdef12');
    expect(port.postMessage).toHaveBeenCalledOnce();
    expect(callbacks.error).toHaveBeenCalledWith('stale-tab');
  });

  it('times out a silent connection with a distinct retry message', async () => {
    vi.useFakeTimers();
    const { session, callbacks } = setup();
    await session.start();
    vi.advanceTimersByTime(8100);
    expect(callbacks.error).toHaveBeenCalledWith('connection');
  });
});

describe('safe live guidance', () => {
  it('does one initial scan, ignores its own highlights, and releases observers on close', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<input aria-label="City" required>';
    const onSnapshot = vi.fn();
    const controller = new OpenPathDomController(document, { onSnapshot });
    const field = controller.start().fields[0]!;
    expect(controller.highlightField(field.runtimeKey)).toBe(true);
    expect(controller.highlightField(field.runtimeKey)).toBe(true);
    await vi.advanceTimersByTimeAsync(400);
    expect(onSnapshot).toHaveBeenCalledOnce();
    controller.destroy();
    document.querySelector('input')!.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(400);
    expect(onSnapshot).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-openpath-highlight]')).toBeNull();
  });

  it('does not trust a page-supplied selector or stale control reclassified as sensitive', () => {
    document.body.innerHTML = '<input type="password"><input aria-label="City">';
    const controller = new OpenPathDomController(document, { onSnapshot: vi.fn() });
    const field = controller.start().fields[0]!;
    const controls = document.querySelectorAll('input');
    controls[0]!.setAttribute('data-openpath-key', field.runtimeKey);
    expect(controller.highlightField(field.runtimeKey)).toBe(true);
    expect(document.activeElement).toBe(controls[1]);
    controls[1]!.autocomplete = 'one-time-code';
    expect(controller.highlightField(field.runtimeKey)).toBe(false);
    controller.destroy();
  });

  it('omits nested editable content and echoed values in server error text', () => {
    document.body.innerHTML = '<form><label for="c">City <span contenteditable>PRIVATE_TEXT</span></label>' +
      '<input id="c" aria-errormessage="err" aria-describedby="extra"><span id="err">Rejected PRIVATE_VALUE</span>' +
      '<textarea id="extra">PRIVATE_OTHER</textarea></form>';
    expect(JSON.stringify(scanDocument(document))).not.toContain('PRIVATE_');
  });

  it('keeps long radio names distinct and honors required on later options', () => {
    const name = 'very_long_shared_name_prefix_for_radio_';
    document.body.innerHTML = '<form><input type="radio" name="' + name + 'a">' +
      '<input type="radio" name="' + name + 'a" required><input type="radio" name="' + name + 'b"></form>';
    const snap = scanDocument(document);
    expect(snap.fields).toHaveLength(2);
    expect(snap.fields[0]?.status).toBe('missing');
    expect(JSON.stringify(snap)).not.toContain(name);
  });
});
