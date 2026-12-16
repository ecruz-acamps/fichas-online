import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <div className="card p-5">
      <h1 className="page-title">Não encontrado</h1>
      <p className="mt-2 text-sm">Esta página não existe, ou é de um núcleo que a sua conta não acompanha.</p>
      <Link href="/" className="btn-link mt-3 inline-block text-sm">Voltar ao início</Link>
    </div>
  );
}
