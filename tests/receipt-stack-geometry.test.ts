import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Vector3 } from 'three';
import { createPaperCamera } from '../src/shared/ui/PaperTurn/camera';
const animations = [{ id: 'reference' }, { id: 'left' }, { id: 'fan' }, { id: 'roll' }] as const;
import { bringToFront, planReceiptSelection, planStackTurns, writeRestPose, writeStackPose, writeStackPoint, type StackPose } from '../src/shared/ui/PaperTurn/stackGeometry';
import { PAPER_DEPTH_Y, TAB_RAIL_HEIGHT, receiptTabLayout } from '../src/shared/ui/PaperTurn/stackLayout';

const pose = (): StackPose => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, bend: 0 });

test('one receipt selection makes one physical transfer regardless of stack depth', () => {
  let order = Array.from({ length: 30 }, (_, index) => index);
  for (const target of [...order].reverse()) {
    const turn = planReceiptSelection(order, target);
    if (target === order[0]) { assert.equal(turn, null); continue; }
    assert.ok(turn);
    assert.equal(turn.nextOrder[0], target);
    assert.deepEqual([...turn.nextOrder].sort((a, b) => a - b), Array.from({ length: 30 }, (_, index) => index));
    assert.deepEqual(turn.order.filter(index => index !== turn.moving), turn.nextOrder.filter(index => index !== turn.moving));
    assert.equal(turn.moving, turn.incoming ? target : order[0]);
    assert.equal(planReceiptSelection(turn.nextOrder, target), null, 'Repeated selection must not replay the gesture');
    for (const index of order) {
      const end = pose(), rest = pose();
      writeStackPose(end, turn, index, 420, 660, 1, 'reference', turn.incoming ? -1 : 1);
      writeRestPose(rest, turn.nextOrder.indexOf(index));
      assert.deepEqual(end, rest);
    }
    order = turn.nextOrder;
  }
});

test('receipt spines shrink to fit, keep compact gaps and scroll below their readable minimum', () => {
  let previousHeight = Infinity;
  for (let count = 2; count <= 30; count++) {
    const { height, step, maxScroll } = receiptTabLayout(count);
    assert.ok(height <= previousHeight && height >= 56 && height <= 136);
    assert.equal(step - height, 8);
    assert.ok(step - height - 3 * PAPER_DEPTH_Y >= 2, 'Stack offsets must not make neighboring spines overlap');
    const extent = (count - 1) * step + height + 3 * PAPER_DEPTH_Y;
    assert.ok(extent - maxScroll <= TAB_RAIL_HEIGHT);
    if (count <= 8) assert.equal(maxScroll, 0);
    if (count >= 9) assert.ok(maxScroll > 0);
    previousHeight = height;
  }
  assert.ok(receiptTabLayout(8).height < receiptTabLayout(3).height);
});

test('all resting receipts project to identical dimensions at every depth', () => {
  const width = 420, height = 660;
  const camera = createPaperCamera(588, 740);
  const projectedSizes = Array.from({ length: 10 }, (_, rank) => {
    const rest = pose(); writeRestPose(rest, rank);
    const corners = [[-width / 2, -height / 2], [width / 2, height / 2]].map(([x, y]) =>
      new Vector3(x + rest.x, y + rest.y, rest.z).project(camera));
    assert.equal(rest.rz, 0, 'Stack depth must not tilt the resting paper');
    assert.equal(rest.scale, 1);
    return { width: (corners[1].x - corners[0].x) * 588 / 2, height: (corners[1].y - corners[0].y) * 740 / 2 };
  });
  for (const size of projectedSizes) {
    assert.ok(Math.abs(size.width - width) < 0.0001);
    assert.ok(Math.abs(size.height - height) < 0.0001);
  }
});

test('the chosen side-loop gesture never scales any of the receipts', () => {
  const [turn] = planStackTurns([0, 1, 2], 1, 1);
  for (let step = 0; step <= 20; step++) for (const index of turn.order) {
    const current = pose();
    writeStackPose(current, turn, index, 420, 660, step / 20, 'reference', 1);
    assert.equal(current.scale, 1);
  }
});

