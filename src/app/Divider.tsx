import { useEffect, useRef, useState } from "react";

const minimum = 340;

export function Divider() {
  const ref = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(0);
  const [preferred, setPreferred] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("editorWidth"));
      if (Number.isFinite(saved) && saved >= minimum) return saved;
    } catch {}
    return 0;
  });
  const maximum = Math.max(minimum, total - minimum);
  const clamp = (width: number) =>
    Math.max(minimum, Math.min(maximum, Math.round(width)));
  const width = clamp(preferred || total / 2);

  useEffect(() => {
    const parent = ref.current!.parentElement!;
    const observer = new ResizeObserver(() => setTotal(parent.clientWidth));
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);
  function save(value: number) {
    const next = value === Math.round(total / 2) ? 0 : clamp(value);
    setPreferred(next);
    try {
      if (next) localStorage.setItem("editorWidth", String(next));
      else localStorage.removeItem("editorWidth");
    } catch {}
  }
  return (
    <div
      ref={ref}
      className="divider"
      role="separator"
      tabIndex={0}
      aria-label="Ширина редактора"
      aria-orientation="vertical"
      aria-controls="editor"
      aria-valuemin={minimum}
      aria-valuemax={maximum}
      aria-valuenow={width}
      aria-valuetext={width + " пикселей"}
      title="Потяните для изменения ширины. Двойной щелчок или Enter — поровну"
      style={{ width: total ? width : "50%" }}
      onPointerDown={(event) => {
        if (event.button === 0)
          event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const grip = event.currentTarget;
        if (!grip.hasPointerCapture(event.pointerId)) return;
        const x = event.clientX - grip.getBoundingClientRect().left;
        setPreferred(Math.abs(x - total / 2) <= 10 ? 0 : clamp(x));
      }}
      onLostPointerCapture={() => save(width)}
      onDoubleClick={() => save(Math.round(total / 2))}
      onKeyDown={(event) => {
        switch (event.key) {
          case "ArrowLeft":
            save(width - 16);
            break;
          case "ArrowRight":
            save(width + 16);
            break;
          case "Home":
            save(minimum);
            break;
          case "End":
            save(maximum);
            break;
          case "Enter":
            save(Math.round(total / 2));
            break;
          default:
            return;
        }
        event.preventDefault();
      }}
    />
  );
}
