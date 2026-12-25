const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/labels.js');

const L = globalThis.XFL_LABELS;

test('reads the handle from Follow labels in both languages', () => {
  for (const text of [
    'Follow @DarioAmodei',
    'Follow back @DarioAmodei',
    'Seguir a @DarioAmodei',
    'Seguir también a @DarioAmodei',
  ]) {
    assert.equal(L.followHandle(text), 'darioamodei', text);
    assert.equal(L.followingHandle(text), null, text);
  }
});

test('reads the handle from Following and Unfollow labels', () => {
  for (const text of [
    'Following @DarioAmodei',
    'Unfollow @DarioAmodei',
    'Siguiendo a @DarioAmodei',
    'Dejar de seguir a @DarioAmodei',
  ]) {
    assert.equal(L.followingHandle(text), 'darioamodei', text);
    assert.equal(L.followHandle(text), null, text);
  }
});

test('ignores pending requests and unrelated labels', () => {
  for (const text of [
    'Cancel follow request for @user',
    'Cancelar solicitud de seguimiento de @user',
    'Follow all',
    'Seguir Lista',
    '',
    null,
  ]) {
    assert.equal(L.followHandle(text), null, String(text));
    assert.equal(L.followingHandle(text), null, String(text));
  }
});

test('picks the add-to-list option and not the view-lists one', () => {
  for (const text of ['Add/remove from Lists', 'Agregar a/eliminar de Listas', 'Añadir a lista']) {
    assert.ok(L.isAddToList(text), text);
  }
  for (const text of ['View Lists', 'Ver listas', 'Mute @lists', 'Añadir a Destacados']) {
    assert.ok(!L.isAddToList(text), text);
  }
});

test('recognises the "⋯" button', () => {
  for (const text of ['More', 'More options', 'Más opciones']) assert.ok(L.isMore(text), text);
  for (const text of ['More menu items', 'Compartir', 'Mostrar más']) assert.ok(!L.isMore(text), text);
});

test('does not confuse handles that share a prefix', () => {
  assert.ok(L.mentions('Mute @dario', 'dario'));
  assert.ok(L.mentions('Block @Dario Report', 'dario'));
  assert.ok(!L.mentions('Mute @dario_2', 'dario'));
});

test('shows the notice in the language of the page, English by default', () => {
  assert.equal(L.notice('es').add, 'Añadir a lista');
  assert.equal(L.notice('es-ES').add, 'Añadir a lista');
  assert.equal(L.notice('en').add, 'Add to list');
  assert.equal(L.notice('fr').add, 'Add to list');
});
