import { startTransition, type FormEvent } from "react";

// Envia o formulário para a action sem o React 19 limpar os campos depois (com <form action>, ele limpa):
// uma senha errada ou um erro de validação não apaga o que a pessoa digitou.
export function semLimpar(acao: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => acao(fd));
  };
}
