#!/usr/bin/env node
// Forward every user argument to the installed CLI. Never download or run a second tool.
process.argv.splice(2, 0, 'init');
await import('@prismora/cli/bin/prismora.js');
