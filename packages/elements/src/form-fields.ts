/** The fields of a form, whatever they are called: one named "elements" stands in the place of `form.elements`. */
export const formFields = (form: HTMLFormElement): Element[] => {
  const list: Iterable<Element> = Reflect.get(HTMLFormElement.prototype, 'elements', form);
  return [...list];
};
