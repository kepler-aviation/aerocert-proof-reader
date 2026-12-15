// Preserve numeric source text on browsers without native JSON.parse context.
import 'core-js/modules/es.json.parse.js';
import { createRoot } from 'react-dom/client';
import { Reader } from './Reader';

const root = createRoot(document.getElementById('reader')!);
let scan = 0;
function openReader() {
  root.render(<Reader key={++scan} />);
}

openReader();
window.addEventListener('hashchange', openReader);
