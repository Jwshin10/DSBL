// Writes the public copies of the privacy policy and the terms, docs/privacy.md and docs/terms.md.
import { writeFileSync } from 'node:fs';

import config from '../app.config.ts';
import { asMarkdown, privacyPolicy, terms } from '../src/legal.ts';

const { operator } = config.extra;
writeFileSync(new URL('../../docs/privacy.md', import.meta.url), asMarkdown(privacyPolicy(operator)));
writeFileSync(new URL('../../docs/terms.md', import.meta.url), asMarkdown(terms(operator)));
