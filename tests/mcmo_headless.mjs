// Electron test entry point. Load the selected checkout's real main module
// and keep its initially hidden BrowserWindows off the desktop throughout.
import {app} from 'electron';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const main = resolve(pkg.main);
if (!/\bshow:\s*false\b/.test(readFileSync(main, 'utf8'))) {
    console.error('Headless smoke requires an initially hidden Blockbench window');
    app.exit(1);
} else {
    app.setAppPath(process.cwd());
    app.setVersion(pkg.version);
    app.on('browser-window-created', (_, win) => {
        win.on('show', () => {
            win.hide();
            console.error('Unexpected visible window in headless smoke');
            app.exit(1);
        });
        for (const method of ['show', 'showInactive', 'maximize', 'focus', 'restore', 'setFullScreen']) {
            Object.defineProperty(win, method, {value() {}, configurable: true});
        }
        win.setSkipTaskbar(true);
        win.setSize(1600, 1000);
        win.webContents.setBackgroundThrottling(false);
        win.webContents.once('did-finish-load', () => {
            if (!win.isVisible() && !win.isFocused()) console.log('MCMO: hidden and unfocused');
            else app.exit(1);
        });
    });
    await import(pathToFileURL(main).href);
}
