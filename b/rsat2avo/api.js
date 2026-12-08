'use strict';
/* One entry point for the app: files in, everything the migration screens need out. */
const { buildCorpus } = require('./corpus'); const { buildPackage } = require('./package'); const { profile } = require('./profile');
const report = require('./report'); const pilot = require('./pilot');
async function analyze(files, opts = {}) {
  const corpus = await buildCorpus(files, opts);
  const pack = buildPackage(corpus, { input: opts.input || 'Uploaded files' });
  const prof = profile(corpus, pack);
  return { pack, profile: prof };
}
module.exports = { analyze, report, pilot };
