"use client";

import { useTransition } from "react";
import {
  conferirPagamentoAction,
  tirarComprovanteAction,
} from "@/lib/actionsComprovantes";

// pagamento conferido da ficha do comprovante, e "não é desta ficha" (volta para os sem ficha)
export default function BotaoConferido({
  fichaId,
  conferido,
  comprovanteId,
}: {
  fichaId: number;
  conferido: boolean;
  comprovanteId: number;
}) {
  const [ocupado, iniciar] = useTransition();
  const tirar = (
    <button
      type="button"
      className="btn-danger-link ml-2 text-xs"
      disabled={ocupado}
      onClick={() =>
        confirm(
          "Este comprovante não é desta ficha? Ele volta para os sem ficha.",
        ) &&
        iniciar(async () => void (await tirarComprovanteAction(comprovanteId)))
      }
    >
      não é desta ficha
    </button>
  );
  return (
    <span className="whitespace-nowrap">
      {conferido ? (
        <span className="whitespace-nowrap text-[var(--success)]">
          Conferido{" "}
          <button
            type="button"
            className="btn-link text-xs"
            disabled={ocupado}
            onClick={() =>
              iniciar(
                async () =>
                  void (await conferirPagamentoAction(fichaId, false)),
              )
            }
          >
            desfazer
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="btn-primary whitespace-nowrap px-2 py-1 text-xs"
          disabled={ocupado}
          onClick={() =>
            iniciar(
              async () => void (await conferirPagamentoAction(fichaId, true)),
            )
          }
        >
          Conferido
        </button>
      )}
      {tirar}
    </span>
  );
}
