import { useEffect, useRef } from "react";

export type OrderAlertItem = {
  id: string | number;
  status: string;
};

const APPROVED_STATUSES = [
  "approved",
  "paid",
  "pix_aprovado",
  "pix aprovado",
  "aprovado",
  "pago",
];

function isApprovedStatus(status: string) {
  return APPROVED_STATUSES.includes(status.trim().toLowerCase());
}

export function playOrderAlertTone(kind: "new_order" | "pix_approved") {
  if (typeof window === "undefined") return;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  const beep = (startOffset: number, freq: number, duration: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + startOffset);

    gain.gain.setValueAtTime(0.001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(0.22, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration);
  };

  if (kind === "new_order") {
    beep(0, 880, 0.14);
    beep(0.18, 1174.66, 0.22);
  } else {
    beep(0, 659.25, 0.12);
    beep(0.15, 880, 0.12);
    beep(0.3, 1318.51, 0.24);
  }
}

export function useOrderAlerts(
  orders: OrderAlertItem[],
  isAuthenticated: boolean
) {
  const isInitialLoadRef = useRef(true);
  const prevOrdersRef = useRef(new Map());

  useEffect(() => {
    if (!isAuthenticated) {
      isInitialLoadRef.current = true;
      prevOrdersRef.current.clear();
      return;
    }

    const nextMap = new Map();
    for (const order of orders) {
      nextMap.set(String(order.id), String(order.status ?? ""));
    }

    if (isInitialLoadRef.current) {
      prevOrdersRef.current = nextMap;
      isInitialLoadRef.current = false;
      return;
    }

    let hasNewOrder = false;
    let hasNewlyApprovedPix = false;

    for (const order of orders) {
      const id = String(order.id);
      const currentStatus = String(order.status ?? "");
      const prevStatus = prevOrdersRef.current.get(id);

      if (prevStatus === undefined) {
        hasNewOrder = true;
      } else if (
        !isApprovedStatus(String(prevStatus)) &&
        isApprovedStatus(currentStatus)
      ) {
        hasNewlyApprovedPix = true;
      }
    }

    if (hasNewlyApprovedPix) {
      playOrderAlertTone("pix_approved");
    } else if (hasNewOrder) {
      playOrderAlertTone("new_order");
    }

    prevOrdersRef.current = nextMap;
  }, [orders, isAuthenticated]);
}
