import { Electroview } from "electrobun/view";
import { h } from "../dom.js";

// The small window that asks for {ask} answers while a macro runs.
const rpc = Electroview.defineRPC({ handlers: { requests: {}, messages: {} } });
new Electroview({ rpc });

const form = document.getElementById("askForm");
const { name, questions } = await rpc.request.getQuestions();
const inputs = questions.map(() => h("input", { type: "text", autocomplete: "off", spellcheck: true }));

document.getElementById("askTitle").textContent = name;
document
  .getElementById("askFields")
  .append(...questions.map((question, index) => h("label", {}, h("span", { text: question }), inputs[index])));
inputs[0].focus();

function answer(answers) {
  rpc.request.answer({ answers });
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  answer(inputs.map((input) => input.value));
});
document.getElementById("askCancel").addEventListener("click", () => answer(null));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") answer(null);
});
