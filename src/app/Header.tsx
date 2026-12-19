import { useEffect, useState } from "react";
import Image from "next/image";
import { Icon } from "./Icon";

export function Header() {
  const [active, setActive] = useState<string>();
  useEffect(() => {
    const system = matchMedia("(prefers-color-scheme: dark)");
    function sync() {
      let theme = system.matches ? "dark" : "light";
      try {
        const saved = localStorage.getItem("theme");
        if (saved === "dark" || saved === "light") theme = saved;
      } catch {}
      document.documentElement.dataset.theme = theme;
      setActive(theme);
    }
    sync();
    system.addEventListener("change", sync);
    return () => system.removeEventListener("change", sync);
  }, []);
  function choose(theme: string) {
    setActive(theme);
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("theme", theme);
    } catch {}
  }
  return (
    <header>
      <div className="brand">
        <Image src="/meetory.svg" width={34} height={34} alt="" unoptimized />
        Meetory
      </div>
      <div className="themes" role="group" aria-label="Тема оформления">
        <button
          className="light"
          aria-pressed={active === "light"}
          aria-label="Светлая тема"
          title="Светлая тема"
          onClick={() => choose("light")}
        >
          <Icon name="sun" size={18} />
        </button>
        <button
          className="dark"
          aria-pressed={active === "dark"}
          aria-label="Тёмная тема"
          title="Тёмная тема"
          onClick={() => choose("dark")}
        >
          <Icon name="moon" size={18} />
        </button>
      </div>
    </header>
  );
}
