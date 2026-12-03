// Visual regression of the real Angular view with an isolated, simulated session.
// No microphone, camera, LiveKit room, or application data is used.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const origin = process.env.AVATAR_TEST_URL || 'http://localhost:4200';
const output = path.resolve(__dirname, '../../evidencias/avatar-encuadre');
const sizes = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'iphone-16-pro', width: 402, height: 874, mobile: true },
  { name: 'iphone-16-pro-browser-bars', width: 402, height: 720, mobile: true },
  { name: 'small-phone', width: 320, height: 650, mobile: true },
  { name: 'iphone-16-pro-landscape', width: 874, height: 402, mobile: true }
];

(async () => {
  const options = new chrome.Options().addArguments('--headless=new', '--window-size=1440,900');
  const driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
  try {
    await fs.mkdir(output, { recursive: true });
    const cdp = await driver.createCDPConnection('page');
    await driver.onIntercept(cdp, {
      urlToIntercept: 'http://localhost:3000/cliente/sesion',
      status: 200,
      headers: [
        { name: 'Content-Type', value: 'application/json' },
        { name: 'Access-Control-Allow-Origin', value: origin },
        { name: 'Access-Control-Allow-Headers', value: 'authorization, content-type' },
        { name: 'Access-Control-Allow-Methods', value: 'GET, OPTIONS' }
      ],
      body: Buffer.from(JSON.stringify({ valid: true })).toString('base64')
    }, () => {});
    await driver.get(origin + '/dni-login');
    await driver.executeScript(() => {
      localStorage.setItem('chat_session_id', 'avatar-layout-test');
      localStorage.setItem('nombre_cliente', 'Prueba de interfaz');
      localStorage.setItem('chat_mode', 'voz');
    });
    await driver.get(origin + '/chat');
    await driver.wait(until.elementLocated(By.css('app-chat .mara-avatar-live')), 20000);
    await driver.executeAsyncScript(done => document.fonts.ready.then(done));

    const results = [];
    for (const size of sizes) {
      await driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
        width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.mobile
      });
      let reference;
      for (const state of ['idle', 'connecting', 'listening', 'speaking', 'muted', 'video-resize']) {
        await driver.executeScript(state => {
          const element = document.querySelector('app-chat');
          const component = ng.getComponent(element);
          component.isMaraAvatarConnecting = state === 'connecting';
          component.isMaraAvatarActive = !['idle', 'connecting'].includes(state);
          component.isMaraSpeaking = state === 'speaking';
          component.isMaraListening = ['listening', 'video-resize'].includes(state);
          component.isMaraMicrophoneMuted = state === 'muted';
          component.hasMaraVideo = component.isMaraAvatarActive;
          ng.applyChanges(component);
          // A decoded square image at different resolutions reproduces the
          // stream's intrinsic sizing without contacting the avatar provider.
          const video = document.querySelector('.mara-avatar-live');
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = state === 'video-resize' ? 1024 : 256;
          canvas.getContext('2d').drawImage(document.querySelector('.mara-avatar-base'), 0, 0, canvas.width, canvas.height);
          video.srcObject?.getTracks().forEach(track => track.stop());
          video.srcObject = canvas.captureStream(1);
          video.play().catch(() => {});
          document.querySelector('.chat-layout').scrollTop = 0;
        }, state);
        await driver.executeAsyncScript(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const measurement = await driver.executeScript(() => {
          const rect = selector => {
            const r = document.querySelector(selector).getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
          };
          const video = document.querySelector('.mara-avatar-live');
          return {
            frame: rect('.mara-avatar-box'),
            video: rect('.mara-avatar-live'),
            controls: rect('.mara-call-actions'),
            status: rect('.mara-status'),
            horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
            videoFit: getComputedStyle(video).objectFit,
            videoTransform: getComputedStyle(video).transform,
            avatarAnimation: getComputedStyle(document.querySelector('.mara-avatar-box')).animationName
          };
        });
        assert.equal(measurement.horizontalOverflow, false, size.name + ': horizontal overflow');
        assert.equal(measurement.videoFit, 'cover');
        assert.equal(measurement.videoTransform, 'none');
        assert.equal(measurement.avatarAnimation, 'none');
        assert.ok(Math.abs(measurement.frame.width - measurement.frame.height) < 1, 'non-square avatar');
        assert.ok(measurement.controls.height >= 44, 'small touch targets');
        reference ||= measurement;
        for (const slot of ['frame', 'controls', 'status']) {
          for (const dimension of ['x', 'y', 'width', 'height']) {
            assert.ok(Math.abs(reference[slot][dimension] - measurement[slot][dimension]) < 1,
              `${size.name}/${state}: ${slot}.${dimension} moved`);
          }
        }
        assert.ok(measurement.controls.y + measurement.controls.height <= size.height, size.name + ': clipped controls');
        assert.ok(measurement.status.y >= 0, size.name + ': clipped status');
        results.push({ device: size.name, state, ...measurement });
        if (state === 'speaking') {
          await fs.writeFile(path.join(output, `${size.name}.png`), Buffer.from(await driver.takeScreenshot(), 'base64'));
        }
      }
    }
    await fs.writeFile(path.join(output, 'layout-results.json'), JSON.stringify(results, null, 2));
    console.log(`${results.length} comprobaciones aprobadas: encuadre estable, controles y responsive.`);
  } finally {
    await driver.quit();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
