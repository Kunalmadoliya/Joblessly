export type ThemeMode = "system" | "light" | "dark";

export const THEME_SCRIPT = `(function(){var q=matchMedia("(prefers-color-scheme: dark)");function a(){var m="light";try{m=localStorage.getItem("theme")||"light"}catch(e){}if(m!=="system"&&m!=="dark")m="light";var r=document.documentElement;r.classList.toggle("dark",m==="dark"||(m==="system"&&q.matches));r.dataset.theme=m}a();q.addEventListener("change",a);window.__applyTheme=a})()`;
