import { useEffect, useRef, useState } from "react";

type Turnstile = {
  render(
    wadah: HTMLElement,
    options: {
      sitekey: string;
      size: "flexible";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => boolean;
      "refresh-expired": "manual";
    },
  ): string;
  reset(widget: string): void;
  remove(widget: string): void;
};

function apiTurnstile() {
  return (window as Window & { turnstile?: Turnstile }).turnstile;
}

export function useTurnstile(siteKey?: string) {
  const wadah = useRef<HTMLDivElement>(null);
  const token = useRef<string | undefined>(undefined);
  const widget = useRef<string | undefined>(undefined);
  const [gagal, setGagal] = useState(false);

  useEffect(() => {
    const elemen = wadah.current;
    if (!siteKey || !elemen) return;
    let aktif = true;
    let skrip: HTMLScriptElement | undefined;
    const gagalMuat = () => {
      if (!aktif) return;
      token.current = undefined;
      setGagal(true);
    };
    const render = () => {
      if (!aktif) return;
      const api = apiTurnstile();
      if (!api) return gagalMuat();
      try {
        widget.current =
          api.render(elemen, {
            sitekey: siteKey,
            size: "flexible",
            callback: (nilai) => {
              if (!aktif) return;
              token.current = nilai;
              setGagal(false);
            },
            "refresh-expired": "manual",
            "expired-callback": () => {
              if (!aktif) return;
              token.current = undefined;
              if (widget.current) api.reset(widget.current);
            },
            "error-callback": () => {
              gagalMuat();
              return true;
            },
          }) || undefined;
        if (!widget.current) gagalMuat();
      } catch {
        gagalMuat();
      }
    };

    if (apiTurnstile()) {
      render();
    } else {
      skrip = document.createElement("script");
      skrip.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      skrip.async = true;
      skrip.onload = render;
      skrip.onerror = gagalMuat;
      document.head.append(skrip);
    }

    return () => {
      aktif = false;
      token.current = undefined;
      if (widget.current) apiTurnstile()?.remove(widget.current);
      widget.current = undefined;
      skrip?.remove();
    };
  }, [siteKey]);

  return {
    wadah,
    gagal,
    ambilToken() {
      const nilai = token.current;
      token.current = undefined;
      return nilai;
    },
    reset() {
      token.current = undefined;
      if (widget.current) apiTurnstile()?.reset(widget.current);
    },
  };
}
