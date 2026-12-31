import { describe, expect, it } from 'vitest';
import { scanDocument } from '@openpath/core/parser';

describe('task graph', () => {
  it('orders steps conservatively, preserves repeated groups, and computes counts & next required field', () => {
    document.body.innerHTML = `
      <form>
        <fieldset>
          <legend>Identity Info</legend>
          <label for="n">Name</label>
          <input id="n" name="name" type="text" required value="Done" />
          <label for="em">Email</label>
          <input id="em" name="email" type="email" required />
        </fieldset>
        <fieldset>
          <legend>History</legend>
          <div class="repeat-item" data-repeat-group="edu" data-repeat-index="1">
            <label for="s1">School</label>
            <input id="s1" name="school1" type="text" required />
          </div>
          <div class="repeat-item" data-repeat-group="edu" data-repeat-index="2">
            <label for="s2">School</label>
            <input id="s2" name="school2" type="text" />
          </div>
        </fieldset>
      </form>
    `;

    const snap = scanDocument(document, { originOverride: 'https://portal.example.org' });
    expect(snap.taskGraph.steps).toHaveLength(3);
    expect(snap.taskGraph.steps[1]?.isRepeatedGroup).toBe(true);
    expect(snap.taskGraph.steps[1]?.title).toContain('#1');
    expect(snap.taskGraph.steps[2]?.title).toContain('#2');

    expect(snap.taskGraph.counts.requiredFields).toBe(3);
    expect(snap.taskGraph.counts.completedRequired).toBe(1);
    expect(snap.taskGraph.counts.missingRequired).toBe(2);
    expect(snap.taskGraph.counts.optionalFields).toBe(1);
    expect(snap.taskGraph.nextRequiredFieldId).toBe(snap.fields[1]?.fieldId);
  });

  it('tracks explicit aria-controls dependency edges', () => {
    document.body.innerHTML = `
      <form>
        <label for="t">Type</label>
        <select id="t" name="type" aria-controls="extra">
          <option value="a" selected>A</option>
          <option value="b">B</option>
        </select>
        <div id="extra" data-visible-when="t=b">
          <label for="ex">Detail</label>
          <input id="ex" name="detail" type="text" />
        </div>
      </form>
    `;

    const snap = scanDocument(document, { originOverride: 'https://portal.example.org' });
    expect(snap.taskGraph.dependencyEdges).toHaveLength(1);
    expect(snap.taskGraph.dependencyEdges[0]?.from).toBe(snap.fields[0]?.fieldId);
    expect(snap.taskGraph.dependencyEdges[0]?.to).toBe(snap.fields[1]?.fieldId);
    expect(snap.taskGraph.dependencyEdges[0]?.source).toBe('site-provided');
  });
});
