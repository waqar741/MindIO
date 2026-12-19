import { useEffect, useRef, type ReactNode } from "react";
export function Layer({
  name,
  kind,
  close,
  children,
}: {
  name: string;
  kind: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={name}
      className={kind}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="glass layer">{children}</div>
    </dialog>
  );
}