test('long projects preserve every receipt through forward and reverse selection', () => {
  const initial = Array.from({ length: 10 }, (_, index) => index);
  for (const target of initial) for (const direction of [-1, 1]) {
    const turns = planStackTurns(initial, target, direction);
    const final = turns.at(-1)?.nextOrder ?? initial;
    assert.equal(final[0], target);
    assert.deepEqual([...final].sort((a, b) => a - b), initial);
    for (const turn of turns) {
      assert.equal(turn.moving, direction > 0 ? turn.order[0] : turn.order.at(-1));
    }
  }
  const fourth = pose(), tenth = pose();
  writeRestPose(fourth, 3); writeRestPose(tenth, 9);
  assert.equal(tenth.x, fourth.x, 'Long stacks keep the same compact horizontal footprint');
  assert.equal(tenth.y, fourth.y);
  assert.ok(tenth.z < fourth.z, 'Separate depths prevent coincident paper meshes');
});

test('a forward turn sends the same top receipt to the bottom and advances both lower receipts', () => {
  const [turn] = planStackTurns([0, 1, 2], 1, 1);
  assert.equal(turn.moving, 0);
  assert.equal(turn.incoming, false);
  assert.deepEqual(turn.nextOrder, [1, 2, 0]);
  for (const index of turn.order) {
    const start = pose(), middle = pose(), end = pose(), rest = pose();
    writeStackPose(start, turn, index, 420, 500, 0, 'reference', 1);
    writeStackPose(middle, turn, index, 420, 500, 0.5, 'reference', 1);
    writeStackPose(end, turn, index, 420, 500, 1, 'reference', 1);
    writeRestPose(rest, turn.nextOrder.indexOf(index));
    assert.deepEqual(end, rest);
    assert.notDeepEqual(start, middle, `receipt ${index} must participate`);
    assert.notDeepEqual(start, end);
  }
});

test('backwards is a bottom-to-top physical turn and restores the stack order', () => {
  const [turn] = planStackTurns([1, 2, 0], 0, -1);
  assert.equal(turn.moving, 0);
  assert.equal(turn.incoming, true);
  assert.deepEqual(turn.nextOrder, [0, 1, 2]);
});

test('comparison previews opened on any receipt keep the same circular order and turn count', () => {
  for (const index of [0, 1, 2]) {
    const order = bringToFront([0, 1, 2], index);
    const turns = planStackTurns(order, (index + 1) % 3, 1);
    assert.equal(order[0], index);
    assert.equal(turns.length, 1);
    assert.deepEqual(turns[0].nextOrder, bringToFront([0, 1, 2], (index + 1) % 3));
  }
});

test('every variant joins the next turn at the same full-size resting pose without a visual jump', () => {
  for (const { id } of animations) for (const direction of [-1, 1]) {
    const turns = planStackTurns([0, 1, 2], 0, direction, true);
    for (let step = 0; step < turns.length - 1; step++) for (const index of [0, 1, 2]) {
      const end = pose(), start = pose(), nearEnd = pose();
      writeStackPose(end, turns[step], index, 420, 500, 1, id, direction);
      writeStackPose(start, turns[step + 1], index, 420, 500, 0, id, direction);
      writeStackPose(nearEnd, turns[step], index, 420, 500, 0.9999, id, direction);
      assert.deepEqual(end, start);
      assert.equal(end.scale, 1);
      assert.equal(end.bend, 0);
      assert.ok(Math.hypot(end.x - nearEnd.x, end.y - nearEnd.y, end.z - nearEnd.z) < 1);
    }
  }
});

test('selecting a buried receipt uses consecutive turns without losing or replacing leaves', () => {
  for (const direction of [-1, 1]) for (const target of [0, 1, 2]) {
    const turns = planStackTurns([0, 1, 2], target, direction);
    assert.ok(turns.length <= 2);
    let order = [0, 1, 2];
    for (const turn of turns) {
      assert.deepEqual(turn.order, order);
      assert.deepEqual([...turn.nextOrder].sort(), [0, 1, 2]);
      const rest = order.filter(index => index !== turn.moving);
      assert.deepEqual(turn.nextOrder.filter(index => index !== turn.moving), rest);
      order = turn.nextOrder;
    }
    assert.equal(order[0], target);
  }
});

