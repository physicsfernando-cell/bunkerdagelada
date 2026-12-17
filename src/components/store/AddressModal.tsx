"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, MapPin, Navigation, Search, X } from "lucide-react";
import { formatBRL, formatCep, sanitizeDigits } from "@/lib/format";
import type { ValidatedCustomerAddress } from "@/types/store-ui";

interface AddressModalProps {
  isOpen: boolean;
  initialAddress: ValidatedCustomerAddress | null;
  onClose: () => void;
  onConfirmAddress: (address: ValidatedCustomerAddress) => void;
}

export function AddressModal({
  isOpen,
  initialAddress,
  onClose,
  onConfirmAddress,
}: AddressModalProps) {
  const [streetQuery, setStreetQuery] = useState(initialAddress?.street ?? "");
  const [cep, setCep] = useState(initialAddress ? formatCep(initialAddress.cep) : "");
  const [number, setNumber] = useState(initialAddress?.number ?? "");
  const [complement, setComplement] = useState(initialAddress?.complement ?? "");
  const [reference, setReference] = useState(initialAddress?.reference ?? "");
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(
    initialAddress && initialAddress.geocodeSource === "gps"
      ? { lat: initialAddress.lat, lng: initialAddress.lng }
      : null
  );
  const [locatingGps, setLocatingGps] = useState(false);
  const [findingCep, setFindingCep] = useState(false);
  const [validating, setValidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<ValidatedCustomerAddress | null>(
    initialAddress
  );

  if (!isOpen) return null;

  function handleUseGps() {
    if (!navigator.geolocation) {
      setErrorMsg("Seu navegador não suporta geolocalização GPS.");
      return;
    }

    setLocatingGps(true);
    setErrorMsg(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setLocatingGps(false);
      },
      () => {
        setLocatingGps(false);
        setErrorMsg(
          "Não foi possível obter o GPS. Verifique a permissão de localização ou informe a rua/CEP e o número da casa."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleLookupCepByStreet() {
    const clean = streetQuery
      .replace(/^(Rua|Avenida|Av\.|R\.|Travessa|Tv\.|Alameda|Estrada|Rodovia)\s+/i, "")
      .trim();

    if (clean.length < 3) {
      setErrorMsg("Digite o nome da rua em Canoas para buscar o CEP.");
      return;
    }

    setFindingCep(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `https://viacep.com.br/ws/RS/Canoas/${encodeURIComponent(clean)}/json/`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        setErrorMsg("Não foi possível consultar o CEP pela rua agora.");
        return;
      }
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0 || !data[0]?.cep) {
        setErrorMsg("CEP não encontrado para essa rua em Canoas. Confira o nome ou digite o CEP.");
        return;
      }

      const found = data[0];
      setCep(formatCep(found.cep));
      if (found.logradouro) {
        setStreetQuery(found.logradouro);
      }
    } catch {
      setErrorMsg("Erro ao buscar o CEP pela rua. Tente novamente.");
    } finally {
      setFindingCep(false);
    }
  }

  async function handleValidate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setPreviewResult(null);

    const trimmedNumber = number.trim();
    if (!trimmedNumber) {
      setErrorMsg(
        gpsCoords
          ? "Você ativou o GPS, mas precisa colocar o número da casa."
          : "Informe o número da casa ou prédio."
      );
      return;
    }

    const cepDigits = sanitizeDigits(cep);
    const trimmedStreet = streetQuery.trim();

    if (!gpsCoords && cepDigits.length !== 8 && trimmedStreet.length < 3) {
      setErrorMsg("Informe o CEP (8 dígitos), o nome da rua ou use o GPS junto com o número da casa.");
      return;
    }

    setValidating(true);
    try {
      const res = await fetch("/api/address/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cep: cepDigits || undefined,
          street: trimmedStreet || undefined,
          number: trimmedNumber,
          complement: complement.trim(),
          gpsLat: gpsCoords?.lat,
          gpsLng: gpsCoords?.lng,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Não foi possível validar este endereço.");
        setValidating(false);
        return;
      }

      if (data.address?.cep) {
        setCep(formatCep(data.address.cep));
      }
      if (data.address?.street) {
        setStreetQuery(data.address.street);
      }

      const validated: ValidatedCustomerAddress = {
        ...data.address,
        reference: reference.trim(),
        coverage: data.coverage,
      };

      setPreviewResult(validated);
      if (!data.coverage.eligible) {
        setErrorMsg(data.coverage.message);
      }
    } catch {
      setErrorMsg("Falha de conexão ao calcular o frete. Tente novamente.");
    } finally {
      setValidating(false);
    }
  }

  function handleSaveAndClose() {
    if (!previewResult || !previewResult.coverage.eligible) return;
    onConfirmAddress({
      ...previewResult,
      complement: complement.trim(),
      reference: reference.trim(),
    });
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Endereço de entrega"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 text-zinc-100 shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-extrabold text-white">
              Onde vamos entregar?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleValidate} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">
              Nome da rua (Canoas - RS) para achar o CEP
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={streetQuery}
                onChange={(e) => setStreetQuery(e.target.value)}
                placeholder="Ex: Rua Bruxelas"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleLookupCepByStreet}
                disabled={findingCep}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs font-bold text-amber-400 hover:border-amber-500/40 disabled:opacity-50"
              >
                {findingCep ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Buscar CEP
              </button>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-3">
            <div className="col-span-3">
              <label className="mb-1 block text-xs font-bold text-zinc-300">
                CEP (Canoas - RS)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={cep}
                onChange={(e) => setCep(formatCep(e.target.value))}
                placeholder="92120-000"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="col-span-2">
              <label className="mb-1 block text-xs font-bold text-zinc-300">
                Número da casa *
              </label>
              <input
                type="text"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="Ex: 450"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-300">
                Complemento
              </label>
              <input
                type="text"
                value={complement}
                onChange={(e) => setComplement(e.target.value)}
                placeholder="Apto, bloco, fundos..."
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-300">
                Ponto de referência
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Portão branco, esquina..."
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2.5">
            <div className="text-xs">
              <p className="font-semibold text-zinc-200">
                {gpsCoords ? "GPS ativado para precisão exata" : "Quer precisão exata no mapa?"}
              </p>
              <p className="text-[11px] text-zinc-400">
                {gpsCoords
                  ? `Lat ${gpsCoords.lat.toFixed(4)}, Lng ${gpsCoords.lng.toFixed(4)} — informe o número da casa`
                  : "Opcional se você estiver no local da entrega"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleUseGps}
              disabled={locatingGps}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-400 hover:bg-amber-500/20 disabled:opacity-50"
            >
              {locatingGps ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5" />
              )}
              {gpsCoords ? "Atualizar GPS" : "Usar GPS"}
            </button>
          </div>

          <button
            type="submit"
            disabled={validating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 py-3 text-xs font-black uppercase tracking-wider text-zinc-950 transition hover:bg-white disabled:opacity-50"
          >
            {validating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Validando área e frete...
              </>
            ) : (
              "Calcular Frete e Prazo"
            )}
          </button>
        </form>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <p className="leading-relaxed">{errorMsg}</p>
          </div>
        )}

        {previewResult && previewResult.coverage.eligible && (
          <div className="mt-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-emerald-300">
                  Área atendida pela Bunker da Gelada!
                </p>
                <p className="mt-0.5 text-xs text-zinc-200">
                  {previewResult.street}, {previewResult.number} —{" "}
                  {previewResult.neighborhood}, {previewResult.city}/{previewResult.uf}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="rounded-lg bg-zinc-950/80 px-2.5 py-1 text-amber-400">
                    Frete: {formatBRL(previewResult.coverage.feeCents ?? 0)}
                  </span>
                  <span className="rounded-lg bg-zinc-950/80 px-2.5 py-1 text-zinc-200">
                    Prazo: {previewResult.coverage.etaMin}–{previewResult.coverage.etaMax} min
                  </span>
                  <span className="rounded-lg bg-zinc-950/80 px-2.5 py-1 text-zinc-400">
                    ~{previewResult.coverage.distanceKm.toFixed(1).replace(".", ",")} km
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveAndClose}
              className="mt-3.5 w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-black uppercase tracking-wider text-zinc-950 transition hover:bg-emerald-400"
            >
              Confirmar Endereço
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
