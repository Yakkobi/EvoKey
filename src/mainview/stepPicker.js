import { stepGroups, stepTypes } from "../shared/steps.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";

// The menu of every kind of step, grouped, with a short explanation of each.
export function createStepPicker({ onPick, onCancel }) {
  const heading = h("strong", { className: "pickerHeading" });
  const cancelButton = h("button", { type: "button", className: "small", onClick: onCancel }, "Cancel");

  const groups = stepGroups.map(({ name, types }) =>
    h(
      "div",
      { className: "pickerGroup" },
      h("h3", { text: name }),
      h(
        "div",
        { className: "pickerGrid" },
        types.map((type) =>
          h(
            "button",
            { type: "button", className: "pickerChoice", onClick: () => onPick(type) },
            icon(type, "icon pickerIcon"),
            h(
              "span",
              { className: "pickerText" },
              h("strong", { text: stepTypes[type].label }),
              h("small", { text: stepTypes[type].hint }),
            ),
          ),
        ),
      ),
    ),
  );

  const element = h(
    "section",
    { className: "stepPicker", hidden: true },
    h("div", { className: "pickerHeader" }, heading, cancelButton),
    groups,
  );

  return {
    element,
    isOpen: () => !element.hidden,
    focus() {
      element.querySelector(".pickerChoice").focus();
    },
    show({ isFirst }) {
      heading.textContent = isFirst ? "What should EvoKey do?" : "What should EvoKey do next?";
      cancelButton.hidden = isFirst;
      element.hidden = false;
    },
    hide() {
      element.hidden = true;
    },
  };
}
