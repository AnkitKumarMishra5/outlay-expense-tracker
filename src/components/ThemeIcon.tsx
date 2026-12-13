"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Points the tab icon at the light or dark mark to match the theme showing, whether chosen in the app or taken from the system. */
export default function ThemeIcon() {
  const pathname = usePathname();

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      const chosen = document.documentElement.getAttribute("data-theme");
      const dark = chosen ? chosen === "dark" : media.matches;
      const href = dark ? "/brand/mark-dark.svg" : "/brand/mark-light.svg";
      // A link of its own, added last so browsers prefer it; the framework's links are left alone.
      let link = document.getElementById("theme-icon") as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement("link");
        link.id = "theme-icon";
        link.rel = "icon";
        link.type = "image/svg+xml";
      }
      if (link.getAttribute("href") !== href) link.setAttribute("href", href);
      if (document.head.lastElementChild !== link) document.head.appendChild(link);
    };
    update();
    media.addEventListener("change", update);
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      media.removeEventListener("change", update);
      observer.disconnect();
    };
  }, [pathname]);

  return null;
}
