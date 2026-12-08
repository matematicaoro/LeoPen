import {expect, test} from '@playwright/test';
import {openApp} from './helpers';

test('una seconda scheda non parte e può prendere il controllo', async ({context}) => {
  const first = await context.newPage();
  await openApp(first);

  const second = await context.newPage();
  await second.goto('./');
  await expect(second.getByRole('heading', {name: /già aperto/})).toBeVisible();
  await expect(second.getByRole('button', {name: 'Apri progetto .leopen'})).toHaveCount(0);

  await second.getByRole('button', {name: 'Usa questa scheda'}).click();
  await expect(second.getByRole('button', {name: 'Apri progetto .leopen'})).toBeVisible();
  await expect(first.getByRole('heading', {name: /ha preso il controllo/})).toBeVisible();
});

test('chiusa la prima scheda, la seconda può riprovare', async ({context}) => {
  const first = await context.newPage();
  await openApp(first);
  const second = await context.newPage();
  await second.goto('./');
  await expect(second.getByRole('heading', {name: /già aperto/})).toBeVisible();

  await first.close();
  await second.getByRole('button', {name: 'Riprova'}).click();
  await expect(second.getByRole('button', {name: 'Apri progetto .leopen'})).toBeVisible();
});
