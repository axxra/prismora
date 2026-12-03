#!/usr/bin/env node
// Committed launcher: package managers link a bin only if its file exists at install time, and dist/ is built later
// (in this repo, after `bun install`). The CLI itself is the bundled dist/prismora.js.
import '../dist/prismora.js';
