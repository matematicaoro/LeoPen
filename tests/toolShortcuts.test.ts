import {describe, expect, it} from 'vitest';
import {shortcutAction, stepWidth} from '../src/utils/toolShortcuts';

const key = (k: string, extra: Partial<Parameters<typeof shortcutAction>[0]> = {}) =>
  shortcutAction({key: k, ctrlKey: false, metaKey: false, altKey: false, inEditable: false, ...extra});

describe('scorciatoie degli strumenti', () => {
  it('ogni lettera sceglie lo strumento giusto, anche maiuscola', () => {
    expect(key('p')).toEqual({kind: 'tool', tool: 'pen'});
    expect(key('H')).toEqual({kind: 'tool', tool: 'highlighter'});
    expect(key('e')).toEqual({kind: 'tool', tool: 'eraser'});
    expect(key('l')).toEqual({kind: 'tool', tool: 'select'});
    expect(key('r')).toEqual({kind: 'tool', tool: 'laser'});
  });

  it('le parentesi quadre cambiano lo spessore', () => {
    expect(key('[')).toEqual({kind: 'width', delta: -1});
    expect(key(']')).toEqual({kind: 'width', delta: 1});
  });

  it('con Ctrl, Cmd o Alt non succede nulla (Ctrl+P è stampa, Ctrl+E è altro)', () => {
    expect(key('p', {ctrlKey: true})).toBeNull();
    expect(key('e', {metaKey: true})).toBeNull();
    expect(key('h', {altKey: true})).toBeNull();
  });

  it('dentro un campo di testo o una finestra non cambia strumento', () => {
    expect(key('p', {inEditable: true})).toBeNull();
  });

  it('altri tasti non fanno nulla', () => {
    expect(key('x')).toBeNull();
    expect(key('Enter')).toBeNull();
  });
});

describe('passo di spessore', () => {
  const widths = [1.5, 2.5, 4, 6];
  it('sale e scende di uno', () => {
    expect(stepWidth(widths, 2.5, 1)).toBe(4);
    expect(stepWidth(widths, 4, -1)).toBe(2.5);
  });
  it('non esce dai limiti', () => {
    expect(stepWidth(widths, 6, 1)).toBe(6);
    expect(stepWidth(widths, 1.5, -1)).toBe(1.5);
  });
  it('con uno spessore fuori lista riparte dal primo', () => {
    expect(stepWidth(widths, 99, 1)).toBe(2.5);
  });
});
