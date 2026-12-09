import test from 'node:test';
import assert from 'node:assert/strict';
import {isSearch, cleanQuery, language, resultsUrl, searchTarget, hasEngineSearch, suggestUrl, safeUrl, parseSuggestions, highlightParts, MAX_SUGGESTIONS} from '../dist/widgets/search-data.js';

test('search: data is an empty object and the query is tidied', () => {
  assert.equal(isSearch({}), true);assert.equal(isSearch(null), false);assert.equal(isSearch([]), false);
  assert.equal(cleanQuery('  погода\n в   Москве '), 'погода в Москве');
  assert.equal(cleanQuery('x'.repeat(500)).length, 200);
});
test('search: language comes from the browser locale', () => {
  assert.equal(language('ru-RU'), 'ru');assert.equal(language('en_US'), 'en');assert.equal(language(''), 'ru');assert.equal(language('??'), 'ru');
});
test('search: results and suggest addresses are encoded', () => {
  assert.equal(resultsUrl(' кофе & чай '), 'https://www.google.com/search?q=%D0%BA%D0%BE%D1%84%D0%B5+%26+%D1%87%D0%B0%D0%B9');
  const plain = new URL(suggestUrl('a b', {locale:'en'}));
  assert.equal(plain.host, 'suggestqueries.google.com');
  assert.equal(plain.searchParams.get('q'), 'a b');assert.equal(plain.searchParams.get('client'), 'chrome');
  assert.equal(plain.searchParams.get('oe'), 'utf-8');assert.equal(plain.searchParams.has('callback'), false);
  assert.equal(new URL(suggestUrl('a', {callback:'cb1'})).searchParams.get('callback'), 'cb1');
});
test('search: only web addresses open from a hint', () => {
  assert.equal(safeUrl('youtube.com'), 'https://youtube.com/');
  assert.equal(safeUrl('http://example.org/a'), 'http://example.org/a');
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('data:text/html,x'), null);
});
test('search: Google answers are parsed, typed text and repeats are dropped', () => {
  const answer = ['пог', ['пог', 'погода', 'Погода', 'погода москва', 'https://www.gismeteo.ru/', 'javascript:alert(1)', 42], ['', '', '', '', 'Гисметео', ''],
    [], {'google:suggesttype':['QUERY', 'QUERY', 'QUERY', 'QUERY', 'NAVIGATION', 'NAVIGATION', 'QUERY']}];
  assert.deepEqual(parseSuggestions(answer, 'пог'), [
    {text:'погода'}, {text:'погода москва'}, {text:'gismeteo.ru', url:'https://www.gismeteo.ru/', title:'Гисметео'}]);
  assert.deepEqual(parseSuggestions(['q', ['a', 'b']], 'q'), [{text:'a'}, {text:'b'}]);
  assert.deepEqual(parseSuggestions({}, 'q'), []);assert.deepEqual(parseSuggestions(null), []);
  const many = ['q', Array.from({length:20}, (_, i) => 'q' + i)];
  assert.equal(parseSuggestions(many, 'q').length, MAX_SUGGESTIONS);
});
test('search: the completed part of a hint is marked like in Chrome', () => {
  assert.deepEqual(highlightParts('погода москва', 'Пог'), [{text:'пог', typed:true}, {text:'ода москва', typed:false}]);
  assert.deepEqual(highlightParts('москва погода', 'пог'), [{text:'москва погода', typed:false}]);
  assert.deepEqual(highlightParts('пог', 'пог'), [{text:'пог', typed:true}]);
});
test('search: the extension uses Chrome’s default engine, elsewhere Google', () => {
  assert.equal(hasEngineSearch({search:{query(){}}}), true);
  assert.equal(hasEngineSearch({runtime:{}}), false);assert.equal(hasEngineSearch(undefined), false);
  assert.deepEqual(searchTarget('  кофе  ', {engine:true}), {engine:true, text:'кофе', disposition:'CURRENT_TAB'});
  assert.deepEqual(searchTarget('кофе', {engine:true, background:true}), {engine:true, text:'кофе', disposition:'NEW_TAB'});
  assert.deepEqual(searchTarget('a b', {engine:false}), {engine:false, url:'https://www.google.com/search?q=a+b'});
  assert.equal(searchTarget('x').engine, false); // no chrome.search in node
});
