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

  const sirenSweep = (
    startOffset: number,
    fromFreq: number,
    toFreq: number,
    duration: number,
    volume: number,
    type: OscillatorType
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(fromFreq, now + startOffset);
    osc.frequency.linearRampToValueAtTime(toFreq, now + startOffset + duration);

    gain.gain.setValueAtTime(0.001, now + startOffset);
    gain.gain.linearRampToValueAtTime(volume, now + startOffset + 0.03);
    gain.gain.setValueAtTime(volume, now + startOffset + duration - 0.04);
    gain.gain.linearRampToValueAtTime(0.001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration);
  };

  if (kind === "new_order") {
    // Sirene de novo pedido: 3 ciclos subindo e descendo
    for (let i = 0; i < 3; i++) {
      const base = i * 0.56;
      sirenSweep(base, 650, 1250, 0.27, 0.55, "sawtooth");
      sirenSweep(base + 0.27, 1250, 650, 0.27, 0.55, "sawtooth");
    }
  } else {
    // Sirene de Pix aprovado: mais aguda, rápida e insistente (4 ciclos)
    for (let i = 0; i < 4; i++) {
      const base = i * 0.4;
      sirenSweep(base, 880, 1650, 0.19, 0.65, "square");
      sirenSweep(base + 0.19, 1650, 880, 0.19, 0.65, "square");
    }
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
