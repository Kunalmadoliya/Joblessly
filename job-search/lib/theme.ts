export type ThemeMode = "system" | "light" | "dark";

export const THEME_SCRIPT = `(function(){var q=matchMedia("(prefers-color-scheme: dark)");function a(){var m="system";try{m=localStorage.getItem("theme")||"system"}catch(e){}if(m!=="light"&&m!=="dark")m="system";var r=document.documentElement;r.classList.toggle("dark",m==="dark"||(m==="system"&&q.matches));r.dataset.theme=m}a();q.addEventListener("change",a);window.__applyTheme=a})()`;
