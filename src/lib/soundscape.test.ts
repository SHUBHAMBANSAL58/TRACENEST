import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCueNotes, isSoundscapeEnabled } from './soundscape';

test('soundscape is strictly muted by default in headless/server environment', () => {
  assert.equal(isSoundscapeEnabled(), false);
});

test('soundscape cue synthesizer generates bounded subtle envelopes for every cue', () => {
  const cues = ['click', 'navigate', 'theme', 'alert', 'success', 'open'] as const;
  for (const cue of cues) {
    const notes = computeCueNotes(cue);
    assert.ok(notes.length >= 1, `Expected notes for ${cue}`);
    for (const note of notes) {
      assert.ok(note.freq >= 200 && note.freq <= 2000);
      assert.ok(note.gain > 0 && note.gain <= 0.04);
      assert.ok(note.duration > 0 && note.duration <= 0.3);
    }
  }
});