test('full circle visits every receipt once and returns to the exact initial arrangement', () => {
  const turns = planStackTurns([2, 0, 1], 2, 1, true);
  assert.equal(turns.length, 3);
  assert.deepEqual(turns.map(turn => turn.moving), [2, 0, 1]);
  assert.deepEqual(turns[2].nextOrder, [2, 0, 1]);
  assert.deepEqual(planStackTurns([2, 0, 1], 2, 1), []);
});

test('the outgoing receipt visibly travels outside and crosses from in front to behind the pile', () => {
  const [turn] = planStackTurns([0, 1, 2], 1, 1);
  for (const { id } of animations) {
    const front = pose(), side = pose(), back = pose();
    writeStackPose(front, turn, 0, 420, 500, 0.25, id, 1);
    writeStackPose(side, turn, 0, 420, 500, 0.5, id, 1);
    writeStackPose(back, turn, 0, 420, 500, 0.75, id, 1);
    assert.ok(front.z > 150, id);
    if (id === 'roll') {
      assert.ok(side.y < -220, id);
      assert.ok(side.rx > 1.3, id);
      assert.ok(Math.abs(side.x) < 40, id);
    } else {
      assert.ok(id === 'left' ? side.x < -210 : side.x > (id === 'fan' ? 190 : 210), id);
      assert.ok(Math.abs(side.ry) > 1.3, id);
    }
    assert.ok(back.z < -150, id);
  }
});

test('the three full-sized leaves fit a compact, fixed preview throughout every gesture', () => {
  const local = { x: 0, y: 0, z: 0 }, transform = pose();
  const vertex = new Vector3(), rotation = new Euler(0, 0, 0, 'ZYX');
  for (const width of [160, 260, 420]) for (const { id } of animations) for (const direction of [-1, 1]) {
    const [turn] = planStackTurns([0, 1, 2], direction > 0 ? 1 : 2, direction);
    for (let step = 0; step <= 30; step++) for (const index of turn.order) {
      writeStackPose(transform, turn, index, width, 500, step / 30, id, direction);
      rotation.set(transform.rx, transform.ry, transform.rz, 'ZYX');
      for (let row = 0; row <= 4; row++) for (let col = 0; col <= 4; col++) {
        writeStackPoint(local, col / 4, row / 4, width, 500, transform.bend, id === 'roll');
        vertex.set(local.x, local.y, local.z).multiplyScalar(transform.scale).applyEuler(rotation);
        vertex.x += transform.x; vertex.y += transform.y; vertex.z += transform.z;
        assert.ok(Number.isFinite(vertex.x + vertex.y + vertex.z));
        const horizontalLimit = width / 2 + Math.max(42, width * 0.2);
        assert.ok(Math.abs(vertex.x) < horizontalLimit, `${id}: horizontal overflow at ${width}px`);
        assert.ok(Math.abs(vertex.y) < 290, `${id}: vertical overflow at ${width}px`);
      }
    }
  }
});

test('the options have visibly different paths and the fan opens both lower leaves', () => {
  const [turn] = planStackTurns([0, 1, 2], 1, 1);
  const right = pose(), left = pose(), below = pose(), middleFan = pose(), bottomFan = pose();
  writeStackPose(right, turn, 0, 420, 500, 0.5, 'reference', 1);
  writeStackPose(left, turn, 0, 420, 500, 0.5, 'left', 1);
  writeStackPose(below, turn, 0, 420, 500, 0.5, 'roll', 1);
  writeStackPose(middleFan, turn, 1, 420, 500, 0.5, 'fan', 1);
  writeStackPose(bottomFan, turn, 2, 420, 500, 0.5, 'fan', 1);
  assert.ok(right.x - left.x > 400, 'opposite edges must be obvious');
  assert.ok(right.y - below.y > 200, 'the lower-edge turn must travel vertically');
  assert.ok(Math.abs(below.rx - right.rx) > 1, 'the lower-edge turn must use the other rotation axis');
  assert.ok(middleFan.y - bottomFan.y >= 40, 'both underlying sheets must open');
  assert.ok(Math.abs(middleFan.rz - bottomFan.rz) > 0.15, 'the fan must show different angles');
  assert.ok(middleFan.scale < 0.9 && bottomFan.scale < 0.9);
});
