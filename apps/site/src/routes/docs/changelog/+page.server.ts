import changelog from '../../../../../../CHANGELOG.md?raw';
import { releases } from '$lib/server/changelog';

export const load = () => ({ releases: releases(changelog) });
