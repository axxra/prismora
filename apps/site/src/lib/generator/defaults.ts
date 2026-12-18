import { COMPONENTS } from '@prismora/elements/manifest'

/** The server sends the available choices for just the component defaults the generator can edit. */
export const COMPONENT_DEFAULTS = ([
  ['button', 'variant'], ['button', 'radius'], ['badge', 'variant'], ['card', 'surface'],
  ['card', 'elevation'], ['input', 'surface'], ['tabs', 'variant'], ['dialog', 'surface'],
] as const).map(([component, prop]) => {
  const attr = COMPONENTS.find((c) => c.tag === `pm-${component}`)?.attributes.find((a) => a.name === prop)
  if (!attr?.values?.length) throw new Error(`Missing choices for ${component}.${prop}`)
  return { component, prop, values: attr.values }
})
