const password = document.querySelector("#password");
if (password) {
  const toggle = password.nextElementSibling;
  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    const show = password.type === "password";
    password.type = show ? "text" : "password";
    toggle.setAttribute("aria-label", show ? "Ẩn mật khẩu" : "Hiện mật khẩu");
  });
}

document.addEventListener("submit", event => {
  for (const button of document.querySelectorAll("button")) button.disabled = true;
  const submitter = event.submitter;
  if (submitter) {
    submitter.dataset.label = submitter.textContent;
    submitter.textContent = "Đang xử lý…";
  }
});

window.addEventListener("pageshow", () => {
  for (const button of document.querySelectorAll("button")) {
    button.disabled = false;
    if (button.dataset.label) button.textContent = button.dataset.label;
  }
});
