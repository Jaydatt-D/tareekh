// Light, dark or the device's choice. This script runs in <head> before the
// first paint, so a dark page never flashes white. It is kept out of any
// "use client" module so the server layout can inline it as a string.

export const THEME_KEY = "tareekh.theme";

/** "large": every size on the page a step bigger, for people who read with difficulty. */
export const TEXT_KEY = "tareekh.text";

export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light";if(localStorage.getItem(${JSON.stringify(TEXT_KEY)})==="large")e.dataset.text="large"}catch(_){}`;
