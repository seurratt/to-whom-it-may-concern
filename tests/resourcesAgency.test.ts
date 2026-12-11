import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { calculateOperationEmotionalLabor, EMOTIONAL_LABOR_CONFIG } from '../src/state/translationAccounting.ts';
import type { TranslationSemantics } from '../src/types/os.ts';

const heavy: TranslationSemantics = {
  sourceRegister: 'a', targetRegister: 'b', assessment: '', contextualRequirement: '', intervention: '',
  interventionRequired: true, interventionSeverity: 'significant', semanticRelationship: 'substitution',
  retainedMeanings: [], unresolvedMeanings: [],
  discardedMeanings: [{ description: 'x' }, { description: 'y' }, { description: 'z' }],
  introducedMeanings: [{ description: 'w' }, { description: 'v' }, { description: 'u' }],
  emotionalLaborFactors: ['suppression_of_emotion', 'manufactured_reassurance', 'semantic_substitution'],
};

test('depletion is paced for a ~5 minute visit: maximal operations take 6+ crossings to exhaust', () => {
  const cost = calculateOperationEmotionalLabor({ semantics: heavy, semanticsStatus: 'available', unchanged: false, countsAsCompletedOperation: true });
  assert.ok(cost <= Math.round(EMOTIONAL_LABOR_CONFIG.maxCostPerOperation * EMOTIONAL_LABOR_CONFIG.depletionRate));
  assert.ok(Math.ceil(100 / cost) >= 6);
  assert.equal(calculateOperationEmotionalLabor({ semantics: heavy, semanticsStatus: 'available', unchanged: true, countsAsCompletedOperation: true }), 0);
});

test('translation prompts carry no capacity modifier and no stock-phrase substitution exists', () => {
  const service = readFileSync('server/translation/service.ts', 'utf8');
  assert.doesNotMatch(service, /capacity|low.?capacity|stock phrase/i);
});

test('refusal surfaces lead to the existing confirmation; no tone or language selector', () => {
  const menu = readFileSync('src/desktop/MenuBar.tsx', 'utf8');
  const settings = readFileSync('src/applications/TranslationSettingsApp.tsx', 'utf8');
  assert.match(menu, /Translation Enabled[\s\S]{0,40}|twimc-disable/);
  assert.match(menu, /dispatchEvent\(new Event\('twimc-disable'\)\)/);
  assert.match(settings, /role="switch"[\s\S]*twimc-disable/);
  assert.doesNotMatch(settings + menu, /<select/);
});
