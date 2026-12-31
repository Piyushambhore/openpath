import { describe, expect, it, vi } from 'vitest';
import { OpenPathDomController } from '@openpath/extension/domController';

describe('OpenPathDomController resilience', () => {
  it('debounces MutationObserver updates and never auto-submits or mutates field values', async () => {
    vi.useFakeTimers();
    const snapshots: number[] = [];
    let submitCount = 0;

    document.body.innerHTML = `
      <form id="f">
        <label for="name">Name</label>
        <input id="name" name="name" type="text" required value="Initial" />
        <button type="submit">Send</button>
      </form>
    `;
    document.getElementById('f')!.addEventListener('submit', (e) => {
      e.preventDefault();
      submitCount += 1;
    });

    const controller = new OpenPathDomController(document, {
      debounceMs: 120,
      onSnapshot: (snap) => snapshots.push(snap.fields.length),
    });

    controller.start();
    expect(snapshots).toEqual([1]);

    // Rapid dynamic DOM additions should coalesce into one debounced rescan.
    for (let i = 1; i <= 3; i++) {
      const wrap = document.createElement('div');
      wrap.innerHTML = `<label for="d${i}">Extra ${i}</label><input id="d${i}" name="extra${i}" type="text" />`;
      document.getElementById('f')!.appendChild(wrap);
    }

    await vi.advanceTimersByTimeAsync(150);
    expect(snapshots.length).toBeGreaterThanOrEqual(2);
    expect(snapshots[snapshots.length - 1]).toBe(4);
    expect(submitCount).toBe(0);
    expect((document.getElementById('name') as HTMLInputElement).value).toBe('Initial');

    controller.destroy();
    vi.useRealTimers();
  });

  it('highlights and focuses a field only when explicitly called and clears cleanly', () => {
    document.body.innerHTML = `
      <form>
        <label for="target">City</label>
        <input id="target" name="city" type="text" value="Pune" />
      </form>
    `;
    const controller = new OpenPathDomController(document, { onSnapshot: () => {} });
    const snap = controller.start();
    const key = snap.fields[0]!.runtimeKey;
    const input = document.getElementById('target') as HTMLInputElement;

    // Starting the controller must NOT focus or highlight anything.
    expect(input.hasAttribute('data-openpath-highlight')).toBe(false);

    const ok = controller.highlightField(key);
    expect(ok).toBe(true);
    expect(input.hasAttribute('data-openpath-highlight')).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('Pune');

    controller.clearHighlight();
    expect(input.hasAttribute('data-openpath-highlight')).toBe(false);
    controller.destroy();
  });
});
