import changelog from '../../../../../../CHANGELOG.md?raw';
import { releases } from '#lib/server/changelog.ts';

export const load = () => ({ releases: releases(changelog) });
