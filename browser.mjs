import {chromium,devices} from 'playwright-core'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
export const iphone={...devices['iPhone 14'], userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Mobile/15E148 Safari/604.1",deviceScaleFactor:2}
export async function withBrowser(fn){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-automation']})
 let profile
 try{
  const cdp=await browser.newBrowserCDPSession()
  const {arguments:args}=await cdp.send('Browser.getBrowserCommandLine')
  const flags=args.filter(a=>['--use-mock-keychain','--no-first-run','--no-default-browser-check'].includes(a)||a.startsWith('--user-data-dir='))
  profile=flags.find(a=>a.startsWith('--user-data-dir=')).split('=')[1]
  console.log('Chrome',flags)
  await cdp.detach()
  return await fn(browser)
 } finally{
  await browser.close()
  if (profile) console.log('Profile removed',!fs.existsSync(profile))
 }
}
