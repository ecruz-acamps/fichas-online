import { redirect } from "next/navigation";
import { contaDaSessao } from "@/lib/auth";
import { entraConfigurado } from "@/lib/microsoftAuth";
import LoginForm from "./LoginForm";

const ERROS: Record<string, string> = {
  oauth: "Não foi possível concluir o login com Microsoft. Tente novamente.",
  dominio: "Use uma conta Microsoft da organização do acampamento.",
  "entra-config": "O login com Microsoft ainda não foi configurado neste app.",
  "sem-conta": "Não há conta ativa com este e-mail. Peça ao administrador do app para criar a sua.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  if (await contaDaSessao()) redirect("/");
  const { erro } = await searchParams;
  return <LoginForm erroExterno={erro ? (ERROS[erro] ?? null) : null} microsoft={entraConfigurado()} />;
}
