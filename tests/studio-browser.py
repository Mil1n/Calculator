"""Optional integrated Math Studio check against a locally served calculator."""
from playwright.sync_api import sync_playwright,expect
import os
import shutil
import sys
URL = sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4173/"

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for size in (1366,390,320):
  ctx=b.new_context(viewport={'width':size,'height':900},accept_downloads=True)
  p=ctx.new_page();p.set_default_timeout(5000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(URL);expect(p.locator('#offline')).to_be_visible(timeout=12000)
  p.locator('#expr').fill('15% от 320 + √144');p.locator('#expr').press('Enter');expect(p.locator('#result')).to_have_text('60')
  p.locator('nav a[href="#notebook"]').click();p.locator('#loadExample').click();expect(p.locator('.line output').last).to_have_text('3 825')
  p.locator('nav a[href="#studio"]').click()
  def tab(key): 
   p.locator('#studio-tab-'+key).click();panel=p.locator('#studio-panel-'+key);expect(panel).to_be_visible();return panel
  def layout():
   assert p.evaluate('document.body.scrollWidth <= innerWidth+1'),(size,p.evaluate('document.body.scrollWidth'),p.evaluate('innerWidth'))
  m=tab('math');m.get_by_role('button',name='Вычислить матрицу').click();expect(m.locator('.studio-result').first).to_contain_text('x1 ≈ 2');expect(m.locator('.studio-result').first).to_contain_text('x2 ≈ 1')
  m.get_by_role('button',name='Вычислить комплексное число').click();expect(m.locator('.studio-result').nth(1)).to_contain_text('4 + 2i')
  calc=m.locator('form').nth(2);calc.locator('select').select_option('poly-derivative');calc.get_by_role('button',name='Вычислить').click();expect(m.locator('.studio-result').nth(2)).to_contain_text('2')
  layout()
  g=tab('graph');g.get_by_role('button',name='Построить').click();expect(g.get_by_role('img',name='Графики функций')).to_be_visible();g.locator('input[aria-label="Функция 1"]').fill('x^2');g.locator('input[aria-label="Функция 2"]').fill('2*x');g.get_by_role('button',name='Построить').click();layout()
  e=tab('engineering');expect(e.get_by_text('Программист',exact=True)).to_be_visible();e.get_by_role('button',name='Выполнить').click();expect(e.locator('pre').first).to_contain_text('255')
  e.get_by_role('button',name='Рассчитать',exact=True).first.click();expect(e.locator('pre').nth(1)).to_contain_text('220');layout()
  s=tab('stats');s.get_by_role('button',name='Пример',exact=True).click();s.get_by_role('button',name='Рассчитать',exact=True).click();expect(s.get_by_text('Числовая сводка',exact=True)).to_be_visible();expect(s.get_by_text('Корреляция Пирсона:',exact=False)).to_be_visible();layout()
  w=tab('workbooks');w.get_by_role('button',name='Добавить пример').click();expect(w.locator('.wb-rows')).to_contain_text('3 825');layout()
  w.get_by_role('button',name='＋ Тетрадь').click();expect(w.locator('.wb-toolbar select option')).to_have_count(2)
  assert p.evaluate("JSON.parse(localStorage.getItem('mil1n-math-studio-records-v1')).length")>=4
  p.locator('nav a[href="#notebook"]').click();expect(p.locator('.line output').last).to_have_text('3 825');layout()
  # Cached offline reload, old notebook and new workbooks remain isolated.
  ctx.set_offline(True);p.goto(URL+'#studio');p.reload();expect(p.locator('#studio-tab-math')).to_be_visible()
  w=tab('workbooks');expect(w.locator('.wb-toolbar select option')).to_have_count(2);layout()
  assert not errors,errors
  ctx.close();print('PASS Math Studio integrated: ',size,flush=True)
 b.close()
