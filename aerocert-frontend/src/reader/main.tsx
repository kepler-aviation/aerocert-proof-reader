// Preserve numeric source text on browsers without native JSON.parse context.
import 'core-js/modules/es.json.parse.js';
import { createRoot } from 'react-dom/client';
import { Reader } from './Reader';

createRoot(document.getElementById('reader')!).render(<Reader />);
