import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FARMER_QUIZ_QUESTIONS,
  FARMER_TUTORIAL_STEPS,
  computeQuizScore,
  evaluateFarmerHoeingState,
  isTutorialLocation,
} from './farmerTutorialKinematics';

test('farmer hoeing state progresses accurately across phases', () => {
  const ready = evaluateFarmerHoeingState(0.0);
  assert.equal(ready.phase, 'persiapan');
  assert.equal(ready.cycleNumber, 1);

  const lift = evaluateFarmerHoeingState(0.95);
  assert.equal(lift.phase, 'angkat');
  assert.ok(lift.shoulderRx < -2.0, 'shoulder must raise high during lift phase');
  assert.ok(lift.torsoRx < 0, 'torso straightens slightly during lift');

  const strike = evaluateFarmerHoeingState(1.48);
  assert.equal(strike.phase, 'hantam');
  assert.ok(strike.torsoRx > 0.5, 'torso bends forward sharply on strike');
  assert.equal(strike.activeSfx?.kind, 'impact');

  const pull = evaluateFarmerHoeingState(1.88);
  assert.equal(pull.phase, 'tarik');

  const rest = evaluateFarmerHoeingState(8.1);
  assert.equal(rest.phase, 'istirahat');
  assert.equal(rest.cycleNumber, 0);
  assert.equal(rest.activeSfx?.kind, 'ding');
});

test('mound grows incrementally across all 3 hoeing cycles', () => {
  const before = evaluateFarmerHoeingState(0.5);
  const after1 = evaluateFarmerHoeingState(1.65);
  const after2 = evaluateFarmerHoeingState(4.15);
  const after3 = evaluateFarmerHoeingState(6.65);

  assert.ok(after1.moundScaleX > before.moundScaleX);
  assert.ok(after2.moundScaleX > after1.moundScaleX);
  assert.ok(after3.moundScaleX > after2.moundScaleX);
});

test('mud clods only appear during active splash windows', () => {
  const idle = evaluateFarmerHoeingState(0.5);
  assert.equal(idle.clod1.visible, false);
  assert.equal(idle.clod2.visible, false);

  const splash1 = evaluateFarmerHoeingState(1.72);
  assert.equal(splash1.clod1.visible, true);
  assert.equal(splash1.clod2.visible, true);
  assert.ok(splash1.clod1.y > 0.4, 'clod should arc high above ground at peak');

  const betweenCycles = evaluateFarmerHoeingState(3.0);
  assert.equal(betweenCycles.clod1.visible, false);
});

test('parameter sliders scale torso bend and shoulder swing safely', () => {
  const normal = evaluateFarmerHoeingState(1.48, { bendScale: 1, swingScale: 1 });
  const deepBend = evaluateFarmerHoeingState(1.48, { bendScale: 1.25, swingScale: 1.25 });
  assert.ok(deepBend.torsoRx > normal.torsoRx);

  const liftNormal = evaluateFarmerHoeingState(0.95, { swingScale: 1 });
  const liftHigh = evaluateFarmerHoeingState(0.95, { swingScale: 1.25 });
  assert.ok(liftHigh.shoulderRx < liftNormal.shoulderRx);
});

test('curriculum steps and quiz scoring are complete and deterministic', () => {
  assert.equal(FARMER_TUTORIAL_STEPS.length, 6);
  assert.equal(FARMER_QUIZ_QUESTIONS.length, 3);

  const answers: Record<string, number> = {
    [FARMER_QUIZ_QUESTIONS[0].id]: FARMER_QUIZ_QUESTIONS[0].correctIndex,
    [FARMER_QUIZ_QUESTIONS[1].id]: FARMER_QUIZ_QUESTIONS[1].correctIndex,
    [FARMER_QUIZ_QUESTIONS[2].id]: 2, // wrong answer
  };
  const score = computeQuizScore(answers);
  assert.equal(score.answeredCount, 3);
  assert.equal(score.correctCount, 2);
  assert.equal(score.totalCount, 3);
});

test('route detection recognizes dedicated tutorial URLs', () => {
  assert.equal(isTutorialLocation('/tutorial-petani-sawah', '', ''), true);
  assert.equal(isTutorialLocation('/tutorial-petani-sawah/', '', ''), true);
  assert.equal(isTutorialLocation('/', '?page=tutorial-petani-sawah', ''), true);
  assert.equal(isTutorialLocation('/', '', '#tutorial-petani-sawah'), true);
  assert.equal(isTutorialLocation('/', '', ''), false);
});
