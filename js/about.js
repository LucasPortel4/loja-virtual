"use strict";
/* Interações exclusivas da página Sobre. */
function initAboutPageMenu() {
    const toggle = document.querySelector("#menu-toggle");
    const nav = document.querySelector("#site-nav");
    if (!toggle || !nav)
        return;
    toggle.addEventListener("click", () => {
        const isOpen = nav.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(isOpen));
    });
    nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
    }));
}
function initAboutPageFooterYear() {
    const year = document.querySelector("#footer-year");
    if (year)
        year.textContent = String(new Date().getFullYear());
}
document.addEventListener("DOMContentLoaded", () => {
    initAboutPageMenu();
    initAboutPageFooterYear();
});
