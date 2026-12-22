import '@fontsource-variable/overpass';
import { render } from 'preact';
import { App } from './ui/App';
import './ui/styles.css';

render(<App />, document.getElementById('app')!);

if (import.meta.env.PROD) navigator.serviceWorker?.register('./sw.js').catch(() => {});
