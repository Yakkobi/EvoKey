// Shows a combo as key caps, for example [Ctrl] + [Alt] + [T].
export function renderCombo(element, names) {
  element.replaceChildren(
    ...names.flatMap((name, index) => {
      const key = document.createElement("kbd");
      key.textContent = name;
      return index === 0 ? [key] : [" + ", key];
    }),
  );
}
