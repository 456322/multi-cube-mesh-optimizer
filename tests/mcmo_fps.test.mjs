import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../mcmo_src/vbo/fps.js', import.meta.url), 'utf8');
const FrameRateMeter = vm.runInNewContext(source + '\nFrameRateMeter');

test('skipped preview loops count neither as draws nor thread stalls', () => {
    const meter = new FrameRateMeter();
    for (let i = 0; i < 50; i++) meter.frame(i * 10, i === 0 || i === 30);
    const idle = meter.frame(500);
    assert.equal(idle.frames, 2);
    assert.equal(idle.fps, 4);
    assert.equal(idle.longestFrameMs, 300);
    assert.equal(idle.recentStallMs, 0);
    meter.frame(540, false);
    meter.frame(900, false);
    const stalled = meter.frame(910);
    assert.equal(stalled.frames, 1);
    assert.equal(stalled.elapsedMs, 410);
    assert.equal(stalled.recentStallMs, 360);
});

test('uses actual elapsed time and counts intervals, not timestamps', () => {
    const meter = new FrameRateMeter();
    for (let i = 0; i < 30; i++) assert.equal(meter.frame(15 + i * 17), undefined);
    const sample = meter.frame(525);
    assert.equal(sample.frames, 30);
    assert.equal(sample.elapsedMs, 510);
    assert.equal(sample.fps, 30000 / 510);
    assert.equal(sample.longestFrameMs, 17);
    assert.equal(sample.recentStallMs, 0);
});

test('uncapped rendering counts distinct frames even when timestamps coincide', () => {
    const meter = new FrameRateMeter();
    for (let i = 0; i < 1650; i++) meter.frame(Math.floor(i * 500 / 1650));
    assert.equal(meter.frame(500).fps, 3300);
    for (let i = 1; i <= 80; i++) meter.frame(500 + i * 6.25);
    assert.equal(meter.sample.fps, 160);
});

test('a blocking task contributes exactly once and the next interval starts at recovery', () => {
    const meter = new FrameRateMeter();
    for (let i = 0; i <= 25; i++) meter.frame(i * 10);
    const paused = meter.frame(1500);
    assert.equal(paused.fps, 26 * 1000 / 1500);
    assert.equal(paused.longestFrameMs, 1250);
    assert.equal(paused.recentStallMs, 1250);
    for (let i = 1; i <= 25; i++) meter.frame(1500 + i * 10);
    assert.equal(meter.sample.fps, 100);
    assert.equal(meter.sample.elapsedMs, 250);
    assert.equal(meter.sample.recentStallMs, 1250);
    for (let i = 1; i <= 300; i++) meter.frame(1750 + i * 10);
    assert.equal(meter.sample.fps, 100);
    assert.equal(meter.sample.recentStallMs, 0);
});

test('sustained slow frames are not discarded, and a background reset drops stale history', () => {
    const meter = new FrameRateMeter();
    meter.frame(0);
    assert.equal(meter.frame(250).fps, 4);
    assert.equal(meter.frame(1250).fps, 1);
    assert.equal(meter.frame(3250).fps, .5);
    meter.reset();
    assert.equal(meter.sample, null);
    for (let i = 0; i <= 50; i++) meter.frame(99000 + i * 10);
    assert.equal(meter.sample.fps, 100);
    assert.equal(meter.sample.recentStallMs, 0);
    meter.frame(0);
    assert.equal(meter.sample, null);
});
