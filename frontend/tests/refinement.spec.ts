import {test,expect} from '@playwright/test';
import {arithmetic} from '../src/tools/numeric/arithmetic';
import {encodeFloat,decodeFloat,floatPresets} from '../src/tools/numeric/floatingPoint';
import {complementSteps} from '../src/tools/numeric/complement';
import {shift} from '../src/tools/numeric/shift';
test('numeric engine: exact arithmetic, snapshots and IEEE 754',()=>{
 expect(arithmetic(42n,15n,32,'unsigned','add',true).exact).toBe(57n);
 expect(arithmetic(42n,15n,32,'unsigned','subtract',true).exact).toBe(27n);
 expect(arithmetic(42n,15n,32,'unsigned','multiply',true).exact).toBe(630n);
 expect(encodeFloat('5.5',floatPresets.binary32).hex).toBe('40B00000');
 expect(decodeFloat(0x40b00000n,floatPresets.binary32).text).toBe('5.5');
 const trace=complementSteps(1n,8,true);trace.slice(1).forEach((s,i)=>expect(s.before).toBe(trace[i].bits));
 const rotated=shift(129n,8,1024,'ROL',false);expect(rotated.raw).toBe(129n);expect(rotated.steps).toHaveLength(1024);
});
test('Vietnamese IDE: palette, true execution controls and numeric playback',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.locator('.state-badge')).toHaveText('ready',{timeout:30000});
 const style=await page.evaluate(()=>({bg:getComputedStyle(document.documentElement).getPropertyValue('--background').trim(),font:getComputedStyle(document.body).fontFamily}));
 expect(style.bg).toBe('#000002');expect(style.font).toContain('Lora');
 await page.getByRole('button',{name:'Đổi giao diện sáng/tối',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 expect(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--background').trim())).toBe('#ece6dc');
 await page.getByLabel('Chế độ thực thi',{exact:true}).selectOption('step');
 await page.getByRole('button',{name:'Phát',exact:true}).click();await expect(page.locator('.exec-count').first()).toContainText('1 lệnh');
 await page.getByRole('button',{name:'Bước trước',exact:true}).click();await expect(page.locator('.exec-count').first()).toContainText('0 lệnh');
 await page.getByLabel('Tốc độ phát',{exact:true}).selectOption('4');
 await page.getByRole('button',{name:'Chạy đến điểm dừng',exact:true}).click();await expect(page.locator('.state-badge')).toHaveText('finished',{timeout:30000});
 await page.screenshot({path:'test-results/refined-assembly-light.png'});
 await page.getByRole('button',{name:'Công cụ nhị phân',exact:true}).click();await page.getByRole('button',{name:'Hệ cơ số và bit',exact:true}).click();
 await expect(page.locator('.number-execution')).toBeVisible();
 for(const [op,expected] of [['add','111001'],['subtract','11011'],['multiply','1001110110']]){
  await page.getByLabel('Phép toán từng bước').selectOption(op);await expect(page.locator('.number-result output')).toContainText(expected);
 }
 await page.getByLabel('Phép toán từng bước').selectOption('encode');await expect(page.locator('.number-result output')).toContainText('40B00000');
 await page.getByRole('button',{name:'Bước tính tiếp',exact:true}).click();const snapshot=await page.locator('.number-snapshot').innerText();
 await page.getByRole('button',{name:'Bước tính tiếp',exact:true}).click();await page.getByRole('button',{name:'Bước tính trước',exact:true}).click();expect(await page.locator('.number-snapshot').innerText()).toBe(snapshot);
 await page.getByLabel('Tốc độ mô phỏng').selectOption('4');await page.getByRole('button',{name:'Phát mô phỏng',exact:true}).click();await page.waitForTimeout(200);await page.getByRole('button',{name:'Dừng mô phỏng',exact:true}).click();
 await page.getByRole('button',{name:'Đổi giao diện sáng/tối',exact:true}).click();await page.screenshot({path:'test-results/refined-assembly-dark.png'});
 await page.setViewportSize({width:375,height:812});await page.emulateMedia({reducedMotion:'reduce'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/refined-assembly-mobile.png'});
 const timing=await page.evaluate(async()=>{let previous=performance.now();const frames:number[]=[];for(let i=0;i<65;i++)await new Promise<void>(resolve=>requestAnimationFrame(now=>{if(i>5)frames.push(now-previous);previous=now;resolve()}));frames.sort((a,b)=>a-b);return {mean:frames.reduce((a,b)=>a+b,0)/frames.length,p95:frames[Math.floor(frames.length*.95)]}});console.log('Frame timing (ms)',timing);
 expect(errors).toEqual([]);
});
